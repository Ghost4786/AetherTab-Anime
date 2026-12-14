const SAMPLE_W = 64;
const SAMPLE_H = 36;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }

  h /= 6;
  return { h, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
  };
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

async function decodeBlobToSource(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close()
      };
    } catch {
      // Fallback to Image element
    }
  }

  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objUrl;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objUrl)
    };
  } catch (err) {
    URL.revokeObjectURL(objUrl);
    throw err;
  }
}

function extractPaletteFromCanvas(canvas, ctx, width, height) {
  const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);

  // Vibrancy-weighted quantized HSL buckets (12 hue x 3 sat x 3 light) + average luminance
  const buckets = new Map();
  let lumaSum = 0;
  let pixelCount = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    lumaSum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    pixelCount += 1;
    const { h, s, l } = rgbToHsl(r, g, b);

    // De-prioritize near-black, pure white, or washed-out grays
    if (l < 0.08 || l > 0.94 || s < 0.12) continue;

    const hBin = Math.min(11, Math.floor(h * 12));
    const sBin = Math.min(2, Math.floor(s * 3));
    const lBin = Math.min(2, Math.floor(l * 3));
    const key = `${hBin}:${sBin}:${lBin}`;

    const weight = 0.25 + s * 2.4 + (1 - Math.abs(l - 0.52));
    const entry = buckets.get(key) || { weight: 0, rSum: 0, gSum: 0, bSum: 0 };
    entry.weight += weight;
    entry.rSum += r * weight;
    entry.gSum += g * weight;
    entry.bSum += b * weight;
    buckets.set(key, entry);
  }

  let finalHex = '#7cc4ff';
  let finalRgb = '124, 196, 255';

  if (buckets.size > 0) {
    let best = null;
    for (const entry of buckets.values()) {
      if (!best || entry.weight > best.weight) {
        best = entry;
      }
    }

    if (best && best.weight > 0) {
      const avgR = best.rSum / best.weight;
      const avgG = best.gSum / best.weight;
      const avgB = best.bSum / best.weight;
      const hsl = rgbToHsl(avgR, avgG, avgB);

      // Clamp S and L for balanced contrast on frosted glass without neon washout
      const clampedS = clamp(hsl.s, 0.42, 0.76);
      const clampedL = clamp(hsl.l, 0.58, 0.72);
      const tuned = hslToRgb(hsl.h, clampedS, clampedL);
      finalHex = rgbToHex(tuned.r, tuned.g, tuned.b);
      finalRgb = `${tuned.r}, ${tuned.g}, ${tuned.b}`;
    }
  }

  let previewDataUrl = '';
  try {
    previewDataUrl = canvas.toDataURL('image/webp', 0.55);
    if (!previewDataUrl.startsWith('data:image/webp')) {
      previewDataUrl = canvas.toDataURL('image/jpeg', 0.55);
    }
  } catch {
    previewDataUrl = '';
  }

  const avgLuma = pixelCount > 0 ? lumaSum / pixelCount : 0.35;

  return {
    accentHex: finalHex,
    accentRgb: finalRgb,
    avgLuma: Number(avgLuma.toFixed(3)),
    previewDataUrl,
    width,
    height
  };
}

export async function analyzeImageBlob(blob) {
  const decoded = await decodeBlobToSource(blob);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        accentHex: '#7cc4ff',
        accentRgb: '124, 196, 255',
        avgLuma: 0.35,
        previewDataUrl: '',
        width: decoded.width,
        height: decoded.height
      };
    }

    ctx.drawImage(decoded.source, 0, 0, SAMPLE_W, SAMPLE_H);
    return extractPaletteFromCanvas(canvas, ctx, decoded.width, decoded.height);
  } finally {
    decoded.cleanup();
  }
}

export function analyzeVideoElement(video) {
  const width = video?.videoWidth || 1920;
  const height = video?.videoHeight || 1080;
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !video || video.readyState < 2) {
    return {
      accentHex: '#7cc4ff',
      accentRgb: '124, 196, 255',
      avgLuma: 0.35,
      previewDataUrl: '',
      width,
      height
    };
  }

  ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
  return extractPaletteFromCanvas(canvas, ctx, width, height);
}

export async function analyzeVideoBlob(blob) {
  const objUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (ok) resolve();
        else reject(err || new Error('Video frame capture failed'));
      };

      const timer = window.setTimeout(() => done(false, new Error('Video decode timeout')), 4500);

      video.addEventListener(
        'loadeddata',
        () => {
          const targetSeek = Number.isFinite(video.duration) && video.duration > 0.4 ? 0.18 : 0;
          if (targetSeek > 0) {
            const seekTimer = window.setTimeout(() => done(true), 600);
            video.addEventListener(
              'seeked',
              () => {
                window.clearTimeout(seekTimer);
                done(true);
              },
              { once: true }
            );
            try {
              video.currentTime = targetSeek;
            } catch {
              window.clearTimeout(seekTimer);
              done(true);
            }
          } else {
            done(true);
          }
        },
        { once: true }
      );

      video.addEventListener(
        'error',
        () => done(false, new Error('Unsupported or corrupt video stream')),
        { once: true }
      );

      video.src = objUrl;
      video.load();
    });

    const width = video.videoWidth || 1920;
    const height = video.videoHeight || 1080;
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        accentHex: '#7cc4ff',
        accentRgb: '124, 196, 255',
        avgLuma: 0.35,
        previewDataUrl: '',
        width,
        height
      };
    }

    ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    return extractPaletteFromCanvas(canvas, ctx, width, height);
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objUrl);
  }
}
