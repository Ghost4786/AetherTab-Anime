import { getMedia, getAllMediaKeys, putMedia, deleteMedia } from './db.js';
import { analyzeImageBlob, analyzeVideoBlob, analyzeVideoElement } from './color.js';
import {
  applyVisualVariables,
  saveNextBootHint,
  localGet,
  localSet,
  showToast
} from './storage.js';
import {
  getActiveCatalogVersion,
  initLiveCatalog,
  syncRemoteCatalog,
  selectNextLiveEntry,
  buildLiveMediaUrls,
  getCatalogSourceUrl,
  getLiveEntryKey
} from './live-catalog.js';

const WALLHAVEN_BASE =
  'https://wallhaven.cc/api/v1/search?categories=010&purity=100&ratios=16x9,16x10&atleast=1920x1080&sorting=toplist';
const CACHE_KEY = 'wallhaven_queue_v3';
const RECENT_IDS_KEY = 'wallhaven_recent_v2';
const MAX_PAGE_POOL = 48;
const PREFETCH_TARGET = 3;
const MAX_PREFERRED_BYTES = 7.5 * 1024 * 1024;
const RECENT_HISTORY_LIMIT = 200;
const FETCH_TIMEOUT_MS = 12000;

const LIVE_RECENT_KEY = 'aether_live_recent_v2';
const LIVE_LAST_CONTENT_KEY = 'aether_live_last_content_v1';
const MAX_LIVE_VIDEO_BYTES = 19.8 * 1024 * 1024;
const MAX_CUSTOM_VIDEO_BYTES = 60 * 1024 * 1024;
const LIVE_IDLE_TIMEOUT_MS = 6500;
const LIVE_FETCH_TIMEOUT_MS = 22000;
const LIVE_PREFETCH_TARGET = 1;

const pauseReasons = new Set();

let state = {
  settings: null,
  onSettingsPatch: null,
  activeSlot: 'a',
  activeVideoSlot: 'a',
  slotGen: { a: 0, b: 0 },
  activeObjectUrl: null,
  videoUrls: { a: null, b: null },
  activeIsVideo: false,
  activeEpoch: 0,
  isBusy: false,
  liveAbort: null,
  prefetchAbort: null,
  prefetchPromise: null,
  prefetchFirstPromise: null,
  livePrefetchPromise: null,
  livePrefetchFirstPromise: null,
  livePrefetchKey: '',
  livePrefetchTimer: null,
  bootRetireTimer: null
};

const dom = {
  layerA: null,
  layerB: null,
  videoA: null,
  videoB: null,
  bootLayer: null,
  metaLink: null,
  metaText: null,
  pinBtn: null,
  nextBtn: null,
  liveBtn: null,
  liveStatusHint: null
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

async function fetchWithTimeout(
  url,
  options = {},
  timeoutMs = FETCH_TIMEOUT_MS,
  externalSignal = null
) {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function abortLiveFetches({ includeMain = true, includePrefetch = true } = {}) {
  if (includeMain && state.liveAbort) {
    state.liveAbort.abort();
    state.liveAbort = null;
  }
  if (includePrefetch && state.prefetchAbort) {
    state.prefetchAbort.abort();
    state.prefetchAbort = null;
  }
}

function isLiveVideoMode(settings = state.settings) {
  return Boolean(settings?.liveEnabled) && (settings?.liveSource || 'video') === 'video';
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
    const prefix = record.isVideo ? 'Custom Live' : 'Custom';
    dom.metaText.textContent = record.resolution
      ? `${prefix} · ${record.resolution}`
      : `${prefix} Wallpaper`;
  } else if (record.isVideo) {
    dom.metaLink.href = record.sourceUrl || 'https://github.com/adiambassador/wallpapers';
    dom.metaLink.dataset.custom = '0';
    dom.metaLink.setAttribute('target', '_blank');
    const name = record.title || 'Live Anime';
    dom.metaText.textContent = record.resolution
      ? `${name} · ${record.resolution}`
      : `${name} · Live`;
  } else {
    dom.metaLink.href = record.sourceUrl || 'https://wallhaven.cc';
    dom.metaLink.dataset.custom = '0';
    dom.metaLink.setAttribute('target', '_blank');
    dom.metaText.textContent = record.resolution
      ? `Wallhaven · ${record.resolution}`
      : 'Wallhaven';
  }
}

function updateLiveUI() {
  const enabled = Boolean(state.settings?.liveEnabled);
  const source = state.settings?.liveSource || 'video';
  if (dom.liveBtn) {
    dom.liveBtn.setAttribute('aria-pressed', String(enabled));
    dom.liveBtn.title = enabled
      ? 'Live Wallpaper On (click to turn Off)'
      : 'Turn On Live / Motion Wallpaper';
  }

  if (dom.liveStatusHint) {
    if (!enabled) {
      dom.liveStatusHint.textContent = 'Static artwork';
    } else if (pauseReasons.size > 0) {
      dom.liveStatusHint.textContent = 'Paused · Saves GPU';
    } else if (source === 'motion') {
      const effect = state.settings?.motionEffect || 'sakura';
      dom.liveStatusHint.textContent = `Motion · ${effect}`;
    } else {
      const vw = getActiveVideoEl()?.videoWidth || 0;
      const tierLabel = vw >= 3840 ? '4K' : vw >= 2500 ? '2K' : '1080p';
      dom.liveStatusHint.textContent = `Playing · ${tierLabel} loop`;
    }
  }
}

function getActiveVideoEl() {
  return state.activeVideoSlot === 'b' ? dom.videoB || dom.videoA : dom.videoA || dom.videoB;
}

function setBusyLoadingUI(busy) {
  dom.nextBtn?.classList.toggle('is-loading', Boolean(busy));
  dom.liveBtn?.classList.toggle('is-loading', Boolean(busy));
}

function releaseVideoSlot(slotName, immediate = false) {
  const gen = ++state.slotGen[slotName];
  const video = slotName === 'b' ? dom.videoB : dom.videoA;
  const oldUrl = state.videoUrls[slotName];

  if (video) {
    if (immediate) {
      video.pause();
      video.classList.remove('is-active', 'is-leaving');
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore media element reset errors
      }
      state.videoUrls[slotName] = null;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      return;
    }

    // Keep frozen frame visible cleanly underneath incoming active video during 320ms crossfade
    video.pause();
    video.classList.remove('is-active');
    video.classList.add('is-leaving');

    window.setTimeout(() => {
      if (gen !== state.slotGen[slotName]) return;
      video.classList.remove('is-leaving');
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore media element reset errors
      }
      if (state.videoUrls[slotName] === oldUrl) {
        state.videoUrls[slotName] = null;
      }
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    }, 380);
  } else if (oldUrl) {
    state.videoUrls[slotName] = null;
    URL.revokeObjectURL(oldUrl);
  }
}

