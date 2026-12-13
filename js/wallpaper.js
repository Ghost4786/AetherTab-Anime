import { getMedia, getAllMediaKeys, putMedia, deleteMedia } from './db.js';
import { analyzeImageBlob } from './color.js';
import { applyVisualVariables, saveNextBootHint, localGet, localSet, showToast } from './storage.js';

const WALLHAVEN_BASE =
  'https://wallhaven.cc/api/v1/search?categories=010&purity=100&ratios=16x9,16x10&atleast=1920x1080&sorting=toplist&topRange=1y';
const CACHE_KEY = 'wallhaven_queue_v2';
const RECENT_IDS_KEY = 'wallhaven_recent_v1';
const MAX_PAGE_POOL = 24;
const PREFETCH_TARGET = 3;
const MAX_PREFERRED_BYTES = 7.5 * 1024 * 1024;
const RECENT_HISTORY_LIMIT = 80;
const FETCH_TIMEOUT_MS = 12000;

let state = {
  settings: null,
  onSettingsPatch: null,
  activeSlot: 'a',
  activeObjectUrl: null,
  activeEpoch: 0,
  isBusy: false,
  prefetchPromise: null,
  prefetchFirstPromise: null
};

const dom = {
  layerA: null,
  layerB: null,
  bootLayer: null,
  metaLink: null,
  metaText: null,
  pinBtn: null,
  nextBtn: null
};

