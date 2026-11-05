import { ComponentType, RefAttributes } from 'react';
import { DOT_SKSL } from './dotField';

type PictureView = { nativeId: number; redraw: () => void };
export type DotEngine = {
  View: ComponentType<{ style?: object } & RefAttributes<PictureView>>;
  /** Paints one frame of the shader into the view, with no React in between. */
  paint: (view: PictureView, width: number, height: number, uniforms: number[]) => void;
};

let cached: DotEngine | null | undefined;

// Loaded on first use: without the package, its native side or a compiled shader the generation picture stands still instead
// of failing. Metro treats a require in a try as optional, so a checkout that has not run npm install yet still bundles.
export function loadDots(): DotEngine | null {
  if (cached !== undefined) return cached;
  try {
    // Not the package root: it also loads the Canvas renderer, which asks for react-native-reanimated, and in development
    // that failure surfaces as a red error screen even inside this try. This effect needs only these two pieces.
    require('@shopify/react-native-skia/src/skia/NativeSetup');
    const { Skia } = require('@shopify/react-native-skia/src/skia/Skia');
    const { SkiaPictureView } = require('@shopify/react-native-skia/src/views/SkiaPictureView');
    const api = (globalThis as { SkiaViewApi?: { setJsiProperty: (id: number, name: string, value: unknown) => void } }).SkiaViewApi;
    const effect = Skia.RuntimeEffect.Make(DOT_SKSL);
    if (!effect || !api) { cached = null; return null; }
    const recorder = Skia.PictureRecorder();
    const paint = Skia.Paint();
    cached = {
      View: SkiaPictureView,
      paint(view, width, height, uniforms) {
        const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
        paint.setShader(effect.makeShader(uniforms));
        canvas.drawPaint(paint);
        // Set directly rather than as a prop: a prop would mean a React commit on every frame.
        api.setJsiProperty(view.nativeId, 'picture', recorder.finishRecordingAsPicture());
        view.redraw();
      },
    };
  } catch {
    cached = null;
  }
  return cached;
}