function syncVideoPlayback() {
  updateLiveUI();
  const activeVideo = getActiveVideoEl();
  if (!activeVideo) return;

  const canPlay =
    isLiveVideoMode() &&
    state.activeIsVideo &&
    Boolean(activeVideo.getAttribute('src')) &&
    pauseReasons.size === 0;

  if (canPlay) {
    const playPromise = activeVideo.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => { });
    }
  } else {
    activeVideo.pause();
  }
}

function deactivateVideoStage() {
  state.activeIsVideo = false;
  document.body?.classList.remove('is-video-active');
  releaseVideoSlot('a', true);
  releaseVideoSlot('b', true);
  updateLiveUI();
}

function retireBootLayer() {
  if (!dom.bootLayer || dom.bootLayer.hidden) return;
  dom.bootLayer.style.opacity = '0';
  if (state.bootRetireTimer) window.clearTimeout(state.bootRetireTimer);
  state.bootRetireTimer = window.setTimeout(() => {
    if (dom.bootLayer) dom.bootLayer.hidden = true;
    state.bootRetireTimer = null;
  }, 650);
}

function renderRecordToStage(record, { allowDuringVideo = false } = {}) {
  if (!record || !record.blob || record.blob.size === 0 || (!dom.layerA && !dom.layerB)) {
    return Promise.resolve();
  }
  if (!allowDuringVideo && isLiveVideoMode()) {
    return Promise.resolve();
  }

  const callEpoch = state.activeEpoch;
  if (!allowDuringVideo) {
    deactivateVideoStage();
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
      if (!allowDuringVideo && (callEpoch !== state.activeEpoch || isLiveVideoMode())) {
        URL.revokeObjectURL(nextUrl);
        finish();
        return;
      }
      targetImg.classList.add('is-active');
      if (prevImg) {
        prevImg.classList.remove('is-active');
      }
      retireBootLayer();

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
        targetImg.decode().catch(() => { }).finally(finalizeSwap);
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

function renderVideoRecordToStage(record, { persistAnalysis = false } = {}) {
  const hasDual = Boolean(dom.videoA && dom.videoB);
  const nextSlot = !hasDual ? 'a' : state.activeIsVideo && state.activeVideoSlot === 'a' ? 'b' : 'a';
  const prevSlot = nextSlot === 'a' ? 'b' : 'a';
  const targetVideo = nextSlot === 'b' ? dom.videoB || dom.videoA : dom.videoA || dom.videoB;
  const prevImgUrl = state.activeObjectUrl;

  if (!record || !record.blob || record.blob.size === 0 || !targetVideo) {
    return Promise.resolve(false);
  }

  const loadGen = ++state.slotGen[nextSlot];
  const callEpoch = state.activeEpoch;
  const staleUrl = state.videoUrls[nextSlot];
  const nextUrl = URL.createObjectURL(record.blob);
  state.videoUrls[nextSlot] = nextUrl;
  if (staleUrl) {
    URL.revokeObjectURL(staleUrl);
  }

  return new Promise((resolve) => {
    let settled = false;

    const cleanupListeners = () => {
      targetVideo.removeEventListener('canplay', onReady);
      targetVideo.removeEventListener('loadeddata', onReady);
      targetVideo.removeEventListener('error', onError);
    };

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      window.clearTimeout(safetyTimer);
      resolve(ok);
    };

    const onReady = () => {
      if (loadGen !== state.slotGen[nextSlot] || callEpoch !== state.activeEpoch) {
        if (state.videoUrls[nextSlot] === nextUrl) {
          state.videoUrls[nextSlot] = null;
          targetVideo.removeAttribute('src');
          try {
            targetVideo.load();
          } catch {
            // Ignore reset error
          }
        }
        URL.revokeObjectURL(nextUrl);
        finish(false);
        return;
      }

      if (!record.accentHex) {
        const analyzed = analyzeVideoElement(targetVideo);
        record.accentHex = analyzed.accentHex;
        record.accentRgb = analyzed.accentRgb;
        record.avgLuma = analyzed.avgLuma;
        record.previewDataUrl = analyzed.previewDataUrl;
        record.width = analyzed.width;
        record.height = analyzed.height;
        record.resolution = `${analyzed.width}x${analyzed.height}`;
        if (persistAnalysis && record.id) {
          void putMedia(record);
        }
      }

      if (hasDual && prevSlot !== nextSlot) {
        releaseVideoSlot(prevSlot, false);
      }

      state.activeVideoSlot = nextSlot;
      state.activeIsVideo = true;
      state.activeObjectUrl = null;

      document.body?.classList.add('is-video-active');
      targetVideo.classList.remove('is-leaving');
      targetVideo.classList.add('is-active');
      if (dom.layerA) dom.layerA.classList.remove('is-active');
      if (dom.layerB) dom.layerB.classList.remove('is-active');
      retireBootLayer();

      if (record.accentHex) {
        applyVisualVariables(
          state.settings,
          record.accentHex,
          record.previewDataUrl || '',
          record.avgLuma ?? null
        );
      }
      updateMetaUI(record);
      syncVideoPlayback();

      if (prevImgUrl) {
        window.setTimeout(() => URL.revokeObjectURL(prevImgUrl), 450);
      }
      finish(true);
    };

    const onError = () => {
      if (loadGen === state.slotGen[nextSlot] && state.videoUrls[nextSlot] === nextUrl) {
        state.videoUrls[nextSlot] = null;
      }
      URL.revokeObjectURL(nextUrl);
      finish(false);
    };

    const safetyTimer = window.setTimeout(() => {
      if (targetVideo.readyState >= 2) {
        onReady();
      } else {
        onError();
      }
    }, 4500);

    targetVideo.addEventListener('canplay', onReady, { once: true });
    targetVideo.addEventListener('loadeddata', onReady, { once: true });
    targetVideo.addEventListener('error', onError, { once: true });

    targetVideo.classList.remove('is-active', 'is-leaving');
    targetVideo.muted = true;
    targetVideo.loop = true;
    targetVideo.playsInline = true;
    targetVideo.src = nextUrl;
    targetVideo.load();
  });
}

/* ---------------- Static Wallhaven Engine ---------------- */

async function getRecentIds() {
  const list = await localGet(RECENT_IDS_KEY, []);
  return Array.isArray(list) ? list : [];
}

async function recordShownId(wallhavenId) {
  if (!wallhavenId) return;
  const list = await getRecentIds();
  const next = [...list.filter((id) => id !== wallhavenId), wallhavenId].slice(
    -RECENT_HISTORY_LIMIT
  );
  await localSet(RECENT_IDS_KEY, next);
}

async function fetchWallhavenBatch(rawTags, page = 1) {
  const pool = parseTagPool(rawTags);
  const chosenTag = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : '';

  const resp = await fetchWithTimeout(buildSearchUrl(chosenTag, page));
  if (!resp.ok) {
    throw new Error(`Wallhaven HTTP ${resp.status}`);
  }
  const json = await resp.json();
  let items = Array.isArray(json?.data) ? json.data : [];
  let lastPage = Math.max(1, Math.min(40, Number(json?.meta?.last_page) || 1));

  if (items.length === 0 && chosenTag) {
    const fallbackResp = await fetchWithTimeout(buildSearchUrl('', 1));
    if (fallbackResp.ok) {
      const fallbackJson = await fallbackResp.json();
      items = Array.isArray(fallbackJson?.data) ? fallbackJson.data : [];
      lastPage = Math.max(1, Math.min(40, Number(fallbackJson?.meta?.last_page) || 1));
      if (items.length > 0) {
        return { items, lastPage, usedFallback: true, chosenTag };
      }
    }
  }

  return { items, lastPage, usedFallback: false, chosenTag };
}

function chooseNextPage(cache, tagsKey) {
  const maxPage = Math.max(1, Math.min(80, Number(cache?.lastPage) || 12));
  if (!cache || cache.tagsKey !== tagsKey) {
    return 1 + Math.floor(Math.random() * Math.min(8, maxPage));
  }

  const visited = new Set(Array.isArray(cache.visitedPages) ? cache.visitedPages : []);
  const candidates = [];
  for (let p = 1; p <= maxPage; p += 1) {
    if (!visited.has(p)) {
      candidates.push(p);
    }
  }

  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  return 1 + Math.floor(Math.random() * maxPage);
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

    const reasonableItems = items.filter(
      (it) => !it.file_size || it.file_size <= MAX_PREFERRED_BYTES
    );
    const pool = reasonableItems.length >= 6 ? reasonableItems : items;

    const recentIds = await getRecentIds();
    const recentIndex = new Map();
    recentIds.forEach((id, idx) => recentIndex.set(id, idx));
    const freshPool = pool.filter((it) => !recentIndex.has(it.id));
    const finalPool =
      freshPool.length >= 4
        ? shuffleArray(freshPool)
        : [...pool].sort((a, b) => (recentIndex.get(a.id) ?? -1) - (recentIndex.get(b.id) ?? -1));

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
    isVideo: false,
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
    .filter((id) => typeof id === 'string' && id.startsWith('pf_') && !id.startsWith('pf_live_'))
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

async function clearAllPrefetches(kind = 'all') {
  const keys = await getAllMediaKeys();
  await Promise.all(
    keys
      .filter((id) => {
        if (typeof id !== 'string') return false;
        if (kind === 'live') return id.startsWith('pf_live_');
        if (kind === 'static') return id === 'next' || (id.startsWith('pf_') && !id.startsWith('pf_live_'));
        return id === 'next' || id.startsWith('pf_');
      })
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
        await clearAllPrefetches('static');
        keys = [];
        headRecord = null;
      }

      if (headRecord) {
        resolveFirst(headRecord);
      }

      while (keys.length < PREFETCH_TARGET) {
        if (
          startEpoch !== state.activeEpoch ||
          state.settings.wallpaperMode === 'custom' ||
          isLiveVideoMode()
        ) {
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
      if (!isLiveVideoMode()) {
        saveNextBootHint(headRecord || null);
      }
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

/* ---------------- Live Anime Video Stream Engine ---------------- */

function getLiveFilterKey(settings = state.settings) {
  const content = (settings?.liveContent || 'mixed').trim();
  const cat = (settings?.liveCategory || 'all').trim();
  return `${content}:${cat}`;
}

async function getRecentLiveKeys() {
  const list = await localGet(LIVE_RECENT_KEY, []);
  return Array.isArray(list) ? list : [];
}

async function recordShownLiveEntry(entry) {
  if (!entry) return;
  const key = entry.liveKey || getLiveEntryKey(entry);
  if (!key) return;
  const list = await getRecentLiveKeys();
  const next = [...list.filter((p) => p !== key), key].slice(-200);
  await Promise.all([
    localSet(LIVE_RECENT_KEY, next),
    entry.content || entry.liveContent
      ? localSet(LIVE_LAST_CONTENT_KEY, entry.content || entry.liveContent)
      : Promise.resolve()
  ]);
}

async function pickNextLiveMetadata(settings = state.settings, excludeKey = '') {
  const [recentKeys, lastContent] = await Promise.all([
    getRecentLiveKeys(),
    localGet(LIVE_LAST_CONTENT_KEY, '')
  ]);
  return selectNextLiveEntry({
    content: settings?.liveContent || 'mixed',
    category: settings?.liveCategory || 'all',
    recentKeys,
    lastContent,
    excludeKey
  });
}

async function fetchArrayBufferTimed(
  url,
  { idleMs = LIVE_IDLE_TIMEOUT_MS, totalMs = LIVE_FETCH_TIMEOUT_MS, maxBytes = 0, signal = null } = {}
) {
  const controller = new AbortController();
  let timedOut = false;
  let totalTimer = null;
  let idleTimer = null;

  const armIdle = () => {
    if (idleTimer) window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, idleMs);
  };

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  totalTimer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, totalMs);
  armIdle();

  try {
    const resp = await fetch(url, { signal: controller.signal });
    armIdle();
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const contentLen = Number(resp.headers.get('content-length') || 0);
    if (maxBytes && contentLen > maxBytes) {
      throw new Error('Live video exceeded size guard');
    }

    if (!resp.body || typeof resp.body.getReader !== 'function') {
      const buf = await resp.arrayBuffer();
      if (!buf || buf.byteLength === 0 || (maxBytes && buf.byteLength > maxBytes)) {
        throw new Error('Live video empty or exceeded size guard');
      }
      return buf;
    }

    const reader = resp.body.getReader();
    const chunks = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armIdle();
      if (value && value.byteLength > 0) {
        totalBytes += value.byteLength;
        if (maxBytes && totalBytes > maxBytes) {
          throw new Error('Live video exceeded size guard');
        }
        chunks.push(value);
      }
    }

    if (totalBytes === 0) {
      throw new Error('Empty live video stream');
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged.buffer;
  } catch (err) {
    if (timedOut && (!signal || !signal.aborted)) {
      throw new Error(`Live video transfer timeout (${url})`);
    }
    throw err;
  } finally {
    if (totalTimer) window.clearTimeout(totalTimer);
    if (idleTimer) window.clearTimeout(idleTimer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function fetchBufferWithFallback(urls, signal = null) {
  let lastErr = null;
  for (const url of urls) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      return await fetchArrayBufferTimed(url, {
        idleMs: LIVE_IDLE_TIMEOUT_MS,
        totalMs: LIVE_FETCH_TIMEOUT_MS,
        maxBytes: MAX_LIVE_VIDEO_BYTES + 262144,
        signal
      });
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      lastErr = err;
    }
  }
  throw lastErr || new Error('All live video CDNs failed');
}

async function downloadAndAnalyzeLiveVideo(
  entry,
  slotId,
  filterKey,
  { analyze = false, persistImmediately = true, signal = null } = {}
) {
  const buf = await fetchBufferWithFallback(buildLiveMediaUrls(entry), signal);
  const mime = entry.path.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
  const blob = new Blob([buf], { type: mime });
  const analyzed = analyze ? await analyzeVideoBlob(blob) : null;
  const [fallbackW, fallbackH] = String(entry.res || '1920x1080')
    .split('x')
    .map((n) => Number(n) || 0);

  const record = {
    id: slotId,
    catalogVer: getActiveCatalogVersion(),
    liveKey: getLiveEntryKey(entry),
    livePath: entry.path,
    liveContent: entry.content,
    liveCategory: entry.category,
    liveFilterKey: filterKey,
    title: entry.title || 'Live Anime',
    blob,
    mime,
    sourceUrl: getCatalogSourceUrl(entry),
    resolution: analyzed
      ? `${analyzed.width}x${analyzed.height}`
      : entry.res || '1920x1080',
    isCustom: false,
    isVideo: true,
    accentHex: analyzed?.accentHex || '',
    accentRgb: analyzed?.accentRgb || '',
    avgLuma: analyzed?.avgLuma ?? null,
    previewDataUrl: analyzed?.previewDataUrl || '',
    width: analyzed?.width || fallbackW || 1920,
    height: analyzed?.height || fallbackH || 1080,
    savedAt: Date.now()
  };

  if (persistImmediately) {
    await putMedia(record);
  }
  return record;
}

async function getLivePrefetchKeys() {
  const keys = await getAllMediaKeys();
  return keys.filter((id) => typeof id === 'string' && id.startsWith('pf_live_')).sort();
}

async function popMatchingLivePrefetch(filterKey) {
  const keys = await getLivePrefetchKeys();
  for (const key of keys) {
    const rec = await getMedia(key);
    if (!rec || !rec.blob) {
      await deleteMedia(key);
      continue;
    }
    if (rec.liveFilterKey !== filterKey || rec.catalogVer !== getActiveCatalogVersion()) {
      await deleteMedia(key);
      continue;
    }
    return rec;
  }
  return null;
}

function scheduleLivePrefetch(delayMs = 2200) {
  if (state.livePrefetchTimer) {
    window.clearTimeout(state.livePrefetchTimer);
  }
  const scheduledEpoch = state.activeEpoch;
  state.livePrefetchTimer = window.setTimeout(() => {
    state.livePrefetchTimer = null;
    if (scheduledEpoch !== state.activeEpoch) return;
    void fillLivePrefetchBuffer();
  }, delayMs);
}

async function fillLivePrefetchBuffer() {
  if (state.livePrefetchPromise || !isLiveVideoMode() || state.settings?.wallpaperMode === 'custom') {
    return state.livePrefetchPromise;
  }

  let resolveFirst = null;
  state.livePrefetchFirstPromise = new Promise((r) => {
    resolveFirst = r;
  });

  const startEpoch = state.activeEpoch;
  const controller = new AbortController();
  state.prefetchAbort = controller;

  state.livePrefetchPromise = (async () => {
    try {
      const filterKey = getLiveFilterKey();
      let keys = await getLivePrefetchKeys();
      let head = keys.length > 0 ? await getMedia(keys[0]) : null;
      if (head && head.liveFilterKey !== filterKey) {
        await clearAllPrefetches('live');
        keys = [];
        head = null;
      }

      if (!head && keys.length < LIVE_PREFETCH_TARGET) {
        const activeLive = await getMedia('active_live');
        let skipKey = activeLive?.liveKey || '';
        for (let attempt = 0; attempt < 2 && !head; attempt += 1) {
          if (startEpoch !== state.activeEpoch || !isLiveVideoMode() || controller.signal.aborted) {
            resolveFirst(null);
            return null;
          }
          const entry = await pickNextLiveMetadata(state.settings, skipKey);
          const entryKey = getLiveEntryKey(entry);
          state.livePrefetchKey = entryKey;
          if (startEpoch !== state.activeEpoch || !isLiveVideoMode() || controller.signal.aborted) {
            resolveFirst(null);
            return null;
          }
          const slotId = `pf_live_${Date.now().toString(36).padStart(9, '0')}`;
          try {
            const candidate = await downloadAndAnalyzeLiveVideo(entry, slotId, filterKey, {
              analyze: false,
              persistImmediately: false,
              signal: controller.signal
            });
            if (startEpoch !== state.activeEpoch || !isLiveVideoMode() || controller.signal.aborted) {
              resolveFirst(null);
              return null;
            }
            await putMedia(candidate);
            head = candidate;
          } catch (err) {
            if (err?.name === 'AbortError' || controller.signal.aborted || startEpoch !== state.activeEpoch) {
              throw err;
            }
            skipKey = entryKey || skipKey;
          }
        }
      }

      resolveFirst(head || null);
      if (head && !head.accentHex && isLiveVideoMode() && startEpoch === state.activeEpoch) {
        window.setTimeout(async () => {
          if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
          try {
            const analyzed = await analyzeVideoBlob(head.blob);
            if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
            const stillThere = await getMedia(head.id);
            if (!stillThere) return;
            head.accentHex = analyzed.accentHex;
            head.accentRgb = analyzed.accentRgb;
            head.avgLuma = analyzed.avgLuma;
            head.previewDataUrl = analyzed.previewDataUrl;
            head.width = analyzed.width;
            head.height = analyzed.height;
            head.resolution = `${analyzed.width}x${analyzed.height}`;
            await putMedia(head);
            saveNextBootHint(head);
          } catch {
            // Ignore idle poster analysis failures
          }
        }, 120);
      } else if (isLiveVideoMode() && startEpoch === state.activeEpoch) {
        saveNextBootHint(head || null);
      }
      return head || null;
    } catch {
      resolveFirst(null);
      return null;
    } finally {
      if (state.prefetchAbort === controller) {
        state.prefetchAbort = null;
        state.livePrefetchPromise = null;
        state.livePrefetchFirstPromise = null;
        state.livePrefetchKey = '';
      }
    }
  })();

  return state.livePrefetchPromise;
}

async function fetchPlayableLiveCandidate(filterKey, excludeKey, epoch, signal) {
  let skipKey = excludeKey;
  let lastError = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (epoch !== state.activeEpoch || signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const entry = await pickNextLiveMetadata(state.settings, skipKey);
    if (epoch !== state.activeEpoch || signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const candidate = await downloadAndAnalyzeLiveVideo(entry, 'active_live', filterKey, {
        analyze: false,
        persistImmediately: false,
        signal
      });
      if (epoch !== state.activeEpoch || signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const ok = await renderVideoRecordToStage(candidate, { persistAnalysis: false });
      if (ok) {
        return { activeLive: candidate, entry };
      }
      lastError = new Error('Live video failed to decode');
    } catch (err) {
      if (err?.name === 'AbortError' || epoch !== state.activeEpoch) {
        throw err;
      }
      lastError = err;
    }
    skipKey = getLiveEntryKey(entry) || skipKey;
  }

  throw lastError || new Error('Could not load live loop');
}

async function nextLiveWallpaper({ silent = false, force = false } = {}) {
  if (state.isBusy && !force) return;
  const wasBusy = state.isBusy;
  const prevPrefetchKey = state.livePrefetchKey || '';
  abortLiveFetches({ includeMain: true, includePrefetch: wasBusy });
  if (wasBusy) {
    state.livePrefetchPromise = null;
    state.livePrefetchFirstPromise = null;
    state.livePrefetchKey = '';
  }
  const epoch = ++state.activeEpoch;
  state.isBusy = true;
  const controller = new AbortController();
  state.liveAbort = controller;

  try {
    if (state.settings.wallpaperMode === 'custom' || state.settings.wallpaperPinned) {
      await state.onSettingsPatch({ wallpaperMode: 'wallhaven', wallpaperPinned: false });
      updatePinUI();
    }
    if (epoch !== state.activeEpoch) return;

    const filterKey = getLiveFilterKey();
    let nextRec = await popMatchingLivePrefetch(filterKey);

    if (!nextRec && !wasBusy && (state.livePrefetchFirstPromise || state.livePrefetchPromise)) {
      setBusyLoadingUI(true);
      await (state.livePrefetchFirstPromise || state.livePrefetchPromise);
      if (epoch !== state.activeEpoch) return;
      nextRec = await popMatchingLivePrefetch(filterKey);
    }

    if (nextRec) {
      const promoted = { ...nextRec, id: 'active_live', savedAt: Date.now() };
      const ok = await renderVideoRecordToStage(promoted, { persistAnalysis: false });
      if (epoch !== state.activeEpoch) return;
      if (ok) {
        await Promise.all([
          putMedia(promoted),
          deleteMedia(nextRec.id),
          recordShownLiveEntry(nextRec)
        ]);
        if (epoch !== state.activeEpoch) return;
        saveNextBootHint(null);
        scheduleLivePrefetch(180);
        return;
      }
      await deleteMedia(nextRec.id);
    }

    // Cancel background prefetch so foreground download gets clean bandwidth without aborting itself
    const skippedPrefetchKey = state.livePrefetchKey || prevPrefetchKey;
    abortLiveFetches({ includeMain: false, includePrefetch: true });
    state.livePrefetchPromise = null;
    state.livePrefetchFirstPromise = null;
    state.livePrefetchKey = '';

    setBusyLoadingUI(true);
    const prevActive = await getMedia('active_live');
    if (epoch !== state.activeEpoch) return;

    const { activeLive, entry } = await fetchPlayableLiveCandidate(
      filterKey,
      skippedPrefetchKey || prevActive?.liveKey || '',
      epoch,
      controller.signal
    );
    if (epoch !== state.activeEpoch) return;

    await Promise.all([putMedia(activeLive), recordShownLiveEntry(entry)]);
    if (epoch !== state.activeEpoch) return;
    saveNextBootHint(null);
    scheduleLivePrefetch(180);
  } catch (err) {
    if (!silent && epoch === state.activeEpoch && err?.name !== 'AbortError') {
      showToast('Could not load live loop — keeping cached background');
    }
  } finally {
    if (state.liveAbort === controller) {
      state.liveAbort = null;
    }
    if (epoch === state.activeEpoch) {
      setBusyLoadingUI(false);
      state.isBusy = false;
    }
  }
}

/* ---------------- Pin UI & Public Actions ---------------- */

function updatePinUI() {
  if (!dom.pinBtn) return;
  const pinned = Boolean(state.settings?.wallpaperPinned);
  dom.pinBtn.setAttribute('aria-pressed', String(pinned));
  dom.pinBtn.title = pinned ? 'Wallpaper pinned (click to unpin)' : 'Pin current wallpaper';
}

export async function nextWallpaper({ silent = false, force = false } = {}) {
  if (isLiveVideoMode()) {
    return nextLiveWallpaper({ silent, force });
  }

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
    if (epoch !== state.activeEpoch || isLiveVideoMode()) return;

    const active = await downloadAndAnalyzeWallpaper(meta, 'active', tagsKey);
    if (epoch !== state.activeEpoch || isLiveVideoMode()) return;
    await recordShownId(meta.id);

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
  const wasVideo = isLiveVideoMode();
  state.activeEpoch += 1;
  state.prefetchPromise = null;
  state.prefetchFirstPromise = null;
  await state.onSettingsPatch({
    wallpaperTags: cleaned,
    wallpaperMode: 'wallhaven',
    wallpaperPinned: false,
    ...(wasVideo ? { liveEnabled: false } : {})
  });
  if (wasVideo) deactivateVideoStage();
  await initLiveCatalog();
  updatePinUI();
  updateLiveUI();

  chrome?.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes?.aether_ota_catalog_v1) return;
    initLiveCatalog()
      .then(() => {
        updateLiveUI();
        return clearAllPrefetches('live');
      })
      .catch(() => {});
  });

  window.setTimeout(async () => {
    const res = await syncRemoteCatalog({ force: false });
    if (res.updated) {
      await clearAllPrefetches('live');
    }
  }, 2200);
  await clearAllPrefetches('static');
  await localSet(CACHE_KEY, null);
  await nextWallpaper({ force: true });
  showToast(cleaned ? `Tag filter applied: ${cleaned}` : 'Showing general anime toplist');
}

async function resetLiveStreamWithPatch(patch) {
  abortLiveFetches({ includeMain: true, includePrefetch: true });
  const callEpoch = ++state.activeEpoch;
  state.isBusy = false;
  setBusyLoadingUI(false);
  state.livePrefetchPromise = null;
  state.livePrefetchFirstPromise = null;
  state.livePrefetchKey = '';
  saveNextBootHint(null);
  await state.onSettingsPatch({
    liveEnabled: true,
    liveSource: 'video',
    wallpaperMode: 'wallhaven',
    wallpaperPinned: false,
    ...patch
  });
  if (callEpoch !== state.activeEpoch) return;
  await clearAllPrefetches('live');
  if (callEpoch !== state.activeEpoch) return;
  await initLiveCatalog();
  updatePinUI();
  updateLiveUI();

  chrome?.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes?.aether_ota_catalog_v1) return;
    initLiveCatalog()
      .then(() => {
        updateLiveUI();
        return clearAllPrefetches('live');
      })
      .catch(() => {});
  });

  window.setTimeout(async () => {
    const res = await syncRemoteCatalog({ force: false });
    if (res.updated) {
      await clearAllPrefetches('live');
    }
  }, 2200);
  await nextLiveWallpaper({ force: true });
}

