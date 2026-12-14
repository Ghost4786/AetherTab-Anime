export const DEFAULT_SETTINGS = Object.freeze({
  userName: 'Traveler',
  clockStyle: 'editorial',
  clock24h: false,
  showSeconds: false,
  glassBlur: 18,
  glassOpacity: 0.35,
  wallpaperDim: 0.22,
  wallpaperBlur: 0,
  liquidRefraction: false,
  wallpaperTags: '',
  wallpaperCadence: 'newtab',
  wallpaperPinned: false,
  wallpaperMode: 'wallhaven',
  liveEnabled: false,
  liveSource: 'video',
  liveContent: 'mixed',
  liveCategory: 'all',
  liveEcoGlass: true,
  motionEffect: 'sakura',
  searchEngine: 'google',
  bookmarksView: 'grid',
  showSearch: true,
  showDock: true,
  showWeather: true,
  showPomodoro: true,
  showScratchpad: true,
  weatherUnit: 'celsius',
  weatherCity: '',
  weatherLat: '',
  weatherLon: '',
  widgetPositions: {},
  widgetSizes: {}
});

export const DEFAULT_DOCK = Object.freeze([
  { id: 'dock-github', title: 'GitHub', url: 'https://github.com' },
  { id: 'dock-youtube', title: 'YouTube', url: 'https://www.youtube.com' },
  { id: 'dock-gmail', title: 'Gmail', url: 'https://mail.google.com' },
  { id: 'dock-chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com' },
  { id: 'dock-mdn', title: 'MDN Docs', url: 'https://developer.mozilla.org' },
  { id: 'dock-wallhaven', title: 'Wallhaven', url: 'https://wallhaven.cc' }
]);

const BOOT_CACHE_KEY = 'aether_boot_v1';
const STORAGE_KEYS = {
  settings: 'aether_settings',
  dock: 'aether_dock',
  todos: 'aether_todos',
  notes: 'aether_notes'
};

const hasChromeSync = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.sync);

const hasChromeLocal = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);

function cloneValue(val) {
  return JSON.parse(JSON.stringify(val));
}

