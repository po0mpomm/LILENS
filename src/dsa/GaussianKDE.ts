/**
 * True O(W * H) 3-Pass Sliding-Window Gaussian KDE Convolution on TypedArrays.
 *
 * Why custom:
 * Approximates a 2D Gaussian kernel via Central Limit Theorem (Ivan Kutskir
 * algorithm) in constant time independent of kernel sigma/radius, feeding both
 * 3D GPU DataTextures and 2D Canvas heatmaps with zero per-cell allocations.
 */

function getBoxSizes(sigma: number, passes = 3): number[] {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / passes + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const mIdeal =
    (12 * sigma * sigma - passes * wl * wl - 4 * passes * wl - 3 * passes) /
    (-4 * wl - 4);
  const m = Math.round(mIdeal);
  const sizes: number[] = [];
  for (let i = 0; i < passes; i++) {
    sizes.push(i < m ? wl : wu);
  }
  return sizes;
}

function blurH(
  src: Float32Array,
  dest: Float32Array,
  width: number,
  height: number,
  radius: number
): void {
  if (radius <= 0) {
    dest.set(src);
    return;
  }
  const r = Math.min(radius, Math.floor((width - 1) / 2));
  const iarr = 1 / (r + r + 1);
  for (let y = 0; y < height; y++) {
    let ti = y * width;
    let li = ti;
    let ri = ti + r;
    const fv = src[ti];
    const lv = src[ti + width - 1];
    let val = (r + 1) * fv;
    for (let j = 0; j < r; j++) val += src[ti + j];
    for (let j = 0; j <= r; j++) {
      val += src[ri++] - fv;
      dest[ti++] = val * iarr;
    }
    for (let j = r + 1; j < width - r; j++) {
      val += src[ri++] - src[li++];
      dest[ti++] = val * iarr;
    }
    for (let j = width - r; j < width; j++) {
      val += lv - src[li++];
      dest[ti++] = val * iarr;
    }
  }
}

function blurV(
  src: Float32Array,
  dest: Float32Array,
  width: number,
  height: number,
  radius: number
): void {
  if (radius <= 0) {
    dest.set(src);
    return;
  }
  const r = Math.min(radius, Math.floor((height - 1) / 2));
  const iarr = 1 / (r + r + 1);
  for (let x = 0; x < width; x++) {
    let ti = x;
    let li = x;
    let ri = x + r * width;
    const fv = src[ti];
    const lv = src[ti + width * (height - 1)];
    let val = (r + 1) * fv;
    for (let j = 0; j < r; j++) val += src[ti + j * width];
    for (let j = 0; j <= r; j++) {
      val += src[ri] - fv;
      dest[ti] = val * iarr;
      ri += width;
      ti += width;
    }
    for (let j = r + 1; j < height - r; j++) {
      val += src[ri] - src[li];
      dest[ti] = val * iarr;
      li += width;
      ri += width;
      ti += width;
    }
    for (let j = height - r; j < height; j++) {
      val += lv - src[li];
      dest[ti] = val * iarr;
      li += width;
      ti += width;
    }
  }
}

export function gaussianBlurKDE(
  grid: Float32Array,
  width: number,
  height: number,
  sigma: number
): Float32Array {
  if (sigma <= 0.4) return new Float32Array(grid);
  const boxes = getBoxSizes(sigma, 3);
  let src = new Float32Array(grid);
  let dest = new Float32Array(grid.length);
  const tmp = new Float32Array(grid.length);

  for (let i = 0; i < 3; i++) {
    const r = Math.max(0, Math.floor((boxes[i] - 1) / 2));
    blurH(src, tmp, width, height, r);
    blurV(tmp, dest, width, height, r);
    const swap = src;
    src = dest;
    dest = swap;
  }
  return src;
}