export async function applyLiveCategory(category) {
  const cleanCat = String(category || 'all').trim() || 'all';
  await resetLiveStreamWithPatch({ liveCategory: cleanCat });
}

export async function applyLiveContent(content) {
  const cleanContent = ['mixed', 'scenery', 'male', 'female'].includes(content) ? content : 'mixed';
  await resetLiveStreamWithPatch({ liveContent: cleanContent });
}

export async function setLiveModeState(enabled, sourceOverride = null) {
  const nextEnabled = Boolean(enabled);
  const nextSource = sourceOverride || state.settings?.liveSource || 'video';
  abortLiveFetches({ includeMain: true, includePrefetch: true });
  const callEpoch = ++state.activeEpoch;
  state.isBusy = false;
  setBusyLoadingUI(false);
  state.prefetchPromise = null;
  state.prefetchFirstPromise = null;
  state.livePrefetchPromise = null;
  state.livePrefetchFirstPromise = null;
  saveNextBootHint(null);

  await state.onSettingsPatch({
    liveEnabled: nextEnabled,
    liveSource: nextSource
  });
  if (callEpoch !== state.activeEpoch) return false;
  updateLiveUI();

  if (nextEnabled && nextSource === 'video') {
    await activateLiveVideoStage({ allowFetch: true });
    return state.activeIsVideo;
  }

  // Switching to Off or Static + Motion tears down the video decoder cleanly
  await restoreStaticStage();
  return true;
}

