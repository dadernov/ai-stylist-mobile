import { WardrobeItem } from '../../data/mock';
import { tryOnPiece } from '../../domain/accessories';
import { hasAiConsent } from '../../services/aiConsent';
import { TryOnJob, TryOnJobStore, tryOnContext } from '../../services/tryOnJobs';

/**
 * Sends a try-on that did not finish again, as it was asked for (its garments, how each is worn, its name), on the photo
 * in use now: «Повторить» on a failure, and the automatic retry once the network is back. The journal sends a try-on
 * whose answer never came under its own id, so the server, which knows that id, never charges for it twice. Resolves
 * false when it cannot be sent (garments gone, no photo, the consent withdrawn, the journal not ready).
 */
export async function resendTryOn({ store, job, items, modelUri, login, onJob }: {
  store: TryOnJobStore; job: TryOnJob; items: WardrobeItem[]; modelUri?: string; login: string; onJob?: (id: string) => void;
}): Promise<boolean> {
  const pieces = (job.itemIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[]).map(tryOnPiece);
  if (!modelUri || !pieces.length || pieces.length !== job.itemIds.length) return false;
  if (!(await hasAiConsent(login))) return false;
  try {
    const context = await tryOnContext(modelUri, pieces);
    const ownName = job.name && job.name !== pieces.map(item => item.name).join(' + ') ? job.name : undefined;
    await store.start({ modelUri, items: pieces, context, tuckMode: job.tuckMode, quality: job.quality || 'quality', options: job.options,
      name: ownName, onJob });
    return true;
  } catch {
    return false;
  }
}
