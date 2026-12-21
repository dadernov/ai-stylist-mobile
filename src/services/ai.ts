import { AI_BASE_URL, AI_CLIENT_TOKEN } from '../constants/ai';
import { File } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { readStoredSession, Session } from './auth';
import { GarmentProfile, GarmentTraits, WardrobeItem } from '../data/mock';
import { fetchJson } from './http';
import { decodeGarmentProfile, decodeStyleVec } from '../domain/garmentTraits';
import { translate } from '../constants/i18n';
import { readFlatResponse } from '../domain/flatReading';
import { CutoutMeta, decodeCutoutMeta } from '../domain/cutoutMeta';
import { decodePlan, Plan } from '../domain/plan';
import { decodeSupportList, SupportMessage } from '../domain/supportQueue';

export type AiResult = {
  /** Names this analysis when the item is saved, so the category chosen teaches the model (sendCategoryFeedback). */
  analysisId?: string;
  dominantColor: string | null;
  palette: string[];
  /** One of the app's named colours, from the server's colour head and the cut-out's pixels; absent from an older server. */
  colorName?: string;
  colorConfidence?: number;
  bgRemovedBase64: string;
  category?: string | null;
  section?: string | null;
  season?: string | null;
  pattern?: string | null;
  needsReview?: boolean;
  categoryCandidates?: { category: string; section: string; score: number }[];
  warnings?: string[];
  analysisSource?: string;
  backgroundRemoved?: boolean;
  /** Sleeves, length, front opening and bulk read from the photo, for tops and outerwear. */
  traits?: GarmentTraits;
  /** What the server measured of the tidied cut-out in bgRemovedBase64 (absent from an older server). */
  cutoutMeta?: CutoutMeta;
  error?: string;
};

export type TryOnPoint = {
  x: number;
  y: number;
  v: number;
};

export type TryOnPose = {
  leftShoulder: TryOnPoint;
  rightShoulder: TryOnPoint;
  leftHip: TryOnPoint;
  rightHip: TryOnPoint;
  leftAnkle: TryOnPoint;
  rightAnkle: TryOnPoint;
  nose: TryOnPoint;
} | null;

export type TryOnModelResult = {
  avatarModelBase64?: string;
  neutralModelBase64?: string;
  personMaskBase64: string;
  pose: TryOnPose;
  orientation: 'front' | 'left' | 'right' | 'unknown';
  torsoAngleDeg: number;
  sourceWidth: number;
  sourceHeight: number;
};

export type TryOnProgress = {
  // Server stage names: bottom | shoes | top | outer | outfit, plus 'composite' for the final lock;
  // 'queue' while the look waits its turn on the server, 'upload' while the app still sends the photos.
  done: string[];
  pending: string[];
  stage?: string | null;
  total: number;
  previewUrl?: string;
  // The place in the server's queue, from 1.
  position?: number;
};

export type TryOnGenerateResult = {
  status: string;
  jobId?: string;
  updatedAt?: number;
  outputUrl?: string;
  predictionId?: string;
  webUrl?: string;
  error?: string;
  detail?: string;
  warning?: string;
  identityLocked?: boolean;
  progress?: TryOnProgress;
  steps?: Array<Record<string, any>>;
};

export type TuckMode = 'auto' | 'tucked' | 'untucked';
export type TryOnQualityMode = 'fast' | 'quality';

// Сервер отказывает без токена сборки и без живой сессии: платные генерации
// больше не открыты всем подряд, а суточная норма считается по аккаунту.
// Сессия читается из хранилища на каждый запрос, чтобы после входа или выхода
// не остался заголовок от прошлого пользователя.
export const authHeaders = async (owner?: Session): Promise<Record<string, string>> => {
  const session = owner || await readStoredSession();
  return {
    ...(AI_CLIENT_TOKEN ? { Authorization: `Bearer ${AI_CLIENT_TOKEN}` } : {}),
    ...(session ? { 'X-Session-Token': session.token } : {})
  };
};

