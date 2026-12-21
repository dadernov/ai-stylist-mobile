/**
 * The one status line of a running try-on: four plain steps that only ever move forward («Отправляем фото» → «В очереди»
 * → «Примеряем» → «Последние штрихи»), whatever order the server's stages arrive in (a poll may report an earlier stage,
 * a reopened window may start late). The words live in components/runway/statusLine; this is the order.
 */
export type LineStep = 0 | 1 | 2 | 3;
export const SENDING: LineStep = 0;
export const QUEUED: LineStep = 1;
export const DRESSING: LineStep = 2;
export const FINISHING: LineStep = 3;

/** The step a server stage is (tryOnJobs' progress.stage). No stage known yet: the look is being put on. */
export function lineStep(stage?: string | null): LineStep {
  if (stage === 'upload') return SENDING;
  if (stage === 'queue') return QUEUED;
  if (stage === 'composite') return FINISHING;
  return DRESSING;
}

export type LineState = { step: LineStep; position?: number };

/** What each try-on has already said, so no window, and no reopening, ever says an earlier step or a longer queue. */
export function createLineLedger() {
  const said = new Map<string, LineState>();
  return {
    advance(key: string, stage?: string | null, position?: number): LineState {
      const step = lineStep(stage);
      const last = said.get(key);
      let next: LineState;
      if (!last || step > last.step) next = { step, position: step === QUEUED ? position : undefined };
      else if (step === last.step && step === QUEUED && position && (!last.position || position < last.position)) next = { step, position };
      else next = last;
      said.set(key, next);
      return next;
    },
    forget(key: string) { said.delete(key); },
  };
}
export const lineLedger = createLineLedger();
