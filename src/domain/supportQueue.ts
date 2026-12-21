// The support window's pure rules (no React Native: tests/beta.cjs runs them in node): what a message is, the queue of
// messages that could not leave the phone yet, what a failed send means, and the list «Твои сообщения».

export const SUPPORT_MAX_IMAGES = 4;
/** The server takes at most 2000 characters of text. */
export const SUPPORT_MAX_TEXT = 2000;
const SCREEN_MAX = 200;

/** Where the user was when they opened the window; `error` is the message of the error screen they came from. */
export type SupportContext = { screen: string; error?: string };

/** A message written on this phone, kept until the server has it. Images are local files (data URLs on the web). */
export type SupportDraft = { id: string; text: string; images: string[]; screen: string; createdAt: number; attempts: number;
  /** What the message asks for besides words (`more_tryons`: «Запросить ещё примерки»); absent for an ordinary one. */
  kind?: string };

/** A message as «Твои сообщения» lists it: the server's, or one still waiting on this phone (`waiting`). */
export type SupportMessage = { id: string; text: string; createdAt: number; status: string; images?: number; waiting?: boolean };

export const newSupportId = (now = Date.now()) => `local-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The `screen` field sent with a message: the place, and the error shown there, in one short line. */
export function screenField(context: SupportContext): string {
  const screen = (context.screen || 'unknown').trim().slice(0, 80);
  const error = context.error?.replace(/\s+/g, ' ').trim();
  return (error ? `${screen} · ${error}` : screen).slice(0, SCREEN_MAX);
}

/** Something to send: words or at least one screenshot. */
export const canSend = (text: string, images: string[]) => text.trim().length > 0 || images.length > 0;

export function decodeSupportQueue(value: unknown): SupportDraft[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    if (!entry || typeof entry !== 'object') return [];
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== 'string' || typeof raw.text !== 'string' || typeof raw.createdAt !== 'number') return [];
    const images = Array.isArray(raw.images) ? raw.images.filter((uri): uri is string => typeof uri === 'string').slice(0, SUPPORT_MAX_IMAGES) : [];
    return [{ id: raw.id, text: raw.text.slice(0, SUPPORT_MAX_TEXT), images, screen: typeof raw.screen === 'string' ? raw.screen : 'unknown',
      createdAt: raw.createdAt, attempts: typeof raw.attempts === 'number' ? raw.attempts : 0,
      ...(typeof raw.kind === 'string' && raw.kind ? { kind: raw.kind } : {}) }];
  });
}

/**
 * What a failed send means. No answer at all (no network, a timeout) or the server not ready for it (404 before the
 * deploy, 5xx) → keep it and send later by itself. 429: too many in an hour → keep it too, but say so. Anything else
 * (the message itself refused, 400/413/422) → tell the user, keep the draft in the window.
 */
export function failedSend(error: unknown): 'queue' | 'limited' | 'refused' {
  const status = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;
  if (status === undefined) return 'queue';
  if (status === 429) return 'limited';
  if (status === 401 || status === 404 || status === 405 || status === 408 || status >= 500) return 'queue';
  return 'refused';
}

export function decodeSupportList(value: unknown): SupportMessage[] {
  const list = (value as { messages?: unknown })?.messages;
  if (!Array.isArray(list)) return [];
  return list.flatMap(entry => {
    if (!entry || typeof entry !== 'object') return [];
    const raw = entry as Record<string, unknown>;
    const created = typeof raw.createdAt === 'number' ? (raw.createdAt < 1e12 ? raw.createdAt * 1000 : raw.createdAt)
      : typeof raw.createdAt === 'string' ? Date.parse(raw.createdAt) : NaN;
    if (raw.id === undefined || !Number.isFinite(created)) return [];
    return [{ id: String(raw.id), text: typeof raw.text === 'string' ? raw.text : '', createdAt: created,
      status: typeof raw.status === 'string' ? raw.status : 'new',
      ...(typeof raw.images === 'number' ? { images: raw.images } : Array.isArray(raw.images) && raw.images.length ? { images: raw.images.length } : {}) }];
  });
}

/** The server's messages and the ones still waiting here, newest first. */
export function mergeMessages(server: SupportMessage[], waiting: SupportDraft[]): SupportMessage[] {
  const local = waiting.map(draft => ({ id: draft.id, text: draft.text, createdAt: draft.createdAt, status: 'waiting', images: draft.images.length, waiting: true }));
  return [...local, ...server].sort((a, b) => b.createdAt - a.createdAt);
}

/** A message's status in plain words (the Russian source key). */
export function statusKey(message: SupportMessage): string {
  if (message.waiting) return 'Ждёт сети';
  const status = message.status.toLowerCase();
  if (['done', 'resolved', 'closed', 'fixed', 'answered'].includes(status)) return 'Разобрали';
  if (['read', 'seen', 'open', 'in_progress', 'progress'].includes(status)) return 'Прочитано';
  return 'Отправлено';
}