const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs = 15000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error(`AI timeout (${timeoutMs}ms): ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const parseJsonOrThrow = async (res: Response) => {
  const raw = await res.text();
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    const snippet = raw.slice(0, 160).replace(/\s+/g, ' ');
    throw new Error(`AI returned non-JSON (${res.status}): ${snippet || 'empty body'}`);
  }
};

const UPLOAD_ERROR = 'Не удалось прочитать выбранное фото. Выбери его ещё раз.';

// Since SDK 57 the global fetch is Expo's: multipart parts must be strings,
// Blobs or expo-file-system File objects. The old { uri, name, type } part
// throws "Unsupported FormDataPart implementation".
// The server never uses more than 2048 px of the person's photo and 1024 px of
// a garment's, and a full-size camera JPEG (3-8 MB) takes longer to upload over
// mobile data than the analysis itself: a garment at 1280 px is 0.24 MB where
// one at 2048 px was 0.83. PNG keeps its transparency; anything that fails to
// shrink is sent as it is.
const TRYON_UPLOAD_MAX_SIDE = 2048;
const GARMENT_UPLOAD_MAX_SIDE = 1280;
const shrinkForUpload = async (fileUri: string, png: boolean, maxSide = TRYON_UPLOAD_MAX_SIDE) => {
  try {
    const rendered = await ImageManipulator.manipulate(fileUri).renderAsync();
    try {
      const { width, height } = rendered;
      if (Math.max(width, height) <= maxSide) return fileUri;
      // Resized from the decoded image: the file is not read and decoded a second time.
      const resized = await ImageManipulator.manipulate(rendered)
        .resize(width >= height ? { width: maxSide } : { height: maxSide }).renderAsync();
      try {
        const saved = await resized.saveAsync(png ? { format: SaveFormat.PNG } : { format: SaveFormat.JPEG, compress: 0.9 });
        return saved.uri;
      } finally { resized.release(); }
    } finally { rendered.release(); }
  } catch {
    return fileUri;
  }
};

// `shrink`: true sends at most 2048 px, a number at most that many.
export const appendPhoto = async (form: FormData, field: string, uri: string, shrink: boolean | number = false) => {
  const png = /^data:image\/png/i.test(uri) || /\.png(?:\?|$)/i.test(uri);
  const webp = /^data:image\/webp/i.test(uri) || /\.webp(?:\?|$)/i.test(uri);
  const extension = png ? 'png' : webp ? 'webp' : 'jpg';
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) throw new Error(translate(UPLOAD_ERROR));
    const blob = await response.blob();
    form.append(field, blob, `${field}.${blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'}`);
    return;
  }
  let fileUri = await localFile(uri, field, extension);
  // Expo's multipart encoder accepts any part with bytes(); File itself
  // exposes arrayBuffer() only, so wrap it with the name and type it needs.
  if (shrink) fileUri = await shrinkForUpload(fileUri, png, shrink === true ? TRYON_UPLOAD_MAX_SIDE : shrink);
  const file = new File(fileUri);
  const part = {
    uri: fileUri,
    name: `${field}.${extension}`,
    type: png ? 'image/png' : webp ? 'image/webp' : 'image/jpeg',
    bytes: async () => new Uint8Array(await file.arrayBuffer())
  };
  form.append(field, part as unknown as Blob);
};

// A photo as a local file: data URLs and foreign schemes are materialised in the cache first; the
// legacy writer is the same one that stores wardrobe photos.
const localFile = async (uri: string, field: string, extension: string) => {
  let fileUri = uri;
  if (!/^file:\/\//i.test(uri)) {
    const target = `${LegacyFileSystem.cacheDirectory || ''}upload-${field}-${Date.now()}.${extension}`;
    try {
      if (/^data:image\//i.test(uri)) {
        await LegacyFileSystem.writeAsStringAsync(target, uri.split(',')[1] || '', { encoding: LegacyFileSystem.EncodingType.Base64 });
      } else if (/^https?:\/\//i.test(uri)) {
        const download = await LegacyFileSystem.downloadAsync(uri, target);
        if (download.status < 200 || download.status >= 300) throw new Error(translate(UPLOAD_ERROR));
      } else {
        await LegacyFileSystem.copyAsync({ from: uri, to: target });
      }
    } catch {
      throw new Error(translate(UPLOAD_ERROR));
    }
    fileUri = target;
  }
  return fileUri;
};

