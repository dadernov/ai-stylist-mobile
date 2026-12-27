import { translate } from '../constants/i18n';

// Server and network messages are Russian source strings; show them in the interface language.
export class ApiError extends Error {
  constructor(message: string, public status?: number) { super(translate(message)); }
}

export async function fetchJson<T = any>(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // The caller's own signal (a request it no longer needs) aborts it too.
  const caller = init.signal;
  const onAbort = () => controller.abort();
  if (caller) { if (caller.aborted) controller.abort(); else caller.addEventListener('abort', onAbort); }
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const raw = await response.text();
    let data: any;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { throw new ApiError('Сервер ответил неожиданным образом. Попробуй позже.', response.status); }
    if (!response.ok || data?.error) {
      const validation = Array.isArray(data?.detail) ? data.detail.filter((entry: any) => typeof entry?.msg === 'string')
        .slice(0, 3).map((entry: any) => entry.msg.slice(0, 512)).join('. ') : '';
      const message = typeof data?.detail === 'string' ? data.detail : validation || (typeof data?.error === 'string' ? data.error
        : response.status === 429 ? 'Слишком много запросов. Попробуй позже.' : 'Не удалось выполнить запрос. Попробуй ещё раз.');
      throw new ApiError(message, response.status);
    }
    return data as T;
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new ApiError('Сервер не ответил вовремя. Проверь соединение и попробуй ещё раз.');
    // The engine's own words («Failed to fetch», «Network request failed») say nothing to a person.
    if (!(error instanceof ApiError) && /failed to fetch|network request failed|load failed|networkerror|fetch failed/i.test(String(error?.message))) throw new ApiError('Нет сети. Проверь интернет и попробуй ещё раз.');
    throw error;
  } finally { clearTimeout(timer); caller?.removeEventListener('abort', onAbort); }
}
