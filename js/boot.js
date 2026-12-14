(() => {
  const failsafe = window.setTimeout(() => {
    document.documentElement.classList.add('aether-ready');
  }, 500);
  window.__aetherClearBootFailsafe = () => window.clearTimeout(failsafe);

  try {
    const raw = localStorage.getItem('aether_boot_v1');
    if (!raw) return;
    const data = JSON.parse(raw);
    const root = document.documentElement.style;

    if (typeof data.glassBlur === 'number') {
      root.setProperty('--glass-blur', `${data.glassBlur}px`);
    }
    if (typeof data.glassOpacity === 'number') {
      root.setProperty('--glass-bg', `rgba(15, 20, 30, ${data.glassOpacity})`);
    }
    if (typeof data.wallpaperDim === 'number') {
      root.setProperty('--wallpaper-dim', String(data.wallpaperDim));
    }
    if (typeof data.wallpaperBlur === 'number') {
      root.setProperty('--wallpaper-blur', `${data.wallpaperBlur}px`);
      root.setProperty('--wallpaper-scale', (1 + data.wallpaperBlur * 0.003).toFixed(4));
    }

    const willRotateNext =
      data.wallpaperCadence === 'newtab' &&
      !data.wallpaperPinned &&
      data.wallpaperMode !== 'custom' &&
      typeof data.nextBootPreview === 'string' &&
      data.nextBootPreview.startsWith('data:image/');

    const chosenAccent = willRotateNext && data.nextAccentColor ? data.nextAccentColor : data.accentColor;
    const chosenRgb = willRotateNext && data.nextAccentRgb ? data.nextAccentRgb : data.accentRgb;
    const chosenLuma = willRotateNext && typeof data.nextAvgLuma === 'number' ? data.nextAvgLuma : data.avgLuma;
    const chosenPreview = willRotateNext ? data.nextBootPreview : data.bootPreview;

    if (typeof chosenAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(chosenAccent)) {
      root.setProperty('--accent-color', chosenAccent);
    }
    if (typeof chosenRgb === 'string' && /^\d+,\s*\d+,\s*\d+$/.test(chosenRgb)) {
      root.setProperty('--accent-rgb', chosenRgb);
    }
    if (typeof chosenLuma === 'number' && chosenLuma > 0.52) {
      root.setProperty('--adaptive-scrim', String(Math.min(0.24, (chosenLuma - 0.52) * 0.48).toFixed(3)));
    }
    if (typeof chosenPreview === 'string' && chosenPreview.startsWith('data:image/')) {
      root.setProperty('--boot-preview', `url("${chosenPreview}")`);
    }

    if (
      data.liquidRefraction === true ||
      typeof data.clockStyle === 'string' ||
      data.liveEcoGlass !== undefined ||
      typeof data.wallpaperBlur === 'number'
    ) {
      document.addEventListener('DOMContentLoaded', () => {
        if (data.liquidRefraction === true) {
          document.body.classList.add('is-liquid-refract');
        }
        document.body.classList.toggle('is-video-eco', data.liveEcoGlass !== false);
        document.body.classList.toggle('is-video-blurred', Number(data.wallpaperBlur) > 0);
        if (typeof data.clockStyle === 'string') {
          document.body.dataset.clockStyle = data.clockStyle;
        }
      });
    }
  } catch {
    // Ignore corrupted boot cache and fall back to CSS defaults
  }
})();
