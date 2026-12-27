import { ApiError } from './http';

/**
 * How long each try at sending a look may take. A look is 1–3.5 MB and goes up in 1–7 s; a connection that has died half
 * way never says so, so the first try is given up after half a minute and a new connection is opened. A slow network gets
 * longer each time.
 */
export const SUBMIT_ATTEMPTS_MS = [30000, 60000, 90000];
/** Shown when no try got through: a word about the internet, so the window says «Нет сети» and goes on by itself (domain/tryOnFailure). */
export const SUBMIT_FAILED = 'Не удалось отправить фото. Проверь интернет и попробуй ещё раз.';

/** No answer from the server itself: no network, a timeout, or the way there gave up (408 is a stalled upload). */
const broken = (error: unknown) => {
  const status = (error as { status?: number })?.status;
  return status === undefined || status === 408 || status === 502 || status === 503 || status === 504;
};

/**
 * Sends a look until the server has it. Between tries the server is asked whether it already does (the photos may have
 * arrived and only the answer been lost): then nothing is uploaded twice. The server knows the look by its id, so a
 * repeat is never charged twice either. A refusal is an answer and is thrown at once.
 */
export async function sendUntilHeard<T>({ send, check, onRetry, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) }: {
  send: (timeoutMs: number) => Promise<T>; check: () => Promise<T>; onRetry?: (attempt: number) => void; pause?: (ms: number) => Promise<unknown>;
}): Promise<T> {
  for (let attempt = 0; attempt < SUBMIT_ATTEMPTS_MS.length; attempt++) {
    if (attempt) {
      onRetry?.(attempt + 1);
      await pause(1000);
    }
    try {
      return await send(SUBMIT_ATTEMPTS_MS[attempt]);
    } catch (error) {
      if (!broken(error)) throw error;
    }
    try {
      return await check();
    } catch (error) {
      // 404: it never arrived. Anything else without an answer: the network is still down. A refusal is the answer.
      if (!broken(error) && (error as { status?: number }).status !== 404) throw error;
    }
  }
  throw new ApiError(SUBMIT_FAILED);
}