/** A garment photo as one local file for both /analyze and /garment-flat: the server matches the two requests (the
 *  flat waits for the analysis's category, and reuses its cut-out) by the very same bytes. Web URIs stay as they are.
 *  (Shrinking it to 1280 px here would also cut the upload; not done until its effect on recognition is measured.) */
export async function prepareGarmentPhoto(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const png = /^data:image\/png/i.test(uri) || /\.png(?:\?|$)/i.test(uri);
  const webp = /^data:image\/webp/i.test(uri) || /\.webp(?:\?|$)/i.test(uri);
  return localFile(uri, 'garment', png ? 'png' : webp ? 'webp' : 'jpg');
}

export async function analyzeImage(uri: string, sectionHint?: string): Promise<AiResult> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  if (sectionHint) form.append('section_hint', sectionHint);

  const result: AiResult = await fetchJson(AI_BASE_URL + '/analyze', {
    method: 'POST',
    headers: await authHeaders(),
    body: form
  }, 90000);
  return { ...result, cutoutMeta: decodeCutoutMeta(result?.cutoutMeta) };
}

/** What the flat picture and the photo show together: the same fields /analyze reads, from both views. */
export type FlatAnalysis = Pick<AiResult, 'category' | 'section' | 'categoryCandidates' | 'needsReview' | 'pattern' | 'season'
  | 'dominantColor' | 'palette' | 'colorName' | 'colorConfidence' | 'warnings' | 'traits' | 'analysisSource'>;

export type FlatGarment = {
  /** The smoothed, laid-flat garment as a transparent PNG cut-out (an older server sends a JPEG). */
  image: string;
  /** Absent from an older server, or when recognition was unavailable. */
  analysis?: FlatAnalysis;
  /** False when the server could not check the flat shows the photo's garment: never put on a card by itself. */
  checked: boolean;
  /** Sent with onlyFor: the photo's category is in none of those sections, so no flat was made (nor paid for). */
  skipped?: boolean;
  /** What the server measured of the tidied flat picture (absent from an older server). */
  cutoutMeta?: CutoutMeta;
};

/** A smoothed, laid-flat picture of a garment for its card; the try-on keeps the item's own photo.
 *  The server refuses a flat that does not show the photo's garment, so the caller keeps its picture. */
export async function flattenGarment(uri: string, sectionHint?: string, onlyFor?: readonly string[], signal?: AbortSignal): Promise<FlatGarment> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  // The analysis keeps to the section the item is being added to, as /analyze does.
  if (sectionHint) form.append('section_hint', sectionHint);
  // Sent together with /analyze of the same photo: the server makes the flat only once /analyze has read a category
  // of these sections, and answers { skipped: true } otherwise.
  if (onlyFor?.length) form.append('only_for', onlyFor.join(','));
  return readFlatResponse(await fetchJson(AI_BASE_URL + '/garment-flat', { method: 'POST', headers: await authHeaders(), body: form, signal }, 150000));
}

/** A garment's cut-out tidied again by the server (free, no models): trimmed to the garment, stood straight when it leans,
 *  its edge cleaned; with what was measured. 404/503 from a server without /garment-tidy: the caller stops asking. */
export async function tidyGarment(uri: string, category: string, signal?: AbortSignal): Promise<{ image: string; cutoutMeta: CutoutMeta }> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  form.append('category', category);
  const result = await fetchJson(AI_BASE_URL + '/garment-tidy', { method: 'POST', headers: await authHeaders(), body: form, signal }, 45000);
  const cutoutMeta = decodeCutoutMeta(result?.cutoutMeta);
  if (typeof result?.image !== 'string' || !/^data:image\/png/i.test(result.image) || !cutoutMeta) throw Object.assign(new Error('no tidied image'), { status: 422 });
  return { image: result.image, cutoutMeta };
}

