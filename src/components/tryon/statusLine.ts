import { TryOnProgress } from '../../services/ai';
import { DRESSING, FINISHING, lineLedger, lineStep, QUEUED, SENDING } from '../../domain/tryOnLine';

type Translate = (source: string, vars?: Record<string, string | number>) => string;

/**
 * The one status line of a running try-on, in plain words, in every window (the try-on window, the stage, the first
 * run): «Отправляем фото» → «В очереди: 2» → «Примеряем» → «Последние штрихи». It never goes back (domain/tryOnLine): a
 * try-on that said «Примеряем» does not say «Отправляем фото» again, in this window or another. `key`: the try-on's id.
 */
export function tryOnLine(key: string | undefined, progress: TryOnProgress | undefined, t: Translate) {
  const state = key ? lineLedger.advance(key, progress?.stage, progress?.position) : { step: lineStep(progress?.stage), position: progress?.position };
  switch (state.step) {
    case SENDING: return progress?.attempt ? t('Связь слабая, отправляем ещё раз') : t('Отправляем фото');
    case QUEUED: return state.position && state.position > 1 ? t('В очереди: {position}', { position: state.position }) : t('Почти твоя очередь');
    case FINISHING: return t('Последние штрихи');
    case DRESSING:
    default: return t('Примеряем');
  }
}
