/** A cut-out garment (a PNG with a transparent ground) stands on its own; any other photo has its own ground and is shown as a print. */
export const isCutout = (uri?: string | null) => Boolean(uri && (/^data:image\/png/i.test(uri) || /\.png(\?|$)/i.test(uri)));