export async function toggleLiveMode() {
  const nextEnabled = !Boolean(state.settings?.liveEnabled);
  const ok = await setLiveModeState(nextEnabled);
  if (!nextEnabled) {
    showToast('Live wallpaper off');
  } else if (ok && isLiveVideoMode()) {
    showToast('Live wallpaper enabled');
  }
}

async function restoreStaticStage() {
  deactivateVideoStage();
  const isCustom = state.settings?.wallpaperMode === 'custom';
  const staticRec = isCustom
    ? (await getMedia('custom')) || (await getMedia('active'))
    : await getMedia('active');

  if (staticRec && staticRec.blob) {
    if (staticRec.accentHex) {
      applyVisualVariables(
        state.settings,
        staticRec.accentHex,
        staticRec.previewDataUrl || '',
        staticRec.avgLuma ?? null
      );
    }
    await renderRecordToStage(staticRec);
    const tagsKey = (state.settings?.wallpaperTags || '').trim().toLowerCase();
    const upcoming = await popMatchingPrefetch(tagsKey);
    saveNextBootHint(upcoming.record || null);
    fillPrefetchBuffer(false);
    return;
  }

  saveNextBootHint(null);
  await nextWallpaper({ silent: true, force: true });
}

async function activateLiveVideoStage({ allowFetch = true, silent = false } = {}) {
  const startEpoch = state.activeEpoch;
  if (!isLiveVideoMode()) return;

  if (state.settings?.wallpaperMode === 'custom') {
    const customLive = await getMedia('custom_live');
    if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
    if (customLive && customLive.blob) {
      const ok = await renderVideoRecordToStage(customLive);
      if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
      if (ok) {
        saveNextBootHint(null);
        return;
      }
    }
  }

  const filterKey = getLiveFilterKey();
  const activeLive = await getMedia('active_live');
  if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;

  if (
    activeLive &&
    activeLive.blob &&
    activeLive.liveFilterKey === filterKey &&
    activeLive.catalogVer === getActiveCatalogVersion()
  ) {
    if (!isRotationDue(activeLive, state.settings)) {
      const ok = await renderVideoRecordToStage(activeLive);
      if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
      if (ok) {
        scheduleLivePrefetch(180);
        return;
      }
      await deleteMedia('active_live');
    } else {
      const nextRec = await popMatchingLivePrefetch(filterKey);
      if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
      if (nextRec) {
        const promoted = { ...nextRec, id: 'active_live', savedAt: Date.now() };
        const ok = await renderVideoRecordToStage(promoted, { persistAnalysis: false });
        if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
        if (ok) {
          await Promise.all([
            putMedia(promoted),
            deleteMedia(nextRec.id),
            recordShownLiveEntry(nextRec)
          ]);
          if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
          scheduleLivePrefetch(180);
          saveNextBootHint(null);
          return;
        }
        await deleteMedia(nextRec.id);
      }
      // Stay steadily on activeLive instead of hijacking the screen 3-4s after tab open; warm next tab cleanly
      const ok = await renderVideoRecordToStage(activeLive);
      if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
      if (ok) {
        scheduleLivePrefetch(180);
        return;
      }
      await deleteMedia('active_live');
    }
  }

  if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;

  if (!state.activeIsVideo) {
    const fallbackStatic = await getMedia('active');
    if (startEpoch !== state.activeEpoch || !isLiveVideoMode()) return;
    if (fallbackStatic && fallbackStatic.blob) {
      void renderRecordToStage(fallbackStatic, { allowDuringVideo: true });
    }
  }

  if (allowFetch && startEpoch === state.activeEpoch && isLiveVideoMode()) {
    await nextLiveWallpaper({ silent, force: true });
  }
}