function parseTagPool(rawTags) {
  return String(rawTags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

function buildSearchUrl(query, page) {
  const url = new URL(WALLHAVEN_BASE);
  url.searchParams.set('page', String(page));
  if (query) {
    url.searchParams.set('q', query);
  }
  return url.toString();
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function isRotationDue(activeRecord, settings) {
  if (!activeRecord) return true;
  if (settings.wallpaperPinned) return false;
  if (settings.wallpaperMode === 'custom') return false;

  const cadence = settings.wallpaperCadence || 'newtab';
  if (cadence === 'manual') return false;
  if (cadence === 'newtab') return true;

  const ageMs = Date.now() - (activeRecord.savedAt || 0);
  if (cadence === 'hourly') {
    return ageMs >= 3600 * 1000;
  }
  if (cadence === 'daily') {
    const savedDay = new Date(activeRecord.savedAt || 0).toDateString();
    return savedDay !== new Date().toDateString();
  }
  return false;
}

function updateMetaUI(record) {
  if (!dom.metaLink || !dom.metaText) return;
  if (!record) {
    dom.metaLink.hidden = true;
    return;
  }
  dom.metaLink.hidden = false;
  if (record.isCustom) {
    dom.metaLink.href = '#';
    dom.metaLink.dataset.custom = '1';
    dom.metaLink.removeAttribute('target');
    dom.metaText.textContent = record.resolution
      ? `Custom · ${record.resolution}`
      : 'Custom Wallpaper';
  } else {
    dom.metaLink.href = record.sourceUrl || 'https://wallhaven.cc';
    dom.metaLink.dataset.custom = '0';
    dom.metaLink.setAttribute('target', '_blank');
    dom.metaText.textContent = record.resolution
      ? `Wallhaven · ${record.resolution}`
      : 'Wallhaven';
  }
}

function renderRecordToStage(record) {
  if (!record || !record.blob || record.blob.size === 0 || (!dom.layerA && !dom.layerB)) {
    return Promise.resolve();
  }

  const nextSlot = state.activeSlot === 'a' ? 'b' : 'a';
  const targetImg = nextSlot === 'a' ? dom.layerA : dom.layerB;
  const prevImg = nextSlot === 'a' ? dom.layerB : dom.layerA;

  if (!targetImg) return Promise.resolve();

  const nextUrl = URL.createObjectURL(record.blob);
  const previousUrl = state.activeObjectUrl;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const safetyTimer = window.setTimeout(finish, 220);

    const finalizeSwap = () => {
      window.clearTimeout(safetyTimer);
      targetImg.classList.add('is-active');
      if (prevImg) {
        prevImg.classList.remove('is-active');
      }
      if (dom.bootLayer) {
        dom.bootLayer.style.opacity = '0';
      }

      state.activeSlot = nextSlot;
      state.activeObjectUrl = nextUrl;

      if (record.accentHex) {
        applyVisualVariables(
          state.settings,
          record.accentHex,
          record.previewDataUrl || '',
          record.avgLuma ?? null
        );
      }
      updateMetaUI(record);

      if (previousUrl) {
        window.setTimeout(() => {
          URL.revokeObjectURL(previousUrl);
        }, 750);
      }
      finish();
    };

    targetImg.onload = () => {
      if (typeof targetImg.decode === 'function') {
        targetImg.decode().catch(() => {}).finally(finalizeSwap);
      } else {
        finalizeSwap();
      }
    };

    targetImg.onerror = () => {
      window.clearTimeout(safetyTimer);
      URL.revokeObjectURL(nextUrl);
      finish();
    };

    targetImg.src = nextUrl;
  });
}

async function getRecentIds() {
  const list = await localGet(RECENT_IDS_KEY, []);
  return Array.isArray(list) ? list : [];
}

async function recordShownId(wallhavenId) {
  if (!wallhavenId) return;
  const existing = await getRecentIds();
  const deduped = existing.filter((id) => id !== wallhavenId);
  deduped.push(wallhavenId);
  if (deduped.length > RECENT_HISTORY_LIMIT) {
    deduped.splice(0, deduped.length - RECENT_HISTORY_LIMIT);
  }
  await localSet(RECENT_IDS_KEY, deduped);
}

async function fetchWallhavenBatch(rawTags, page, allowTagFallback = true) {
  const pool = parseTagPool(rawTags);
  const chosenTag = pool.length > 0 ? pool[(page - 1) % pool.length] : '';
  const searchUrl = buildSearchUrl(chosenTag, page);

  const response = await fetchWithTimeout(searchUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Wallhaven API HTTP ${response.status}`);
  }

  const payload = await response.json();
  let items = Array.isArray(payload?.data) ? payload.data : [];
  let lastPage = Number(payload?.meta?.last_page) || 1;
  let usedFallback = false;

  if (items.length === 0 && chosenTag && allowTagFallback) {
    const fallbackRes = await fetchWithTimeout(buildSearchUrl('', 1), { cache: 'no-store' });
    if (fallbackRes.ok) {
      const fallbackData = await fallbackRes.json();
      items = Array.isArray(fallbackData?.data) ? fallbackData.data : [];
      lastPage = Number(fallbackData?.meta?.last_page) || 1;
      usedFallback = items.length > 0;
    }
  }

  return { items, lastPage, usedFallback, chosenTag };
}

function chooseNextPage(cache, tagsKey) {
  if (!cache || cache.tagsKey !== tagsKey) {
    // Start on a randomized early page when no custom tags so fresh installs don't replay #1-#4
    return tagsKey ? 1 : Math.floor(Math.random() * 5) + 1;
  }

  const maxCap = Math.min(cache.lastPage || MAX_PAGE_POOL, MAX_PAGE_POOL);
  const seenPages = new Set(Array.isArray(cache.visitedPages) ? cache.visitedPages : []);
  if (seenPages.size >= maxCap) {
    seenPages.clear();
  }

  const candidates = [];
  for (let p = 1; p <= maxCap; p += 1) {
    if (!seenPages.has(p)) candidates.push(p);
  }
  if (candidates.length === 0) return 1;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function popNextWallhavenMetadata(forceRefreshList = false) {
  const tagsKey = (state.settings.wallpaperTags || '').trim().toLowerCase();
  let cache = await localGet(CACHE_KEY, null);

  const needsNewFetch =
    forceRefreshList ||
    !cache ||
    cache.tagsKey !== tagsKey ||
    !Array.isArray(cache.items) ||
    cache.items.length === 0 ||
    cache.index >= cache.items.length;

  if (needsNewFetch) {
    const nextPage = chooseNextPage(forceRefreshList ? null : cache, tagsKey);
    const { items, lastPage, usedFallback, chosenTag } = await fetchWallhavenBatch(
      state.settings.wallpaperTags,
      nextPage
    );

    if (items.length === 0) {
      throw new Error('No wallpapers returned from Wallhaven');
    }

    if (usedFallback) {
      showToast(`No matches for "${chosenTag}" — showing anime toplist`);
    }

    // Prefer fast-loading <= 7.5MB wallpapers when available to avoid 10-16MB PNG stalls
    const reasonableItems = items.filter(
      (it) => !it.file_size || it.file_size <= MAX_PREFERRED_BYTES
    );
    const pool = reasonableItems.length >= 6 ? reasonableItems : items;

    const recentSet = new Set(await getRecentIds());
    const freshPool = pool.filter((it) => !recentSet.has(it.id));
    const finalPool = shuffleArray(freshPool.length >= 4 ? freshPool : pool);

    const compactItems = finalPool.map((item) => ({
      id: item.id,
      path: item.path,
      url: item.url,
      resolution: item.resolution || `${item.dimension_x || 1920}x${item.dimension_y || 1080}`
    }));

    const visitedPages =
      cache && cache.tagsKey === tagsKey && !forceRefreshList
        ? [...(Array.isArray(cache.visitedPages) ? cache.visitedPages : []), nextPage]
        : [nextPage];

    cache = {
      tagsKey,
      page: nextPage,
      lastPage,
      visitedPages: visitedPages.slice(-MAX_PAGE_POOL),
      index: 0,
      items: compactItems,
      fetchedAt: Date.now()
    };
  }

  const chosen = cache.items[cache.index];
  cache.index += 1;
  await localSet(CACHE_KEY, cache);
  return chosen;
}

async function downloadAndAnalyzeWallpaper(meta, slotId, tagsKey = '') {
  const imgResp = await fetchWithTimeout(meta.path);
  if (!imgResp.ok) {
    throw new Error(`Wallpaper image HTTP ${imgResp.status}`);
  }

  const blob = await imgResp.blob();
  if (!blob || blob.size === 0) {
    throw new Error('Empty wallpaper image blob');
  }

  const analyzed = await analyzeImageBlob(blob);

  const record = {
    id: slotId,
    wallhavenId: meta.id || '',
    blob,
    mime: blob.type || 'image/jpeg',
    sourceUrl: meta.url || 'https://wallhaven.cc',
    resolution: meta.resolution || `${analyzed.width}x${analyzed.height}`,
    isCustom: false,
    tagsKey,
    accentHex: analyzed.accentHex,
    accentRgb: analyzed.accentRgb,
    avgLuma: analyzed.avgLuma,
    previewDataUrl: analyzed.previewDataUrl,
    width: analyzed.width,
    height: analyzed.height,
    savedAt: Date.now()
  };

  await putMedia(record);
  return record;
}

async function getPrefetchedKeys() {
  const keys = await getAllMediaKeys();
  return keys
    .filter((id) => typeof id === 'string' && id.startsWith('pf_'))
    .sort();
}

async function popMatchingPrefetch(tagsKey) {
  const keys = await getPrefetchedKeys();
  for (const key of keys) {
    const rec = await getMedia(key);
    if (!rec || !rec.blob) {
      await deleteMedia(key);
      continue;
    }
    if (rec.tagsKey !== tagsKey) {
      await deleteMedia(key);
      continue;
    }
    return { record: rec, remainingCount: keys.length - 1 };
  }
  return { record: null, remainingCount: 0 };
}

async function clearAllPrefetches() {
  const keys = await getAllMediaKeys();
  await Promise.all(
    keys
      .filter((id) => typeof id === 'string' && (id === 'next' || id.startsWith('pf_')))
      .map((id) => deleteMedia(id))
  );
}

async function fillPrefetchBuffer(forceRefreshList = false) {
  if (state.prefetchPromise) {
    return state.prefetchPromise;
  }

  let resolveFirst = null;
  state.prefetchFirstPromise = new Promise((r) => {
    resolveFirst = r;
  });

  const startEpoch = state.activeEpoch;
  state.prefetchPromise = (async () => {
    try {
      const currentTagsKey = (state.settings.wallpaperTags || '').trim().toLowerCase();
      let keys = await getPrefetchedKeys();
      let headRecord = keys.length > 0 ? await getMedia(keys[0]) : null;
      if (headRecord && headRecord.tagsKey !== currentTagsKey) {
        await clearAllPrefetches();
        keys = [];
        headRecord = null;
      }

      if (headRecord) {
        resolveFirst(headRecord);
      }

      while (keys.length < PREFETCH_TARGET) {
        if (startEpoch !== state.activeEpoch || state.settings.wallpaperMode === 'custom') {
          break;
        }
        const meta = await popNextWallhavenMetadata(forceRefreshList && keys.length === 0);
        if (startEpoch !== state.activeEpoch) break;

        const slotId = `pf_${Date.now().toString(36).padStart(9, '0')}_${Math.random().toString(36).slice(2, 6)}`;
        const downloaded = await downloadAndAnalyzeWallpaper(meta, slotId, currentTagsKey);
        if (!headRecord && downloaded) {
          headRecord = downloaded;
          resolveFirst(headRecord);
        }
        keys = await getPrefetchedKeys();
      }
      resolveFirst(headRecord || null);
      saveNextBootHint(headRecord || null);
      return headRecord || null;
    } catch {
      resolveFirst(null);
      return null;
    } finally {
      state.prefetchPromise = null;
      state.prefetchFirstPromise = null;
    }
  })();

  return state.prefetchPromise;
}

function updatePinUI() {
  if (!dom.pinBtn) return;
  const pinned = Boolean(state.settings?.wallpaperPinned);
  dom.pinBtn.setAttribute('aria-pressed', String(pinned));
  dom.pinBtn.title = pinned ? 'Wallpaper pinned (click to unpin)' : 'Pin current wallpaper';
}

export async function nextWallpaper({ silent = false, force = false } = {}) {
  if (state.isBusy && !force) return;
  const epoch = ++state.activeEpoch;
  state.isBusy = true;

  try {
    if (state.settings.wallpaperMode === 'custom') {
      await state.onSettingsPatch({ wallpaperMode: 'wallhaven', wallpaperPinned: false });
      updatePinUI();
    } else if (state.settings.wallpaperPinned) {
      await state.onSettingsPatch({ wallpaperPinned: false });
      updatePinUI();
    }

    const tagsKey = (state.settings.wallpaperTags || '').trim().toLowerCase();
    let { record: nextRec } = await popMatchingPrefetch(tagsKey);

    // If buffer is empty and a prefetch is already underway, wait only for the first downloaded item
    if (!nextRec && (state.prefetchFirstPromise || state.prefetchPromise)) {
      await (state.prefetchFirstPromise || state.prefetchPromise);
      if (epoch !== state.activeEpoch) return;
      ({ record: nextRec } = await popMatchingPrefetch(tagsKey));
    }

    if (nextRec) {
      const promoted = { ...nextRec, id: 'active', savedAt: Date.now() };
      if (epoch !== state.activeEpoch) return;
      if (promoted.accentHex) {
        applyVisualVariables(
          state.settings,
          promoted.accentHex,
          promoted.previewDataUrl || '',
          promoted.avgLuma ?? null
        );
      }
      await Promise.all([
        renderRecordToStage(promoted),
        putMedia(promoted),
        deleteMedia(nextRec.id),
        recordShownId(nextRec.wallhavenId)
      ]);
      const upcoming = await popMatchingPrefetch(tagsKey);
      saveNextBootHint(upcoming.record || null);
      fillPrefetchBuffer(false);
      return;
    }

    const meta = await popNextWallhavenMetadata(false);
    if (epoch !== state.activeEpoch) return;

    const active = await downloadAndAnalyzeWallpaper(meta, 'active', tagsKey);
    await recordShownId(meta.id);
    if (epoch !== state.activeEpoch) return;

    renderRecordToStage(active);
    fillPrefetchBuffer(false);
  } catch {
    if (!silent && epoch === state.activeEpoch) {
      showToast('Offline or rate-limited — keeping cached wallpaper');
    }
  } finally {
    if (epoch === state.activeEpoch) {
      state.isBusy = false;
    }
  }
}

export async function applyWallpaperTags(newTags) {
  const cleaned = String(newTags || '').trim();
  state.activeEpoch += 1;
  state.prefetchPromise = null;
  state.prefetchFirstPromise = null;
  await state.onSettingsPatch({
    wallpaperTags: cleaned,
    wallpaperMode: 'wallhaven',
    wallpaperPinned: false
  });
  updatePinUI();
  await clearAllPrefetches();
  await localSet(CACHE_KEY, null);
  await nextWallpaper({ force: true });
  showToast(cleaned ? `Tag filter applied: ${cleaned}` : 'Showing general anime toplist');
}

export async function uploadCustomWallpaper(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please select a valid image file');
    return;
  }

  try {
    const analyzed = await analyzeImageBlob(file);
    const record = {
      id: 'custom',
      blob: file,
      mime: file.type,
      sourceUrl: '',
      resolution: `${analyzed.width}x${analyzed.height}`,
      isCustom: true,
      accentHex: analyzed.accentHex,
      accentRgb: analyzed.accentRgb,
      avgLuma: analyzed.avgLuma,
      previewDataUrl: analyzed.previewDataUrl,
      width: analyzed.width,
      height: analyzed.height,
      savedAt: Date.now()
    };

    await putMedia(record);
    await putMedia({ ...record, id: 'active' });
    await state.onSettingsPatch({ wallpaperMode: 'custom' });
    renderRecordToStage(record);
    showToast('Custom wallpaper applied');
  } catch {
    showToast('Could not read selected image');
  }
}

export async function resetCustomWallpaper() {
  await deleteMedia('custom');
  await state.onSettingsPatch({ wallpaperMode: 'wallhaven' });
  await nextWallpaper({ force: true });
  showToast('Switched back to Wallhaven stream');
}

export function setWallpaperPinned(pinned) {
  updatePinUI();
  showToast(pinned ? 'Wallpaper pinned' : 'Wallpaper unpinned');
}

export async function initWallpaper(settings, onSettingsPatch) {
  state.settings = settings;
  state.onSettingsPatch = onSettingsPatch;

  dom.layerA = document.getElementById('wallpaper-layer-a');
  dom.layerB = document.getElementById('wallpaper-layer-b');
  dom.bootLayer = document.getElementById('wallpaper-boot-layer');
  dom.metaLink = document.getElementById('wallpaper-meta-link');
  dom.metaText = document.getElementById('wallpaper-meta-text');
  dom.pinBtn = document.getElementById('wallpaper-pin-btn');
  dom.nextBtn = document.getElementById('wallpaper-next-btn');

  updatePinUI();

  if (dom.nextBtn) {
    dom.nextBtn.addEventListener('click', () => {
      nextWallpaper();
    });
  }

  if (dom.pinBtn) {
    dom.pinBtn.addEventListener('click', async () => {
      const nextPinned = !state.settings.wallpaperPinned;
      await state.onSettingsPatch({ wallpaperPinned: nextPinned });
      setWallpaperPinned(nextPinned);
    });
  }

  if (dom.metaLink) {
    dom.metaLink.addEventListener('click', (event) => {
      if (dom.metaLink.dataset.custom === '1') {
        event.preventDefault();
      }
    });
  }

  // Paint active or promoted prefetched wallpaper immediately; image decode settles cleanly over matching bootPreview
  const tagsKey = (settings.wallpaperTags || '').trim().toLowerCase();
  if (settings.wallpaperMode === 'custom') {
    const customRec = (await getMedia('custom')) || (await getMedia('active'));
    if (customRec && customRec.blob) {
      if (customRec.accentHex) {
        applyVisualVariables(
          state.settings,
          customRec.accentHex,
          customRec.previewDataUrl || '',
          customRec.avgLuma ?? null
        );
      }
      void renderRecordToStage(customRec);
    }
    return;
  }

  const activeRecord = await getMedia('active');
  if (activeRecord && activeRecord.blob) {
    if (isRotationDue(activeRecord, settings)) {
      const { record: nextRec } = await popMatchingPrefetch(tagsKey);
      if (nextRec) {
        const promoted = { ...nextRec, id: 'active', savedAt: Date.now() };
        if (promoted.accentHex) {
          applyVisualVariables(
            state.settings,
            promoted.accentHex,
            promoted.previewDataUrl || '',
            promoted.avgLuma ?? null
          );
        }
        void renderRecordToStage(promoted);
        void Promise.all([
          putMedia(promoted),
          deleteMedia(nextRec.id),
          recordShownId(nextRec.wallhavenId)
        ]).then(() => fillPrefetchBuffer(false));
        return;
      }
      if (activeRecord.accentHex) {
        applyVisualVariables(
          state.settings,
          activeRecord.accentHex,
          activeRecord.previewDataUrl || '',
          activeRecord.avgLuma ?? null
        );
      }
      void renderRecordToStage(activeRecord);
      nextWallpaper({ silent: true });
      return;
    }

    if (activeRecord.accentHex) {
      applyVisualVariables(
        state.settings,
        activeRecord.accentHex,
        activeRecord.previewDataUrl || '',
        activeRecord.avgLuma ?? null
      );
    }
    void renderRecordToStage(activeRecord);
    fillPrefetchBuffer(false);
    return;
  }

  nextWallpaper({ silent: true });
}

export function syncWallpaperSettings(settings) {
  state.settings = settings;
  updatePinUI();
}
