import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import Constants from 'expo-constants';
import storage from './keyValueStorage';
import { accountKey } from './accountStorage';
import { Session } from './auth';
import { listSupport, sendSupport } from './ai';
import { getActiveLang } from '../constants/i18n';
import { decodeSupportQueue, failedSend, mergeMessages, newSupportId, screenField, SupportContext, SupportDraft, SupportMessage,
  SUPPORT_MAX_IMAGES, SUPPORT_MAX_TEXT } from '../domain/supportQueue';

/**
 * «Написать в поддержку»: a message goes to POST /support at once; one that cannot leave (no network, the server not
 * ready) waits in a queue kept per account in the app's storage, its screenshots copied into the app's own folder (the
 * picker's cache may be cleared), and is sent by itself on the next launch, oldest first.
 */

const queueKey = (login: string) => accountKey(login, 'supportQueue');
const supportDir = (login: string) => `${FileSystem.documentDirectory || ''}support/${encodeURIComponent(login)}/`;

export const appVersion = () => Constants.expoConfig?.version || Constants.nativeAppVersion || 'unknown';

type Listener = (login: string, queue: SupportDraft[]) => void;
const listeners = new Set<Listener>();
/** Told whenever the queue changes (a message queued, one sent from it). */
export function onSupportQueue(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

async function readQueue(login: string): Promise<SupportDraft[]> {
  try {
    const raw = await storage.getItem(queueKey(login));
    return raw ? decodeSupportQueue(JSON.parse(raw)) : [];
  } catch { return []; }
}

// One change at a time: the launch's retry and a new message must not write over each other.
let writes: Promise<unknown> = Promise.resolve();
function changeQueue(login: string, change: (queue: SupportDraft[]) => SupportDraft[]) {
  const run = writes.then(async () => {
    const next = change(await readQueue(login));
    await storage.setItem(queueKey(login), JSON.stringify(next));
    listeners.forEach(listener => listener(login, next));
    return next;
  });
  writes = run.catch(() => {});
  return run;
}

export const queuedSupport = (login: string) => readQueue(login);

/** A blob: URL (the web picker) does not outlive the page: kept as a data URL. */
async function webDataUrl(uri: string) {
  if (!uri.startsWith('blob:')) return uri;
  const blob = await (await fetch(uri)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** A screenshot as an upright JPEG of at most 2048 px in the app's own folder: under the server's 5 MB, and it survives a cache clean. */
async function keepImage(uri: string, login: string): Promise<string> {
  if (Platform.OS === 'web') return webDataUrl(uri);
  const directory = supportDir(login);
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true }).catch(() => {});
  const target = `${directory}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  try {
    const rendered = await ImageManipulator.manipulate(uri).renderAsync();
    try {
      const { width, height } = rendered;
      const big = Math.max(width, height) > 2048;
      const source = big ? await ImageManipulator.manipulate(rendered).resize(width >= height ? { width: 2048 } : { height: 2048 }).renderAsync() : rendered;
      try {
        const saved = await source.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
        await FileSystem.moveAsync({ from: saved.uri, to: target });
        return target;
      } finally { if (source !== rendered) source.release(); }
    } finally { rendered.release(); }
  } catch {
    await FileSystem.copyAsync({ from: uri, to: target });
    return target;
  }
}

const forgetImages = (images: string[]) => {
  if (Platform.OS === 'web') return;
  images.forEach(uri => { void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); });
};

const fieldsOf = (draft: SupportDraft) => ({ text: draft.text, images: draft.images, screen: draft.screen, appVersion: appVersion(),
  platform: `${Platform.OS} ${String(Platform.Version ?? '')}`.trim(), language: getActiveLang(), ...(draft.kind ? { kind: draft.kind } : {}) });

export type SubmitResult = { outcome: 'sent' | 'queued' | 'limited' } | { outcome: 'refused'; message: string };

/**
 * Sends a message now; when it cannot leave, keeps it for later ('queued': no network or the server not ready;
 * 'limited': too many this hour). 'refused': the server turned this message down (its message says why).
 */
export async function submitSupport(session: Session, message: { text: string; images: string[]; context: SupportContext; kind?: string }): Promise<SubmitResult> {
  const images = await Promise.all(message.images.slice(0, SUPPORT_MAX_IMAGES).map(uri => keepImage(uri, session.login)));
  const draft: SupportDraft = { id: newSupportId(), text: message.text.trim().slice(0, SUPPORT_MAX_TEXT), images,
    screen: screenField(message.context), createdAt: Date.now(), attempts: 1, ...(message.kind ? { kind: message.kind } : {}) };
  try {
    await sendSupport(fieldsOf(draft), session);
    forgetImages(images);
    return { outcome: 'sent' };
  } catch (error: any) {
    const what = failedSend(error);
    if (what === 'refused') { forgetImages(images); return { outcome: 'refused', message: String(error?.message || '') }; }
    await changeQueue(session.login, queue => [...queue, draft]);
    return { outcome: what === 'limited' ? 'limited' : 'queued' };
  }
}

const flushing = new Set<string>();
/** Sends what waits in the queue, oldest first; stops at the first that still cannot leave. Returns how many went. */
export async function flushSupportQueue(session: Session): Promise<number> {
  if (flushing.has(session.login)) return 0;
  flushing.add(session.login);
  let sent = 0;
  try {
    for (const draft of await readQueue(session.login)) {
      try {
        await sendSupport(fieldsOf(draft), session);
      } catch (error) {
        if (failedSend(error) !== 'refused') {
          await changeQueue(session.login, queue => queue.map(entry => entry.id === draft.id ? { ...entry, attempts: entry.attempts + 1 } : entry));
          break;
        }
        // Refused for good (it can never be sent as it is): it leaves the queue rather than block the others.
      }
      sent += 1;
      await changeQueue(session.login, queue => queue.filter(entry => entry.id !== draft.id));
      forgetImages(draft.images);
    }
  } finally { flushing.delete(session.login); }
  return sent;
}

/** «Твои сообщения»: the server's list with the ones still waiting here; offline, only the waiting ones (and `offline`). */
export async function supportHistory(session: Session): Promise<{ messages: SupportMessage[]; offline: boolean }> {
  const waiting = await readQueue(session.login);
  try {
    return { messages: mergeMessages(await listSupport(session), waiting), offline: false };
  } catch {
    return { messages: mergeMessages([], waiting), offline: true };
  }
}