/** The traits of an item added before /analyze returned them: read once, then kept with the item. */
export async function readGarmentTraits(uri: string, category: string): Promise<GarmentTraits> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  form.append('category', category);
  const result = await fetchJson(AI_BASE_URL + '/garment-traits', { method: 'POST', headers: await authHeaders(), body: form }, 30000);
  return result?.traits && typeof result.traits === 'object' ? result.traits : {};
}

/** A stylist's reading of an item's photo, made once and kept with the item. */
export async function readGarmentProfile(uri: string, category: string): Promise<GarmentProfile | undefined> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  form.append('category', category);
  const result = await fetchJson(AI_BASE_URL + '/garment-profile', { method: 'POST', headers: await authHeaders(), body: form }, 45000);
  return decodeGarmentProfile(result?.profile);
}

/** How a garment goes with others, read from its card picture on the server (free, local). */
export async function readGarmentStyle(uri: string, category: string, section: string): Promise<string | undefined> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);
  form.append('category', category);
  form.append('section', section);
  const result = await fetchJson(AI_BASE_URL + '/garment-style', { method: 'POST', headers: await authHeaders(), body: form }, 30000);
  return decodeStyleVec(result?.styleVec);
}

// What users do teaches the models (server feedback.py): the category a photo was saved under, and outfit
// ideas saved, tried on or put aside. Fire and forget: a lost example costs nothing.
export function sendCategoryFeedback(analysisId: string, category: string) {
  void (async () => {
    await fetchJson(AI_BASE_URL + '/feedback/category', { method: 'POST', headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisId, category }) }, 15000);
  })().catch(() => {});
}

export type LookAction = 'favorite' | 'tryon' | 'dismiss';
export function sendLookFeedback(action: LookAction, look: { source?: string; event: string; style: string; temperature?: number | null },
  pieces: WardrobeItem[], place: number, precipitation: string | null) {
  void (async () => {
    await fetchJson(AI_BASE_URL + '/feedback/look', { method: 'POST', headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, source: look.source === 'stylist' ? 'stylist' : 'rules', event: look.event, style: look.style,
        temperature: look.temperature ?? null, precipitation, place: Math.min(place, 50),
        pieces: pieces.slice(0, 12).map(item => ({ category: item.category, section: item.section, styleVec: item.styleVec ?? null })) }) }, 15000);
  })().catch(() => {});
}

export type StylistLook = { itemIds: string[]; title: string; why: string; tips: string[] };
export type StylistRequest = { style: string; event: string; gender: string; temperature: number | null; precipitation: string | null;
  anchorId?: string; avoid: string[]; language: string; count: number };
/** Outfit ideas put together by the stylist model from the wardrobe's descriptions (no photos are sent). */
export async function requestStylistLooks(items: WardrobeItem[], request: StylistRequest): Promise<StylistLook[]> {
  const body = { ...request, items: items.slice(0, 400).map(item => ({ id: item.id, section: item.section, category: item.category,
    name: item.name.slice(0, 120), color: item.color.slice(0, 40), profile: item.profile ?? null, traits: item.traits ?? null, styleVec: item.styleVec ?? null })) };
  const result = await fetchJson(AI_BASE_URL + '/looks', { method: 'POST', headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body) }, 40000);
  if (!Array.isArray(result?.looks)) return [];
  return result.looks.filter((look: any) => Array.isArray(look?.itemIds)).map((look: any) => ({
    itemIds: look.itemIds.filter((id: unknown) => typeof id === 'string'), title: typeof look.title === 'string' ? look.title : '',
    why: typeof look.why === 'string' ? look.why : '', tips: Array.isArray(look.tips) ? look.tips.filter((tip: unknown) => typeof tip === 'string') : [] }));
}

// What may spoil a try-on on this photo, found by the server's local models
// before any paid generation: nobody, several people, a cut-off head, a hidden
// face, cut-off feet, a raised arm or a figure too far away.
export type PhotoIssue = 'person' | 'people' | 'head' | 'face' | 'feet' | 'arms' | 'hands' | 'coat' | 'small';

