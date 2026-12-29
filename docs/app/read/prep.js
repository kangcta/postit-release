// 글자를 읽기 전에 그림을 손본다(따로 도는 줄에서). 표의 줄은 글자 읽기를 크게 방해하므로 지우고, 그늘진 사진은 밝기를 고른다.
onmessage = e => {
  const { w, h, buf } = e.data, d = new Uint8ClampedArray(buf), n = w * h, g = new Uint8ClampedArray(n); let s = 0;
  for (let i = 0, j = 0; j < n; i += 4, j++) { g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; s += g[j]; }
  if (s / n < 110) for (let j = 0; j < n; j++) g[j] = 255 - g[j];   // 어두운 바탕에 밝은 글씨
  // 둘레의 평균 밝기
  const W = w + 1, I = new Float64Array(W * (h + 1)), R = Math.max(12, Math.round(Math.max(w, h) / 50)), b = new Uint8Array(n), m = new Float32Array(n);
  for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + r; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1), a = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
    m[y * w + x] = a; b[y * w + x] = g[y * w + x] < a * .85 ? 1 : 0;
  }
  // 길게 이어진 검은 줄 찾기
  const L = Math.max(60, Math.round(Math.min(w, h) / 12)), kill = new Uint8Array(n);
  const lines = (many, len, at) => {
    for (let k = 0; k < many; k++) for (let t = 0, from = -1, gap = 0; t <= len; t++) {
      if (t < len && b[at(k, t)]) { if (from < 0) from = t; gap = 0; } else if (from >= 0 && (++gap > 1 || t === len)) { if (t - gap - from >= L) for (let q = from; q < t; q++) kill[at(k, q)] = 1; from = -1; gap = 0; }
    }
  };
  lines(h, w, (k, t) => k * w + t); lines(w, h, (k, t) => t * w + k);
  for (let j = 0; j < n; j++) {
    const line = kill[j] || kill[j - 1] || kill[j + 1] || kill[j - w] || kill[j + w], v = ((line ? 235 : Math.min(255, g[j] * 235 / Math.max(40, m[j]))) - 60) * 255 / 150;
    d[j * 4] = d[j * 4 + 1] = d[j * 4 + 2] = v; d[j * 4 + 3] = 255;
  }
  postMessage(d.buffer, [d.buffer]);
};
