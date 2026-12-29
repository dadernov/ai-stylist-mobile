import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { localDay } from '../../domain/dailyLook';
import { canAutoTryOn, DailyAutoRecord, decodeDailyAuto, outfitKey, outfitTryOns } from '../../domain/dailyTryOn';
import { accountKey } from '../../services/accountStorage';
import { hasAiConsent, onAiConsentChange } from '../../services/aiConsent';
import { loadValidated, saveJson } from '../../services/storage';
import { TryOnJob } from '../../services/tryOnJobs';
import { usePlan } from '../beta/PlanContext';
import { useGenerationDock } from '../GenerationDock';
import { usePhotoCheckState } from '../PhotoAdvice';
import { revealLedger } from '../studio/generationReveal';
import { useTryOnJobs } from '../TryOnJobsContext';

/** The hero waits this long on screen before the look of the day goes on by itself: the home is drawn first. */
const AUTO_SETTLE_MS = 900;

/**
 * What the home's hero shows of the look of the day on the person, and the automatic try-on (beta).
 *
 * `phase`: 'generating' (a try-on of exactly this outfit is running, or has just finished and still owes its reveal here:
 * the picture holds until DevelopingImage reveals it), 'photo' (one finished, today or earlier: `job` holds its picture),
 * 'failed' (today's try-on of it did not finish and none ever did: the board with the reason), 'board' (none yet).
 *
 * The automatic try-on goes through the one gate (domain/dailyTryOn canAutoTryOn) and through the dock like a tap, with
 * nothing asked on the way (`auto`) and shown here in place (`inline`). The day is written down before it is asked for,
 * so it is never asked twice a day, whatever happens to it; never while the app is in the background.
 */
export function useDailyTryOn({ login, items, outfit, modelUri }: { login: string; items: WardrobeItem[]; outfit: WardrobeItem[] | null; modelUri?: string }) {
  const { jobs, ready: jobsReady, readOnly } = useTryOnJobs();
  const dock = useGenerationDock();
  const planApi = usePlan();
  const photo = usePhotoCheckState(modelUri).verdict;
  const ids = useMemo(() => (outfit || []).map(item => item.id), [outfit]);
  const key = useMemo(() => outfitKey(ids, items), [ids, items]);
  const tried = useMemo(() => (ids.length ? outfitTryOns(jobs, ids, items) : { running: undefined, finished: undefined, failed: undefined }), [jobs, ids, items]);

  // A try-on seen running here holds the stage until its reveal has played here (onRevealed).
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => { if (tried.running) setHeld(tried.running.id); }, [tried.running?.id]);
  // One that finished while the home was not on screen still owes its reveal: it plays as the home opens.
  const firstFinished = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!jobsReady || firstFinished.current !== undefined) return;
    firstFinished.current = tried.finished?.id ?? null;
    if (tried.finished && !tried.running && revealLedger.owes(tried.finished.id, 'full')) setHeld(tried.finished.id);
  }, [jobsReady, tried.finished?.id]);
  const heldJob = held ? jobs.find(job => job.id === held) : undefined;
  // A held try-on that failed (or left the journal) holds nothing.
  useEffect(() => { if (held && (!heldJob || heldJob.status === 'failed' || heldJob.status === 'retry')) setHeld(null); }, [held, heldJob?.status]);

  const day = localDay();
  const startOfDay = useMemo(() => new Date(new Date().setHours(0, 0, 0, 0)).getTime(), [day]);
  const failedToday = tried.failed && tried.failed.createdAt >= startOfDay && (!tried.finished || tried.failed.createdAt > tried.finished.createdAt) ? tried.failed : undefined;
  const revealing = heldJob && heldJob.status === 'succeeded' && heldJob.result ? heldJob : undefined;
  const job: TryOnJob | undefined = tried.running || revealing || tried.finished || failedToday;
  const phase: 'generating' | 'photo' | 'failed' | 'board' = tried.running || revealing ? 'generating' : tried.finished ? 'photo' : failedToday ? 'failed' : 'board';

  // The look on the home: the corner window and the «ready» banner leave it alone; once it stands, it is seen.
  const inlineId = phase === 'board' ? null : job?.id ?? null;
  useEffect(() => { dock.showingInline(inlineId); return () => dock.showingInline(null); }, [inlineId, dock.showingInline]);
  // Under an open window nothing is seen here: the window plays the reveal and keeps its page until it is closed.
  useEffect(() => { if (phase === 'photo' && job && !dock.windowUp) dock.viewed(job.id); }, [phase, job?.id, dock.viewed, dock.windowUp]);
  useEffect(() => { if (dock.windowUp && revealing) setHeld(null); }, [dock.windowUp, revealing?.id]);
  const onRevealed = () => setHeld(null);

  // --- The automatic try-on. ---
  const recordKey = accountKey(login, 'dailyAuto');
  const [record, setRecord] = useState<DailyAutoRecord | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void loadValidated(recordKey, decodeDailyAuto).then(result => { if (alive) setRecord(result.failed ? undefined : result.value); }).catch(() => {});
    return () => { alive = false; };
  }, [recordKey]);
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    let alive = true;
    void hasAiConsent(login).then(value => { if (alive) setConsent(value); });
    const off = onAiConsentChange((who, granted) => { if (who === login) setConsent(granted); });
    return () => { alive = false; off(); };
  }, [login]);
  const [front, setFront] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setFront(state === 'active'));
    return () => subscription.remove();
  }, []);
  // The plan as the server says it now (a kept one may be stale), and nothing else on top of the home.
  const plan = planApi.checked ? planApi.plan : null;
  const gate = canAutoTryOn(plan, items, { uri: modelUri, verdict: photo }, consent, {
    day, outfit: outfit || [], tried: Boolean(tried.running || tried.finished), record,
    active: front && jobsReady && !readOnly && !dock.windowUp,
  });
  const asking = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const latest = useRef({ outfit, key, day });
  latest.current = { outfit, key, day };
  useEffect(() => {
    if (!gate.ok || asking.current) return;
    const timer = setTimeout(() => {
      const { outfit: pieces, key: fingerprint, day: today } = latest.current;
      // Checked again at the moment it would go: still in the front, still this look.
      if (!alive.current || asking.current || AppState.currentState !== 'active' || !pieces?.length) return;
      asking.current = true;
      const asked: DailyAutoRecord = { date: today, outfitKey: fingerprint, jobId: null };
      setRecord(asked);
      // Written down first: whatever happens next, not again today.
      void saveJson(recordKey, asked).catch(() => {}).then(() => {
        if (!alive.current || AppState.currentState !== 'active') return;
        dock.prepare(pieces, { inline: true, auto: true, onJob: id => {
          const started = { ...asked, jobId: id };
          if (alive.current) setRecord(started);
          void saveJson(recordKey, started).catch(() => {});
        } });
      }).finally(() => { asking.current = false; });
    }, AUTO_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [gate.ok]);

  return { phase, job, onRevealed, auto: gate, autoToday: Boolean(record && record.date === day && record.outfitKey === key && record.jobId && job?.id === record.jobId) };
}
