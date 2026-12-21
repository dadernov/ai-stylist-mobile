import { Plan, planExhausted } from './plan';

/**
 * What a try-on that did not finish needs from the person, decided in one place for every window (the runway, the
 * try-on window, the first run). The journal keeps only the job's status and its message (services/tryOnJobs: `failed`
 * for a refusal the server gave, `retry` when the answer never came), so the kind is read from those and from the plan:
 *
 * - `offline`: the request never got through (no network, a timeout): nothing was charged; it is sent again by itself.
 * - `limit`: the account's try-ons for the period are spent (429 with the plan, or `/auth/me` says 0 remain): no retry.
 * - `photo`: the server refused the person's photo (422 «Это фото не подходит: …», `photoProblems`): a new photo is the fix.
 * - `busy`: the service is full right now (429 without a plan: the service-wide cap, the queue, too many at once):
 *   «Сейчас много желающих», nothing charged, «Повторить».
 * - `server`: anything else (the model failed, the server is down): nothing was charged; one «Повторить».
 */
export type FailureKind = 'offline' | 'server' | 'busy' | 'limit' | 'photo';

// The fetch layer's own words for a request that never left the phone, in every engine, and the app's own (RU, EN, ZH).
const NETWORK = /network request failed|failed to fetch|load failed|networkerror|network error|internet|интернет|соединени|не ответил вовремя|didn.t respond in time|did not respond in time|网络|连接/i;
// The account's own budget (the service-wide limit and «too many at once» are the server being busy, not the account).
const LIMIT = /недостаточно\s+(дневного\s+)?лимита|лимит примерок|примерки (на этот период )?закончились|лимит на (месяц|сегодня)|try-?on limit|out of try-?ons|not enough of (your|the) (daily )?limit|试穿次数|额度已用完|次数已用完/i;
const SERVICE_BUSY = /лимит сервиса|service.s daily limit|слишком много примерок|очень много примерок|слишком много запросов|too many (requests|try-?ons)|so many try-?ons|请求过多|试穿太多/i;
// The server's refusal of the person's photo: «Это фото не подходит: не видно стоп».
const PHOTO = /фото не подходит|this photo won.t work|photo (is not|isn.t) suitable|照片不合适|这张照片不行/i;

export function failureKind({ status, error, plan }: { status: string; error?: string | null; plan?: Plan }): FailureKind {
  const message = error || '';
  if (PHOTO.test(message)) return 'photo';
  if (SERVICE_BUSY.test(message)) return 'busy';
  if (LIMIT.test(message)) return 'limit';
  if (NETWORK.test(message)) return 'offline';
  // A refusal with no words of its own while nothing is left: the limit.
  if (status === 'failed' && planExhausted(plan)) return 'limit';
  return 'server';
}

/**
 * The server's words for each blocking problem in its 422 refusal («Это фото не подходит: не видно стоп, … Выбери другое
 * фото — лимит не списан.», ai-server/photo_check.BLOCKING_REASONS), so the app can say them in its own language.
 */
export const SERVER_PHOTO_REASONS: Record<string, string> = {
  person: 'на фото не видно человека', face: 'не видно лица', people: 'на фото несколько человек',
  head: 'голова обрезана сверху', feet: 'не видно стоп', small: 'человек слишком далеко',
};

/** The problem codes named in the server's photo refusal, in the server's order. */
export function refusedProblems(error?: string | null): string[] {
  const message = (error || '').toLowerCase();
  return Object.keys(SERVER_PHOTO_REASONS).filter(code => message.includes(SERVER_PHOTO_REASONS[code]));
}

/** The reasons after the colon of the server's photo refusal («Не видно стоп»), sentence-cased; empty when there are none. */
export function photoReason(error?: string | null) {
  const match = /:\s*([^.]+)/.exec((error || '').trim());
  const reason = match ? match[1].trim() : '';
  return reason ? reason[0].toUpperCase() + reason.slice(1) : '';
}

// Messages that are the machinery's, not a sentence for a person: «AI returned non-JSON (502)», «Failed to fetch».
const TECHNICAL = /^AI |non-JSON|timeout \(|\(\d{3}\)|network request failed|failed to fetch|load failed|typeerror|undefined|null/i;

const GENERIC = /^(Не удалось выполнить запрос|Примерка не получилась|Сервер ответил неожиданным образом)/i;

/** The server's own words worth one quiet line under a failure, or '' (technical ones and the generic retry advice say nothing new). */
export function humanReason(error?: string | null) {
  // «Лимит не списан» is the screen's own line; the generic advice to try again is its button.
  const message = (error || '').replace(/\s*(Лимит не списан|The limit was not charged|未扣除次数)[.。]?/gi, '').trim();
  if (!message || TECHNICAL.test(message) || GENERIC.test(message) || message.length > 160) return '';
  return message;
}

/** Offline, the try-on is sent again by itself after this many seconds (longer each time it still fails). */
export const autoRetrySeconds = (attempt: number) => [10, 20, 30][Math.min(Math.max(0, attempt), 2)];