export async function checkTryOnPhoto(uri: string): Promise<PhotoIssue[]> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri, true);
  const result = await fetchJson(AI_BASE_URL + '/tryon-photo-check', {
    method: 'POST',
    headers: await authHeaders(),
    body: form
  }, 30000);
  return Array.isArray(result?.issues) ? result.issues : [];
}

export async function analyzeTryOnModel(uri: string): Promise<TryOnModelResult> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);

  const res = await fetchWithTimeout(AI_BASE_URL + '/tryon-model', {
    method: 'POST',
    headers: await authHeaders(),
    body: form
  }, 45000);

  if (res.ok === false) {
    throw new Error(`AI try-on model failed (${res.status})`);
  }

  return parseJsonOrThrow(res);
}

export async function analyzeTryOnAvatar(uri: string): Promise<TryOnModelResult> {
  const form = new FormData();
  await appendPhoto(form, 'file', uri);

  const res = await fetchWithTimeout(AI_BASE_URL + '/tryon-avatar', {
    method: 'POST',
    headers: await authHeaders(),
    body: form
  }, 45000);

  if (res.ok === false) {
    throw new Error(`AI try-on avatar failed (${res.status})`);
  }

  return parseJsonOrThrow(res);
}

export async function analyzeTryOnGenerate(personUri: string, garmentUri: string): Promise<TryOnGenerateResult> {
  const form = new FormData();
  await appendPhoto(form, 'person_file', personUri);
  await appendPhoto(form, 'garment_file', garmentUri);

  const res = await fetchWithTimeout(
    AI_BASE_URL + '/tryon-generate',
    {
      method: 'POST',
      headers: await authHeaders(),
      body: form
    },
    260000
  );

  const data = await parseJsonOrThrow(res);
  if (!res.ok || data?.error) {
    throw new Error(data?.error || `AI try-on generate failed (${res.status})`);
  }

  return data;
}

export async function analyzeTryOnGenerateLook(
  personUri: string,
  topUri?: string,
  bottomUri?: string,
  shoesUri?: string,
  tuckMode: TuckMode = 'auto',
  compareMode = false,
  qualityMode: TryOnQualityMode = 'quality',
  outerUri?: string,
  topCategory?: string,
  outerCategory?: string,
  requestId?: string,
  owner?: Session,
  // true when the same garments are generated again: the user wants another
  // variant, so the server redoes every layer instead of reusing the base.
  fresh = false,
  // Further tops and a second outer layer, worn over the first ones.
  layers: { top2Uri?: string; top2Category?: string; outer2Uri?: string; outer2Category?: string;
    top3Uri?: string; top3Category?: string; top4Uri?: string; top4Category?: string;
    // Tights, worn under the skirt or dress.
    legwearUri?: string;
    // One hat, scarf, pair of gloves and bag; a bag's category tells a backpack or a clutch from a shoulder bag.
    hatUri?: string; scarfUri?: string; glovesUri?: string; bagUri?: string; bagCategory?: string } = {},
  // How each garment is worn, by upload slot: { top: { tuck: 'tucked' }, outer: { fasten: 'closed' } }.
  garmentOptions: Record<string, { tuck?: string; fasten?: string }> = {}
): Promise<TryOnGenerateResult> {
  const form = new FormData();
  // All photos are prepared at once rather than one after another; the server
  // reads each part by its name, so their order in the form does not matter.
  const garments: [string, string | undefined][] = [['top_file', topUri], ['top2_file', layers.top2Uri], ['top3_file', layers.top3Uri],
    ['top4_file', layers.top4Uri], ['bottom_file', bottomUri], ['legwear_file', layers.legwearUri], ['shoes_file', shoesUri],
    ['outer_file', outerUri], ['outer2_file', layers.outer2Uri], ['hat_file', layers.hatUri], ['scarf_file', layers.scarfUri],
    ['gloves_file', layers.glovesUri], ['bag_file', layers.bagUri]];
  await Promise.all([appendPhoto(form, 'person_file', personUri, true),
    ...garments.filter(([, uri]) => uri).map(([field, uri]) => appendPhoto(form, field, uri!, GARMENT_UPLOAD_MAX_SIDE))]);
  if (topCategory) form.append('top_category', topCategory);
  if (outerCategory) form.append('outer_category', outerCategory);
  if (layers.top2Category) form.append('top2_category', layers.top2Category);
  if (layers.bagUri && layers.bagCategory) form.append('bag_category', layers.bagCategory);
  if (layers.outer2Category) form.append('outer2_category', layers.outer2Category);
  if (layers.top3Category) form.append('top3_category', layers.top3Category);
  if (layers.top4Category) form.append('top4_category', layers.top4Category);
  form.append('tuck_mode', tuckMode);
  if (Object.keys(garmentOptions).length) form.append('garment_options', JSON.stringify(garmentOptions));
  // The app always asks for 'quality'; 'fast' drafts remain only in older history.
  form.append('quality_mode', qualityMode);
  if (fresh) form.append('fresh', 'true');
  if (requestId) { form.append('request_id', requestId); form.append('async_mode', 'true'); }
  if (compareMode) {
    form.append('compare_mode', 'true');
  }

  const timeoutMs = 1080000;
  return fetchJson(
    AI_BASE_URL + '/tryon-generate-look',
    {
      method: 'POST',
      headers: await authHeaders(owner),
      body: form
    },
    requestId ? 90000 : timeoutMs
  );
}

