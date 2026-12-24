// The app's prepared pictures of light (assets/light), each with its pixel size so an <Image> gets an explicit one.
export const STAGE_IMAGES = {
  /** A soft contact shadow under a standing garment (black with alpha). */
  contactShadow: { source: require('../../../assets/light/contact-shadow.png') as number, width: 400, height: 64 }
} as const;
