// Internal low-res buffer sized ~270px wide, scaled by an integer factor to the device.
export const TARGET_W = 270;

export function computeView(cssW, cssH, dpr) {
  const devW = Math.round(cssW * dpr), devH = Math.round(cssH * dpr);
  const scale = Math.max(1, Math.round(devW / TARGET_W));
  const w = Math.ceil(devW / scale), h = Math.ceil(devH / scale);
  return { w, h, scale, devW, devH, dpr };
}