export async function getTryOnJob(id: string, owner: Session): Promise<TryOnGenerateResult> {
  return fetchJson(AI_BASE_URL + '/tryon-jobs/' + encodeURIComponent(id), { headers: await authHeaders(owner) }, 15000);
}

// The closed beta (2026-12): the account's try-on budget from /auth/me, and the support window's two calls.

export type AccountState = { displayName?: string; plan: Plan | null; dailyQuota?: number; spentToday?: number };

/** /auth/me read for its plan (`plan` is null from a server without grants). Throws as fetchJson does (ApiError). */
export async function fetchAccountState(owner?: Session): Promise<AccountState> {
  const data = await fetchJson(AI_BASE_URL + '/auth/me', { headers: await authHeaders(owner) }, 10000);
  return {
    displayName: typeof data?.displayName === 'string' ? data.displayName : undefined,
    plan: decodePlan(data?.plan),
    dailyQuota: typeof data?.dailyQuota === 'number' ? data.dailyQuota : undefined,
    spentToday: typeof data?.spentToday === 'number' ? data.spentToday : undefined,
  };
}

export type SupportFields = { text: string; images: string[]; screen: string; appVersion: string; platform: string; language: string; kind?: string };

/** POST /support (multipart): the words, up to 4 screenshots as repeated `images` parts, where the user was. → { id, createdAt } */
export async function sendSupport(fields: SupportFields, owner?: Session): Promise<{ id: string; createdAt?: number }> {
  const form = new FormData();
  form.append('text', fields.text);
  form.append('screen', fields.screen);
  form.append('appVersion', fields.appVersion);
  form.append('platform', fields.platform);
  form.append('language', fields.language);
  // Optional: `more_tryons` marks «Запросить ещё примерки» (an older server ignores the field).
  if (fields.kind) form.append('kind', fields.kind);
  // One after another: the same field name, in the order they were picked. Each at most 2048 px (≤ 5 MB on the server).
  for (const uri of fields.images.slice(0, 4)) await appendPhoto(form, 'images', uri, true);
  const result = await fetchJson(AI_BASE_URL + '/support', { method: 'POST', headers: await authHeaders(owner), body: form }, 60000);
  return { id: String(result?.id ?? ''), createdAt: typeof result?.createdAt === 'number' ? result.createdAt : undefined };
}

/** GET /support/mine: the user's own messages, as the server has them. */
export async function listSupport(owner?: Session): Promise<SupportMessage[]> {
  return decodeSupportList(await fetchJson(AI_BASE_URL + '/support/mine', { headers: await authHeaders(owner) }, 15000));
}
