// The kit's pure maths (no React Native: tests/stage-collection.cjs runs it in node).

/** Where scale index i sits along a scale `width` wide with `count` numbers. */
export const scaleX = (i: number, count: number, width: number) => (count <= 1 ? width / 2 : (i * (width - 2)) / (count - 1) + 1);

/**
 * «TryLook» in Geologica 600, measured: the name is 3.946 em wide before tracking. With its line box one em, its height
 * over width and where its cap line and baseline fall as shares of its height (the face's 1.25 em box is centred).
 */
const TRACKING = -0.045;
export const WORDMARK_METRICS = { ratio: 1 / (3.946 + TRACKING * 6), tracking: TRACKING, capTop: 0.15, baseline: 0.85 };