export async function syncGet(key, fallback) {
  if (hasChromeSync()) {
    try {
      const result = await chrome.storage.sync.get(key);
      if (result && result[key] !== undefined) {
        return result[key];
      }
      return cloneValue(fallback);
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = localStorage.getItem(`sync_${key}`);
    return raw ? JSON.parse(raw) : cloneValue(fallback);
  } catch {
    return cloneValue(fallback);
  }
}

export async function syncSet(key, value) {
  if (hasChromeSync()) {
    try {
      await chrome.storage.sync.set({ [key]: value });
      return;
    } catch {
      // Fallback below if quota exceeded or outside extension
    }
  }
  try {
    localStorage.setItem(`sync_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function localGet(key, fallback) {
  if (hasChromeLocal()) {
    try {
      const result = await chrome.storage.local.get(key);
      if (result && result[key] !== undefined) {
        return result[key];
      }
      return cloneValue(fallback);
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = localStorage.getItem(`local_${key}`);
    return raw ? JSON.parse(raw) : cloneValue(fallback);
  } catch {
    return cloneValue(fallback);
  }
}

export async function localSet(key, value) {
  if (hasChromeLocal()) {
    try {
      await chrome.storage.local.set({ [key]: value });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    localStorage.setItem(`local_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function loadSettings() {
  const saved = await syncGet(STORAGE_KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export async function saveSettings(settings) {
  await syncSet(STORAGE_KEYS.settings, settings);
}

export async function loadDockItems() {
  const saved = await syncGet(STORAGE_KEYS.dock, null);
  if (Array.isArray(saved)) {
    return saved;
  }
  return cloneValue(DEFAULT_DOCK);
}

export async function saveDockItems(items) {
  await syncSet(STORAGE_KEYS.dock, items);
}

export async function loadTodos() {
  const saved = await syncGet(STORAGE_KEYS.todos, []);
  return Array.isArray(saved) ? saved : [];
}

export async function saveTodos(todos) {
  await syncSet(STORAGE_KEYS.todos, todos);
}

export async function loadNotes() {
  const saved = await syncGet(STORAGE_KEYS.notes, '');
  return typeof saved === 'string' ? saved : '';
}

export async function saveNotes(notes) {
  await syncSet(STORAGE_KEYS.notes, notes);
}

export function hexToRgbTuple(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '124, 196, 255';
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function computeAdaptiveScrim(avgLuma) {
  if (typeof avgLuma !== 'number' || !Number.isFinite(avgLuma) || avgLuma <= 0.52) {
    return 0;
  }
  return Number(Math.min(0.24, (avgLuma - 0.52) * 0.48).toFixed(3));
}

export function applyVisualVariables(
  settings,
  accentHex = null,
  bootPreview = null,
  avgLuma = null
) {
  const root = document.documentElement.style;
  root.setProperty('--glass-blur', `${settings.glassBlur}px`);
  root.setProperty('--glass-bg', `rgba(15, 20, 30, ${settings.glassOpacity})`);
  root.setProperty('--wallpaper-dim', String(settings.wallpaperDim));
  root.setProperty('--wallpaper-blur', `${settings.wallpaperBlur}px`);
  root.setProperty('--wallpaper-scale', (1 + settings.wallpaperBlur * 0.003).toFixed(4));

  if (document.body) {
    document.body.classList.toggle('is-liquid-refract', Boolean(settings.liquidRefraction));
    document.body.classList.toggle('is-video-eco', settings.liveEcoGlass !== false);
    document.body.classList.toggle('is-video-blurred', Number(settings.wallpaperBlur) > 0);
    document.body.dataset.clockStyle = settings.clockStyle || 'editorial';
  }

  let existingBoot = {};
  try {
    existingBoot = JSON.parse(localStorage.getItem(BOOT_CACHE_KEY) || '{}');
  } catch {
    existingBoot = {};
  }

  const finalAccent = accentHex || existingBoot.accentColor || '#7cc4ff';
  const finalRgb = hexToRgbTuple(finalAccent);
  const finalPreview = bootPreview !== null ? bootPreview : existingBoot.bootPreview || '';
  const finalLuma = typeof avgLuma === 'number' ? avgLuma : existingBoot.avgLuma;
  const adaptiveScrim = computeAdaptiveScrim(finalLuma);

  root.setProperty('--accent-color', finalAccent);
  root.setProperty('--accent-rgb', finalRgb);
  root.setProperty('--adaptive-scrim', String(adaptiveScrim));
  if (finalPreview) {
    root.setProperty('--boot-preview', `url("${finalPreview}")`);
  }

  try {
    localStorage.setItem(
      BOOT_CACHE_KEY,
      JSON.stringify({
        glassBlur: settings.glassBlur,
        glassOpacity: settings.glassOpacity,
        wallpaperDim: settings.wallpaperDim,
        wallpaperBlur: settings.wallpaperBlur,
        liquidRefraction: Boolean(settings.liquidRefraction),
        clockStyle: settings.clockStyle || 'editorial',
        wallpaperCadence: settings.wallpaperCadence || 'newtab',
        wallpaperPinned: Boolean(settings.wallpaperPinned),
        wallpaperMode: settings.wallpaperMode || 'wallhaven',
        liveEnabled: Boolean(settings.liveEnabled),
        liveSource: settings.liveSource || 'video',
        liveEcoGlass: settings.liveEcoGlass !== false,
        accentColor: finalAccent,
        accentRgb: finalRgb,
        avgLuma: typeof finalLuma === 'number' ? finalLuma : null,
        bootPreview: finalPreview,
        nextBootPreview: existingBoot.nextBootPreview || '',
        nextAccentColor: existingBoot.nextAccentColor || '',
        nextAccentRgb: existingBoot.nextAccentRgb || '',
        nextAvgLuma: typeof existingBoot.nextAvgLuma === 'number' ? existingBoot.nextAvgLuma : null,
        widgetPositions:
          settings.widgetPositions && typeof settings.widgetPositions === 'object'
            ? settings.widgetPositions
            : {},
        widgetSizes:
          settings.widgetSizes && typeof settings.widgetSizes === 'object'
            ? settings.widgetSizes
            : {}
      })
    );
  } catch {
    // Ignore localStorage failures
  }
}

export function saveNextBootHint(record) {
  try {
    const existingBoot = JSON.parse(localStorage.getItem(BOOT_CACHE_KEY) || '{}');
    const updated = {
      ...existingBoot,
      nextBootPreview: record?.previewDataUrl || '',
      nextAccentColor: record?.accentHex || '',
      nextAccentRgb: record?.accentRgb || '',
      nextAvgLuma: typeof record?.avgLuma === 'number' ? record.avgLuma : null
    };
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore localStorage failures
  }
}

export function showToast(message, durationMs = 2600) {
  const region = document.getElementById('toast-region');
  if (!region || !message) return;

  while (region.children.length >= 2) {
    region.firstElementChild?.remove();
  }

  const pill = document.createElement('div');
  pill.className = 'toast-pill';
  pill.textContent = message;
  region.appendChild(pill);

  requestAnimationFrame(() => {
    pill.classList.add('is-visible');
  });

  window.setTimeout(() => {
    pill.classList.remove('is-visible');
    window.setTimeout(() => {
      pill.remove();
    }, 220);
  }, durationMs);
}
