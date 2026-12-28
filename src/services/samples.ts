import { Asset } from 'expo-asset';
import { WardrobeItem } from '../data/mock';
import { sampleItem, SampleKey } from '../domain/samples';

/** The pictures of the ready-made garments: the cut-out for the card and the photo on white the try-on is made from. */
const PICTURES: Record<SampleKey, { card: number; photo: number }> = {
  sweater: { card: require('../../assets/sample/wardrobe/sweater.png'), photo: require('../../assets/sample/wardrobe/sweater-photo.jpg') },
  jacket: { card: require('../../assets/sample/wardrobe/jacket.png'), photo: require('../../assets/sample/wardrobe/jacket-photo.jpg') },
  dress: { card: require('../../assets/sample/wardrobe/dress.png'), photo: require('../../assets/sample/wardrobe/dress-photo.jpg') },
  jeans: { card: require('../../assets/sample/wardrobe/jeans.png'), photo: require('../../assets/sample/wardrobe/jeans-photo.jpg') },
  shirt: { card: require('../../assets/sample/wardrobe/shirt.png'), photo: require('../../assets/sample/wardrobe/shirt-photo.jpg') },
  skirt: { card: require('../../assets/sample/wardrobe/skirt.png'), photo: require('../../assets/sample/wardrobe/skirt-photo.jpg') },
  boots: { card: require('../../assets/sample/wardrobe/boots.png'), photo: require('../../assets/sample/wardrobe/boots-photo.jpg') },
  trousers: { card: require('../../assets/sample/wardrobe/trousers.png'), photo: require('../../assets/sample/wardrobe/trousers-photo.jpg') },
  bag: { card: require('../../assets/sample/wardrobe/bag.png'), photo: require('../../assets/sample/wardrobe/bag-photo.jpg') },
};

/** The picture on the shelf, as an Image source. */
export const samplePicture = (key: SampleKey) => PICTURES[key].card;

/** The bundled picture as a file of its own (its real extension kept: the upload and the cut-out test read it). */
async function fileOf(picture: number) {
  const asset = Asset.fromModule(picture);
  if (!asset.localUri) await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  if (!uri) throw new Error('no sample picture');
  return uri;
}

/** The ready-made garments as wardrobe items; the wardrobe then copies their pictures to the account's folder as any other's. */
export async function loadSamples(keys: readonly SampleKey[], name: (source: string) => string): Promise<WardrobeItem[]> {
  const now = Date.now();
  return Promise.all(keys.map(async (key, at) => {
    const [card, photo] = await Promise.all([fileOf(PICTURES[key].card), fileOf(PICTURES[key].photo)]);
    return sampleItem(key, { card, photo }, name, now + at);
  }));
}
