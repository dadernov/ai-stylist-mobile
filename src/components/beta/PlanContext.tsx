import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Session } from '../../services/auth';
import { fetchAccountState } from '../../services/ai';
import { accountKey } from '../../services/accountStorage';
import storage from '../../services/keyValueStorage';
import { decodePlan, Plan } from '../../domain/plan';

/**
 * The account's try-on budget (`plan` of /auth/me), for the pass, the beta welcome and the try-on sheet. Read on launch,
 * when the app comes back to the front and whenever a screen asks (`refresh`, e.g. after a try-on); the last answer is
 * kept per account, so the pass shows it offline too.
 *
 * `plan` is null while nothing is known, or when the server has no plans (before the beta's server deploy);
 * `checked` turns true once the first live answer (or failure) is in.
 */
type PlanApi = { plan: Plan | null; checked: boolean; refresh: () => void };
const PlanContext = createContext<PlanApi>({ plan: null, checked: false, refresh: () => {} });

export function PlanProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [checked, setChecked] = useState(false);
  const key = accountKey(session.login, 'plan');
  const alive = useRef(true);
  const asking = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const refresh = useCallback(() => {
    if (asking.current) return;
    asking.current = true;
    void fetchAccountState(session).then(state => {
      if (!alive.current) return;
      setPlan(state.plan);
      if (state.plan) void storage.setItem(key, JSON.stringify(state.plan)).catch(() => {});
      else void storage.removeItem(key).catch(() => {});
    }).catch(() => { /* offline: the kept plan stays */ }).finally(() => {
      asking.current = false;
      if (alive.current) setChecked(true);
    });
  }, [session.token, key]);

  useEffect(() => {
    void storage.getItem(key).then(raw => {
      if (!alive.current || !raw) return;
      try { const kept = decodePlan(JSON.parse(raw)); if (kept) setPlan(current => current ?? kept); } catch { /* unreadable: wait for the server */ }
    }).catch(() => {});
    refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => subscription.remove();
  }, [refresh, key]);

  const value = useMemo(() => ({ plan, checked, refresh }), [plan, checked, refresh]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

/** The try-on budget: `plan` (null = unknown or no plans), `checked`, and `refresh()` to ask the server again. */
export const usePlan = () => useContext(PlanContext);
