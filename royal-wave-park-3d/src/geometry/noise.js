// Nhiễu giá trị 2D có seed (đủ nhanh để dựng heightfield núi trong JS)
export function makeNoise2D(seed = 1337) {
  const perm = new Uint8Array(512); const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y) => { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function noise(x, y) { // Perlin gradient noise ∈ ~[-1,1]
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y); const A = perm[X] + Y, B = perm[X + 1] + Y;
    const l = (a, b, t) => a + t * (b - a);
    return l(l(grad(perm[A], x, y), grad(perm[B], x - 1, y), u), l(grad(perm[A + 1], x, y - 1), grad(perm[B + 1], x - 1, y - 1), u), v) * 0.35;
  }
  function fbm(x, y, oct = 5, lac = 2, gain = 0.5) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f); n += a; a *= gain; f *= lac; } return s / n; }
  function ridged(x, y, oct = 5) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise(x * f, y * f) * 2.2); v *= v; s += a * v; n += a; a *= 0.5; f *= 2.03; } return s / n; }
  return { noise, fbm, ridged };
}