export async function uploadCustomWallpaper(file) {
  if (!file) return;

  const isVideo =
    file.type === 'video/mp4' ||
    file.type === 'video/webm' ||
    /\.(mp4|webm)$/i.test(file.name || '');

  if (isVideo) {
    if (file.size > MAX_CUSTOM_VIDEO_BYTES) {
      showToast('Video exceeds 60 MB limit — pick a shorter loop');
      return;
    }
    const epoch = ++state.activeEpoch;
    state.isBusy = false;
    if (state.livePrefetchTimer) {
      window.clearTimeout(state.livePrefetchTimer);
      state.livePrefetchTimer = null;
    }
    try {
      const mime =
        file.type || (/\.webm$/i.test(file.name || '') ? 'video/webm' : 'video/mp4');
      const typedBlob = file.type ? file : new Blob([file], { type: mime });
      const record = {
        id: 'custom_live',
        blob: typedBlob,
        mime,
        sourceUrl: '',
        resolution: '1920x1080',
        isCustom: true,
        isVideo: true,
        accentHex: '',
        accentRgb: '',
        avgLuma: null,
        previewDataUrl: '',
        width: 1920,
        height: 1080,
        savedAt: Date.now()
      };

      await state.onSettingsPatch({
        wallpaperMode: 'custom',
        liveEnabled: true,
        liveSource: 'video'
      });
      if (epoch !== state.activeEpoch) return;

      const ok = await renderVideoRecordToStage(record, { persistAnalysis: false });
      if (!ok) {
        showToast('Could not decode selected video');
        return;
      }
      await Promise.all([putMedia(record), putMedia({ ...record, id: 'active_live' })]);
      saveNextBootHint(null);
      showToast('Custom live video applied');
    } catch {
      showToast('Could not decode selected video');
    }
    return;
  }

  if (!file.type.startsWith('image/')) {
    showToast('Select an image (.png/.jpg/.gif/.webp) or video (.mp4/.webm)');
    return;
  }

  const epoch = ++state.activeEpoch;
  state.isBusy = false;
  try {
    const analyzed = await analyzeImageBlob(file);
    if (epoch !== state.activeEpoch) return;
    const record = {
      id: 'custom',
      blob: file,
      mime: file.type,
      sourceUrl: '',
      resolution: `${analyzed.width}x${analyzed.height}`,
      isCustom: true,
      isVideo: false,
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
    deactivateVideoStage();
    await state.onSettingsPatch({
      wallpaperMode: 'custom',
      ...(isLiveVideoMode() ? { liveEnabled: false } : {})
    });
    renderRecordToStage(record);
    showToast('Custom wallpaper applied');
  } catch {
    showToast('Could not read selected media');
  }
}

export async function resetCustomWallpaper() {
  await Promise.all([deleteMedia('custom'), deleteMedia('custom_live')]);
  await state.onSettingsPatch({ wallpaperMode: 'wallhaven' });
  await nextWallpaper({ force: true });
  showToast('Switched back to wallpaper stream');
}

export function setWallpaperPinned(pinned) {
  updatePinUI();
  showToast(pinned ? 'Wallpaper pinned' : 'Wallpaper unpinned');
}

export function setWallpaperPauseReason(reason, paused) {
  if (!reason) return;
  if (paused) {
    pauseReasons.add(reason);
  } else {
    pauseReasons.delete(reason);
  }
  syncVideoPlayback();
}

export async function initWallpaper(settings, onSettingsPatch) {
  state.settings = settings;
  state.onSettingsPatch = onSettingsPatch;

  dom.layerA = document.getElementById('wallpaper-layer-a');
  dom.layerB = document.getElementById('wallpaper-layer-b');
  dom.videoA = document.getElementById('wallpaper-video');
  dom.videoB = document.getElementById('wallpaper-video-b');
  dom.bootLayer = document.getElementById('wallpaper-boot-layer');
  dom.metaLink = document.getElementById('wallpaper-meta-link');
  dom.metaText = document.getElementById('wallpaper-meta-text');
  dom.pinBtn = document.getElementById('wallpaper-pin-btn');
  dom.nextBtn = document.getElementById('wallpaper-next-btn');
  dom.liveBtn = document.getElementById('wallpaper-live-btn');
  dom.liveStatusHint = document.getElementById('live-status-hint');

  await initLiveCatalog();
  updatePinUI();
  updateLiveUI();

  chrome?.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes?.aether_ota_catalog_v1) return;
    initLiveCatalog()
      .then(() => {
        updateLiveUI();
        return clearAllPrefetches('live');
      })
      .catch(() => {});
  });

  window.setTimeout(async () => {
    const res = await syncRemoteCatalog({ force: false });
    if (res.updated) {
      await clearAllPrefetches('live');
    }
  }, 2200);

  if (dom.liveBtn) {
    dom.liveBtn.addEventListener('click', () => {
      void toggleLiveMode();
    });
  }

  if (dom.nextBtn) {
    dom.nextBtn.addEventListener('click', () => {
      nextWallpaper({ force: true });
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

  if (isLiveVideoMode(settings)) {
    await activateLiveVideoStage({ allowFetch: true, silent: true });
    return;
  }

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
      return;
    }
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
  syncVideoPlayback();
}
