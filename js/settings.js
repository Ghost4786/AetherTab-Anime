import {
  DEFAULT_SETTINGS,
  DEFAULT_DOCK,
  applyVisualVariables,
  showToast
} from './storage.js';
import {
  nextWallpaper,
  applyWallpaperTags,
  applyLiveCategory,
  applyLiveContent,
  setLiveModeState,
  uploadCustomWallpaper,
  resetCustomWallpaper,
  setWallpaperPinned
} from './wallpaper.js';
import { syncMotionSettings } from './motion.js';
import { updateClockSettings } from './clock.js';
import {
  getDockItems,
  updateDockItemsFromBackup,
  setDockVisibility
} from './bookmarks.js';
import {
  applyWidgetVisibility,
  getTodosAndNotes,
  restoreTodosAndNotes,
  updateWeather,
  searchWeatherCities,
  renderCityResultsList
} from './widgets.js';
import {
  setLayoutEditMode,
  resetWidgetPositions
} from './layout.js';
import { getLiveCatalogMeta, initLiveCatalog, syncRemoteCatalog } from './live-catalog.js';
import {
  checkForExtensionUpdate,
  dismissUpdateVersion,
  getCachedUpdateState,
  getDismissedUpdateVersion,
  getExtensionsPageUrl,
  getInstalledVersion,
  openExtensionTab
} from './updater.js';

const OVERLAY_IDS = [
  'bookmarks-hub',
  'scratchpad-drawer',
  'settings-drawer',
  'dock-modal',
  'bookmark-crud-modal'
];

const GLASS_PRESETS = {
  clear: { glassBlur: 10, glassOpacity: 0.22, wallpaperDim: 0.14, wallpaperBlur: 0 },
  frosted: { glassBlur: 18, glassOpacity: 0.35, wallpaperDim: 0.22, wallpaperBlur: 0 },
  cinema: { glassBlur: 24, glassOpacity: 0.50, wallpaperDim: 0.38, wallpaperBlur: 4 }
};

const closeTimers = new Map();
let activeOverlayId = null;
let activeSubModalId = null;
let appSettings = null;
let onSettingsPatchCb = null;
let resetConfirmTimer = null;
let resetArmed = false;

const dom = {};

/* ---------------- Unified Overlay Controller ---------------- */

function showOverlayElement(el) {
  if (!el) return;
  const pending = closeTimers.get(el.id);
  if (pending) {
    window.clearTimeout(pending);
    closeTimers.delete(el.id);
  }
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('is-open');
}

function hideOverlayElement(el) {
  if (!el || el.hidden) return;
  el.classList.remove('is-open');
  const timer = window.setTimeout(() => {
    el.hidden = true;
    closeTimers.delete(el.id);
  }, 320);
  closeTimers.set(el.id, timer);
}

function syncTriggerAria(openId) {
  document
    .getElementById('bookmarks-toggle-btn')
    ?.setAttribute('aria-expanded', String(openId === 'bookmarks-hub'));
  document
    .getElementById('scratchpad-toggle-btn')
    ?.setAttribute('aria-expanded', String(openId === 'scratchpad-drawer'));
  document
    .getElementById('settings-toggle-btn')
    ?.setAttribute('aria-expanded', String(openId === 'settings-drawer'));
}

export function createOverlayController() {
  const backdrop = document.getElementById('drawer-backdrop');

  const emitOverlayChange = () => {
    document.dispatchEvent(
      new CustomEvent('aether:overlay-change', {
        detail: { open: activeOverlayId !== null || activeSubModalId !== null }
      })
    );
  };

  const closeSubModal = () => {
    if (!activeSubModalId) return;
    hideOverlayElement(document.getElementById(activeSubModalId));
    activeSubModalId = null;
    emitOverlayChange();
  };

  const closeAll = () => {
    OVERLAY_IDS.forEach((id) => hideOverlayElement(document.getElementById(id)));
    if (backdrop) hideOverlayElement(backdrop);
    activeOverlayId = null;
    activeSubModalId = null;
    syncTriggerAria(null);
    emitOverlayChange();
  };

  const closeTopOverlay = () => {
    if (activeSubModalId) {
      closeSubModal();
      return;
    }
    closeAll();
  };

  const openOverlay = (id) => {
    if (activeOverlayId === id && !activeSubModalId) {
      closeAll();
      return;
    }

    document.dispatchEvent(new CustomEvent('aether:close-popovers'));
    closeSubModal();
    OVERLAY_IDS.forEach((otherId) => {
      if (otherId !== id) {
        hideOverlayElement(document.getElementById(otherId));
      }
    });

    const target = document.getElementById(id);
    if (!target) return;
    if (backdrop) showOverlayElement(backdrop);
    showOverlayElement(target);
    activeOverlayId = id;
    syncTriggerAria(id);
    emitOverlayChange();
  };

  const openSubModal = (id) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (backdrop) showOverlayElement(backdrop);
    showOverlayElement(target);
    activeSubModalId = id;
    emitOverlayChange();
  };

  backdrop?.addEventListener('click', closeTopOverlay);
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', closeAll);
  });

  return {
    openDrawer: openOverlay,
    openModal: openOverlay,
    openSubModal,
    closeSubModal,
    closeTopOverlay,
    closeAll,
    hasOpenOverlay: () => activeOverlayId !== null || activeSubModalId !== null
  };
}

/* ---------------- Zen Mode ---------------- */

export function setZenMode(enabled, overlayController) {
  if (enabled) {
    overlayController?.closeAll();
    document.dispatchEvent(new CustomEvent('aether:close-popovers'));
    setLayoutEditMode(false);
  }
  document.body.classList.toggle('is-zen', Boolean(enabled));
}

export function toggleZenMode(overlayController) {
  const next = !document.body.classList.contains('is-zen');
  setZenMode(next, overlayController);
}

/* ---------------- Settings Drawer Controls ---------------- */

export function populateSettingsForm(settings) {
  appSettings = settings;

  if (dom.glassBlur) {
    dom.glassBlur.value = String(settings.glassBlur);
    dom.valGlassBlur.textContent = `${settings.glassBlur}px`;
  }
  if (dom.glassOpacity) {
    const pct = Math.round(settings.glassOpacity * 100);
    dom.glassOpacity.value = String(pct);
    dom.valGlassOpacity.textContent = `${pct}%`;
  }
  if (dom.wallpaperDim) {
    const pct = Math.round(settings.wallpaperDim * 100);
    dom.wallpaperDim.value = String(pct);
    dom.valWallpaperDim.textContent = `${pct}%`;
  }
  if (dom.wallpaperBlur) {
    dom.wallpaperBlur.value = String(settings.wallpaperBlur);
    dom.valWallpaperBlur.textContent = `${settings.wallpaperBlur}px`;
  }
  if (dom.liquidRefraction) {
    dom.liquidRefraction.checked = Boolean(settings.liquidRefraction);
  }

  if (dom.userName) dom.userName.value = settings.userName || 'Traveler';
  if (dom.clock24h) dom.clock24h.checked = Boolean(settings.clock24h);
  if (dom.showSeconds) dom.showSeconds.checked = Boolean(settings.showSeconds);

  if (dom.wallpaperTags) dom.wallpaperTags.value = settings.wallpaperTags || '';
  if (dom.rotationCadence) dom.rotationCadence.value = settings.wallpaperCadence || 'newtab';
  if (dom.wallpaperPinned) dom.wallpaperPinned.checked = Boolean(settings.wallpaperPinned);
  if (dom.resetCustomWpBtn) {
    dom.resetCustomWpBtn.hidden = settings.wallpaperMode !== 'custom';
  }
  if (dom.liveCategory) dom.liveCategory.value = settings.liveCategory || 'all';
  if (dom.motionEffect) dom.motionEffect.value = settings.motionEffect || 'sakura';
  if (dom.liveEcoGlass) dom.liveEcoGlass.checked = settings.liveEcoGlass !== false;

  const bgMode = !settings.liveEnabled
    ? 'static'
    : settings.liveSource === 'motion'
      ? 'motion'
      : 'video';

  document.querySelectorAll('.mode-pill-btn[data-bg-mode]').forEach((btn) => {
    const match = btn.dataset.bgMode === bgMode;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  if (dom.artPanelStatic) dom.artPanelStatic.hidden = bgMode === 'video';
  if (dom.artPanelMotion) dom.artPanelMotion.hidden = bgMode !== 'motion';
  if (dom.artPanelVideo) dom.artPanelVideo.hidden = bgMode !== 'video';

  const activeLiveContent = settings.liveContent || 'mixed';
  document.querySelectorAll('.mode-pill-btn[data-live-content]').forEach((btn) => {
    const match = btn.dataset.liveContent === activeLiveContent;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  if (dom.showSearch) dom.showSearch.checked = Boolean(settings.showSearch);
  if (dom.showDock) dom.showDock.checked = Boolean(settings.showDock);
  if (dom.showWeather) dom.showWeather.checked = Boolean(settings.showWeather);
  if (dom.showPomodoro) dom.showPomodoro.checked = Boolean(settings.showPomodoro);
  if (dom.showScratchpad) dom.showScratchpad.checked = Boolean(settings.showScratchpad);

  if (dom.tempUnit) dom.tempUnit.value = settings.weatherUnit || 'celsius';
  if (dom.weatherCity) dom.weatherCity.value = settings.weatherCity || '';
  if (dom.weatherStatus) {
    dom.weatherStatus.textContent = settings.weatherCity
      ? `Location: ${settings.weatherCity}`
      : 'Location: Auto GPS';
  }
  if (dom.clearCityBtn) {
    dom.clearCityBtn.hidden = !settings.weatherCity;
  }

  const activeClockStyle = settings.clockStyle || 'editorial';
  document.querySelectorAll('.clock-preview-card[data-clock-preset]').forEach((btn) => {
    const match = btn.dataset.clockPreset === activeClockStyle;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  document.querySelectorAll('.preset-card[data-glass-preset]').forEach((btn) => {
    const preset = GLASS_PRESETS[btn.dataset.glassPreset];
    const match =
      Boolean(preset) &&
      Number(settings.glassBlur) === preset.glassBlur &&
      Math.abs(Number(settings.glassOpacity) - preset.glassOpacity) < 0.015 &&
      Math.abs(Number(settings.wallpaperDim) - preset.wallpaperDim) < 0.015 &&
      Number(settings.wallpaperBlur) === preset.wallpaperBlur;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  const cleanTags = (settings.wallpaperTags || '').trim().toLowerCase();
  document.querySelectorAll('.quick-chip[data-tag-chip]').forEach((chip) => {
    const match = (chip.dataset.tagChip || '').trim().toLowerCase() === cleanTags;
    chip.classList.toggle('is-active', match);
  });
}

function sanitizeImportedSettings(raw) {
  const clampNum = (v, min, max, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const validCadences = new Set(['newtab', 'hourly', 'daily', 'manual']);
  const validLiveContents = new Set(['mixed', 'scenery', 'male', 'female']);
  const validLiveCategories = new Set([
    'all',
    'scenery',
    'action',
    'cyberpunk',
    'cozy',
    'cars',
    'gacha',
    'abstract'
  ]);
  const validMotionEffects = new Set(['sakura', 'drift', 'rain', 'fireflies', 'embers', 'off']);
  const validEngines = new Set(['google', 'duckduckgo', 'youtube', 'github', 'perplexity', 'brave']);
  const validClockStyles = new Set(['editorial', 'modern', 'serif', 'mono']);
  const validWidgetIds = new Set([
    'bookmarks',
    'weather',
    'notes',
    'controls',
    'clock',
    'search',
    'pomodoro',
    'dock',
    'wallpaper-meta'
  ]);

  const rawPositions = raw?.widgetPositions;
  const widgetPositions = {};
  if (rawPositions && typeof rawPositions === 'object') {
    Object.entries(rawPositions).forEach(([id, pos]) => {
      if (
        validWidgetIds.has(id) &&
        pos &&
        typeof pos === 'object' &&
        Number.isFinite(Number(pos.cx)) &&
        Number.isFinite(Number(pos.cy))
      ) {
        widgetPositions[id] = {
          cx: clampNum(pos.cx, 0.02, 0.98, 0.5),
          cy: clampNum(pos.cy, 0.02, 0.98, 0.5)
        };
      }
    });
  }

  const rawSizes = raw?.widgetSizes;
  const widgetSizes = {};
  if (rawSizes && typeof rawSizes === 'object') {
    Object.entries(rawSizes).forEach(([id, sz]) => {
      if (!validWidgetIds.has(id) || !sz || typeof sz !== 'object') return;
      if (id === 'search' && Number.isFinite(Number(sz.width))) {
        widgetSizes[id] = { width: Math.round(clampNum(sz.width, 260, 820, 560)) };
      } else if (id !== 'search' && Number.isFinite(Number(sz.scale))) {
        const minScale = id === 'clock' ? 0.55 : 0.72;
        const maxScale = id === 'clock' ? 1.75 : 1.45;
        widgetSizes[id] = { scale: Number(clampNum(sz.scale, minScale, maxScale, 1).toFixed(3)) };
      }
    });
  }

  return {
    userName: String(raw?.userName || DEFAULT_SETTINGS.userName).trim().slice(0, 32) || 'Traveler',
    clockStyle: validClockStyles.has(raw?.clockStyle) ? raw.clockStyle : DEFAULT_SETTINGS.clockStyle,
    clock24h: Boolean(raw?.clock24h),
    showSeconds: Boolean(raw?.showSeconds),
    glassBlur: clampNum(raw?.glassBlur, 0, 36, DEFAULT_SETTINGS.glassBlur),
    glassOpacity: clampNum(raw?.glassOpacity, 0.1, 0.75, DEFAULT_SETTINGS.glassOpacity),
    wallpaperDim: clampNum(raw?.wallpaperDim, 0, 0.8, DEFAULT_SETTINGS.wallpaperDim),
    wallpaperBlur: clampNum(raw?.wallpaperBlur, 0, 20, DEFAULT_SETTINGS.wallpaperBlur),
    liquidRefraction: Boolean(raw?.liquidRefraction),
    wallpaperTags: String(raw?.wallpaperTags || '').trim().slice(0, 120),
    wallpaperCadence: validCadences.has(raw?.wallpaperCadence)
      ? raw.wallpaperCadence
      : DEFAULT_SETTINGS.wallpaperCadence,
    wallpaperPinned: Boolean(raw?.wallpaperPinned),
    wallpaperMode: raw?.wallpaperMode === 'custom' ? 'custom' : 'wallhaven',
    liveEnabled: Boolean(raw?.liveEnabled) && raw?.motionEffect !== 'off',
    liveSource: raw?.liveSource === 'motion' ? 'motion' : 'video',
    liveContent: validLiveContents.has(raw?.liveContent) ? raw.liveContent : 'mixed',
    liveCategory: validLiveCategories.has(raw?.liveCategory) ? raw.liveCategory : 'all',
    liveEcoGlass: raw?.liveEcoGlass !== undefined ? Boolean(raw.liveEcoGlass) : true,
    motionEffect:
      raw?.motionEffect !== 'off' && validMotionEffects.has(raw?.motionEffect)
        ? raw.motionEffect
        : 'sakura',
    searchEngine: validEngines.has(raw?.searchEngine)
      ? raw.searchEngine
      : DEFAULT_SETTINGS.searchEngine,
    bookmarksView: raw?.bookmarksView === 'list' ? 'list' : 'grid',
    showSearch: raw?.showSearch !== undefined ? Boolean(raw.showSearch) : true,
    showDock: raw?.showDock !== undefined ? Boolean(raw.showDock) : true,
    showWeather: raw?.showWeather !== undefined ? Boolean(raw.showWeather) : true,
    showPomodoro: raw?.showPomodoro !== undefined ? Boolean(raw.showPomodoro) : true,
    showScratchpad: raw?.showScratchpad !== undefined ? Boolean(raw.showScratchpad) : true,
    weatherUnit: raw?.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius',
    weatherCity: raw?.weatherCity !== undefined ? String(raw.weatherCity).trim().slice(0, 80) : '',
    weatherLat: raw?.weatherLat !== undefined ? String(raw.weatherLat).slice(0, 16) : '',
    weatherLon: raw?.weatherLon !== undefined ? String(raw.weatherLon).slice(0, 16) : '',
    widgetPositions,
    widgetSizes
  };
}

function setResetButtonLabel(text) {
  const span = dom.resetDefaultsBtn?.querySelector('span');
  if (span) {
    span.textContent = text;
  } else if (dom.resetDefaultsBtn) {
    dom.resetDefaultsBtn.textContent = text;
  }
}

function setSettingsCategory(category) {
  const activeCat = category || 'all';
  document.querySelectorAll('.settings-nav-btn[data-settings-nav]').forEach((btn) => {
    const match = btn.dataset.settingsNav === activeCat;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });
  document.querySelectorAll('.settings-card[data-settings-cat]').forEach((card) => {
    card.hidden = activeCat !== 'all' && card.dataset.settingsCat !== activeCat;
  });
  const scrollBody = document.getElementById('settings-scroll-body');
  if (scrollBody) scrollBody.scrollTop = 0;
}

function bindSettingsControls(overlayController) {
  dom.settingsToggleBtn?.addEventListener('click', () => {
    setSettingsCategory('all');
    populateSettingsForm(appSettings);
    overlayController.openDrawer('settings-drawer');
  });

  document.querySelectorAll('.settings-nav-btn[data-settings-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSettingsCategory(btn.dataset.settingsNav);
    });
  });

  document.querySelectorAll('.preset-card[data-glass-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const preset = GLASS_PRESETS[btn.dataset.glassPreset];
      if (!preset) return;
      await onSettingsPatchCb({ ...preset });
      applyVisualVariables(appSettings);
      populateSettingsForm(appSettings);
      showToast(`Applied ${btn.querySelector('.preset-title')?.textContent || 'glass'} preset`);
    });
  });

  document.querySelectorAll('.clock-preview-card[data-clock-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const style = btn.dataset.clockPreset;
      if (!style) return;
      await onSettingsPatchCb({ clockStyle: style });
      applyVisualVariables(appSettings);
      updateClockSettings(appSettings);
      populateSettingsForm(appSettings);
    });
  });

  document.querySelectorAll('.quick-chip[data-tag-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const tag = chip.dataset.tagChip || '';
      if (dom.wallpaperTags) dom.wallpaperTags.value = tag;
      applyWallpaperTags(tag);
    });
  });

  // Live visual sliders & refraction
  dom.glassBlur?.addEventListener('input', async () => {
    const val = Number(dom.glassBlur.value);
    dom.valGlassBlur.textContent = `${val}px`;
    await onSettingsPatchCb({ glassBlur: val });
    applyVisualVariables(appSettings);
  });

  dom.glassOpacity?.addEventListener('input', async () => {
    const pct = Number(dom.glassOpacity.value);
    dom.valGlassOpacity.textContent = `${pct}%`;
    await onSettingsPatchCb({ glassOpacity: pct / 100 });
    applyVisualVariables(appSettings);
  });

  dom.wallpaperDim?.addEventListener('input', async () => {
    const pct = Number(dom.wallpaperDim.value);
    dom.valWallpaperDim.textContent = `${pct}%`;
    await onSettingsPatchCb({ wallpaperDim: pct / 100 });
    applyVisualVariables(appSettings);
  });

  dom.wallpaperBlur?.addEventListener('input', async () => {
    const val = Number(dom.wallpaperBlur.value);
    dom.valWallpaperBlur.textContent = `${val}px`;
    await onSettingsPatchCb({ wallpaperBlur: val });
    applyVisualVariables(appSettings);
  });

  dom.liquidRefraction?.addEventListener('change', async () => {
    const enabled = dom.liquidRefraction.checked;
    await onSettingsPatchCb({ liquidRefraction: enabled });
    applyVisualVariables(appSettings);
    showToast(enabled ? 'Liquid lens refraction on' : 'Liquid lens refraction off');
  });

  // Clock & Greeting
  dom.userName?.addEventListener('change', async () => {
    const cleaned = dom.userName.value.trim() || 'Traveler';
    dom.userName.value = cleaned;
    await onSettingsPatchCb({ userName: cleaned });
    updateClockSettings(appSettings);
  });

  dom.clock24h?.addEventListener('change', async () => {
    await onSettingsPatchCb({ clock24h: dom.clock24h.checked });
    updateClockSettings(appSettings);
  });

  dom.showSeconds?.addEventListener('change', async () => {
    await onSettingsPatchCb({ showSeconds: dom.showSeconds.checked });
    updateClockSettings(appSettings);
  });

  // Wallpaper Engine
  dom.applyTagsBtn?.addEventListener('click', () => {
    applyWallpaperTags(dom.wallpaperTags.value);
  });

  dom.wallpaperTags?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyWallpaperTags(dom.wallpaperTags.value);
    }
  });

  dom.rotationCadence?.addEventListener('change', async () => {
    await onSettingsPatchCb({ wallpaperCadence: dom.rotationCadence.value });
    showToast('Rotation cadence updated');
  });

  dom.wallpaperPinned?.addEventListener('change', async () => {
    const pinned = dom.wallpaperPinned.checked;
    await onSettingsPatchCb({ wallpaperPinned: pinned });
    setWallpaperPinned(pinned);
  });

  dom.settingsNextWpBtn?.addEventListener('click', () => {
    nextWallpaper({ force: true });
  });

  dom.uploadWallpaperInput?.addEventListener('change', async () => {
    const file = dom.uploadWallpaperInput.files?.[0];
    if (file) {
      await uploadCustomWallpaper(file);
      dom.uploadWallpaperInput.value = '';
      if (dom.resetCustomWpBtn) dom.resetCustomWpBtn.hidden = false;
    }
  });

  dom.resetCustomWpBtn?.addEventListener('click', async () => {
    await resetCustomWallpaper();
    dom.resetCustomWpBtn.hidden = true;
  });

  document.querySelectorAll('.mode-pill-btn[data-bg-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.bgMode;
      if (mode === 'static') {
        await setLiveModeState(false);
        showToast('Static wallpaper active');
      } else if (mode === 'motion') {
        await setLiveModeState(true, 'motion');
        showToast('Motion FX enabled');
      } else {
        await setLiveModeState(true, 'video');
        showToast('Live video wallpapers enabled');
      }
    });
  });

  document.querySelectorAll('.mode-pill-btn[data-live-content]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const content = btn.dataset.liveContent || 'mixed';
      await applyLiveContent(content);
    });
  });

  dom.liveCategory?.addEventListener('change', async () => {
    await applyLiveCategory(dom.liveCategory.value);
  });

  dom.liveEcoGlass?.addEventListener('change', async () => {
    const eco = dom.liveEcoGlass.checked;
    await onSettingsPatchCb({ liveEcoGlass: eco });
    applyVisualVariables(appSettings);
    showToast(eco ? 'Eco Glass enabled (lower CPU)' : 'Full glass blur over video enabled');
  });

  dom.motionEffect?.addEventListener('change', async () => {
    const effect = dom.motionEffect.value;
    await onSettingsPatchCb({ motionEffect: effect });
    if (!appSettings.liveEnabled || appSettings.liveSource !== 'motion') {
      await setLiveModeState(true, 'motion');
    } else {
      syncMotionSettings(appSettings);
    }
  });

  // Widget visibility toggles
  dom.showSearch?.addEventListener('change', async () => {
    await onSettingsPatchCb({ showSearch: dom.showSearch.checked });
    applyWidgetVisibility(appSettings);
  });

  dom.showDock?.addEventListener('change', async () => {
    await onSettingsPatchCb({ showDock: dom.showDock.checked });
    setDockVisibility(appSettings.showDock);
  });

  dom.showWeather?.addEventListener('change', async () => {
    const enabled = dom.showWeather.checked;
    await onSettingsPatchCb({ showWeather: enabled });
    applyWidgetVisibility(appSettings);
    if (enabled) updateWeather(false);
  });

  dom.showPomodoro?.addEventListener('change', async () => {
    await onSettingsPatchCb({ showPomodoro: dom.showPomodoro.checked });
    applyWidgetVisibility(appSettings);
  });

  dom.showScratchpad?.addEventListener('change', async () => {
    await onSettingsPatchCb({ showScratchpad: dom.showScratchpad.checked });
    applyWidgetVisibility(appSettings);
  });

  dom.settingsEditLayoutBtn?.addEventListener('click', () => {
    setLayoutEditMode(true);
  });

  dom.settingsResetLayoutBtn?.addEventListener('click', async () => {
    await resetWidgetPositions();
  });

  // Weather options
  dom.tempUnit?.addEventListener('change', async () => {
    await onSettingsPatchCb({ weatherUnit: dom.tempUnit.value });
    updateWeather(true);
  });

  const handleSettingsCitySearch = async (autoPickFirst = false) => {
    const query = dom.weatherCity?.value.trim() || '';
    if (!query) {
      await onSettingsPatchCb({ weatherCity: '', weatherLat: '', weatherLon: '' });
      if (dom.settingsCityResults) dom.settingsCityResults.hidden = true;
      updateWeather(true);
      showToast('Switched weather to Auto GPS');
      return;
    }

    try {
      const results = await searchWeatherCities(query);
      if (autoPickFirst && results.length > 0) {
        const top = results[0];
        await onSettingsPatchCb({
          weatherCity: top.label,
          weatherLat: top.lat,
          weatherLon: top.lon
        });
        if (dom.settingsCityResults) dom.settingsCityResults.hidden = true;
        updateWeather(true);
        showToast(`Weather set to ${top.label}`);
        return;
      }

      renderCityResultsList(dom.settingsCityResults, results, async (city) => {
        await onSettingsPatchCb({
          weatherCity: city.label,
          weatherLat: city.lat,
          weatherLon: city.lon
        });
        if (dom.settingsCityResults) dom.settingsCityResults.hidden = true;
        updateWeather(true);
        showToast(`Weather set to ${city.label}`);
      });
    } catch {
      showToast('Could not search cities right now');
    }
  };

  dom.searchCityBtn?.addEventListener('click', () => handleSettingsCitySearch(false));
  dom.weatherCity?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSettingsCitySearch(false);
    }
  });

  dom.clearCityBtn?.addEventListener('click', async () => {
    if (dom.weatherCity) dom.weatherCity.value = '';
    if (dom.settingsCityResults) dom.settingsCityResults.hidden = true;
    await onSettingsPatchCb({ weatherCity: '', weatherLat: '', weatherLon: '' });
    updateWeather(true);
    showToast('Switched weather to Auto GPS');
  });

  dom.refreshWeatherBtn?.addEventListener('click', async () => {
    const typed = dom.weatherCity?.value.trim() || '';
    if (typed && typed !== appSettings.weatherCity) {
      await handleSettingsCitySearch(true);
      return;
    }
    if (!typed && appSettings.weatherCity) {
      await onSettingsPatchCb({ weatherCity: '', weatherLat: '', weatherLon: '' });
    }
    updateWeather(true);
  });

  // Sync OTA Wallpaper Catalog & Check App Updates
  dom.syncCatalogBtn?.addEventListener('click', async () => {
    dom.syncCatalogBtn.disabled = true;
    if (dom.updateCatalogText) dom.updateCatalogText.textContent = 'Syncing wallpaper catalog...';
    try {
      const res = await syncRemoteCatalog({ force: true });
      renderCatalogStatus(res);
      showToast(
        res.error
          ? 'Could not reach wallpaper catalog'
          : res.updated
            ? `Synced ${res.count} wallpapers (v${res.catalogVersion})`
            : `Wallpaper catalog up to date (${res.count} loops)`
      );
    } finally {
      dom.syncCatalogBtn.disabled = false;
    }
  });

  dom.checkUpdatesBtn?.addEventListener('click', async () => {
    dom.checkUpdatesBtn.disabled = true;
    if (dom.updateStatusText) dom.updateStatusText.textContent = 'Checking GitHub...';
    try {
      const info = await checkForExtensionUpdate({ force: true });
      await applyUpdateUI(info, { showBanner: info.hasUpdate });
      showToast(
        info.hasUpdate
          ? `AetherTab v${info.remoteVersion} available`
          : info.error
            ? 'Could not reach GitHub right now'
            : `You are on latest v${info.installedVersion}`
      );
    } finally {
      dom.checkUpdatesBtn.disabled = false;
    }
  });

  dom.settingsDownloadUpdateBtn?.addEventListener('click', () => {
    if (latestUpdateInfo?.downloadUrl) {
      openExtensionTab(latestUpdateInfo.downloadUrl);
    }
  });
  dom.settingsOpenExtBtn?.addEventListener('click', () => openExtensionTab(getExtensionsPageUrl()));

  dom.updateBannerDownload?.addEventListener('click', () => {
    if (latestUpdateInfo?.downloadUrl) {
      openExtensionTab(latestUpdateInfo.downloadUrl);
      showToast('Unzip over your folder, then click Reload in Extensions', 4500);
    }
  });
  dom.updateBannerExt?.addEventListener('click', () => openExtensionTab(getExtensionsPageUrl()));
  dom.updateBannerDismiss?.addEventListener('click', async () => {
    if (latestUpdateInfo?.remoteVersion) {
      await dismissUpdateVersion(latestUpdateInfo.remoteVersion);
    }
    if (dom.updateBannerPill) dom.updateBannerPill.hidden = true;
  });

  dom.exportBackupBtn?.addEventListener('click', () => {
    const { todos, notes } = getTodosAndNotes();
    const payload = {
      app: 'AetherTab',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: appSettings,
      dock: getDockItems(),
      todos,
      notes
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aethertab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  });

  // Import JSON Backup
  dom.importBackupInput?.addEventListener('change', async () => {
    const file = dom.importBackupInput.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
        throw new Error('Invalid backup structure');
      }

      const cleanSettings = sanitizeImportedSettings(parsed.settings);
      await onSettingsPatchCb(cleanSettings);
      await setLiveModeState(cleanSettings.liveEnabled, cleanSettings.liveSource);
      applyVisualVariables(appSettings);
      updateClockSettings(appSettings);
      applyWidgetVisibility(appSettings);
      setDockVisibility(appSettings.showDock);
      syncMotionSettings(appSettings);
      populateSettingsForm(appSettings);

      if (Array.isArray(parsed.dock)) {
        await updateDockItemsFromBackup(parsed.dock);
      }
      await restoreTodosAndNotes(parsed.todos, parsed.notes);

      if (appSettings.showWeather) {
        updateWeather(true);
      }
      showToast('Backup imported successfully');
    } catch {
      showToast('Invalid backup JSON file');
    } finally {
      dom.importBackupInput.value = '';
    }
  });

  // Two-click Reset Defaults (no blocking confirm dialogs)
  dom.resetDefaultsBtn?.addEventListener('click', async () => {
    if (!resetArmed) {
      resetArmed = true;
      setResetButtonLabel('Click again to confirm reset');
      resetConfirmTimer = window.setTimeout(() => {
        resetArmed = false;
        setResetButtonLabel('Reset All Settings');
      }, 4000);
      return;
    }

    if (resetConfirmTimer) window.clearTimeout(resetConfirmTimer);
    resetArmed = false;
    setResetButtonLabel('Reset All Settings');

    await onSettingsPatchCb({ ...DEFAULT_SETTINGS });
    await setLiveModeState(false, 'video');
    await updateDockItemsFromBackup([...DEFAULT_DOCK]);
    applyVisualVariables(appSettings);
    updateClockSettings(appSettings);
    applyWidgetVisibility(appSettings);
    setDockVisibility(appSettings.showDock);
    syncMotionSettings(appSettings);
    populateSettingsForm(appSettings);
    showToast('All settings reset to defaults');
  });
}

export function initSettings(settings, onSettingsPatch, overlayController) {
  appSettings = settings;
  onSettingsPatchCb = onSettingsPatch;

  dom.settingsToggleBtn = document.getElementById('settings-toggle-btn');
  dom.glassBlur = document.getElementById('set-glass-blur');
  dom.valGlassBlur = document.getElementById('val-glass-blur');
  dom.glassOpacity = document.getElementById('set-glass-opacity');
  dom.valGlassOpacity = document.getElementById('val-glass-opacity');
  dom.wallpaperDim = document.getElementById('set-wallpaper-dim');
  dom.valWallpaperDim = document.getElementById('val-wallpaper-dim');
  dom.wallpaperBlur = document.getElementById('set-wallpaper-blur');
  dom.valWallpaperBlur = document.getElementById('val-wallpaper-blur');
  dom.liquidRefraction = document.getElementById('set-liquid-refraction');

  dom.userName = document.getElementById('set-user-name');
  dom.clock24h = document.getElementById('set-clock-24h');
  dom.showSeconds = document.getElementById('set-show-seconds');

  dom.wallpaperTags = document.getElementById('set-wallpaper-tags');
  dom.applyTagsBtn = document.getElementById('apply-tags-btn');
  dom.rotationCadence = document.getElementById('set-rotation-cadence');
  dom.wallpaperPinned = document.getElementById('set-wallpaper-pinned');
  dom.settingsNextWpBtn = document.getElementById('settings-next-wp-btn');
  dom.uploadWallpaperInput = document.getElementById('upload-wallpaper-input');
  dom.resetCustomWpBtn = document.getElementById('reset-custom-wp-btn');
  dom.artPanelStatic = document.getElementById('art-panel-static');
  dom.artPanelMotion = document.getElementById('art-panel-motion');
  dom.artPanelVideo = document.getElementById('art-panel-video');
  dom.liveCategory = document.getElementById('set-live-category');
  dom.motionEffect = document.getElementById('set-motion-effect');
  dom.liveEcoGlass = document.getElementById('set-live-eco-glass');

  dom.showSearch = document.getElementById('set-show-search');
  dom.showDock = document.getElementById('set-show-dock');
  dom.showWeather = document.getElementById('set-show-weather');
  dom.showPomodoro = document.getElementById('set-show-pomodoro');
  dom.showScratchpad = document.getElementById('set-show-scratchpad');
  dom.settingsEditLayoutBtn = document.getElementById('settings-edit-layout-btn');
  dom.settingsResetLayoutBtn = document.getElementById('settings-reset-layout-btn');

  dom.tempUnit = document.getElementById('set-temp-unit');
  dom.weatherCity = document.getElementById('set-weather-city');
  dom.searchCityBtn = document.getElementById('search-city-btn');
  dom.settingsCityResults = document.getElementById('settings-city-results');
  dom.weatherStatus = document.getElementById('set-weather-status');
  dom.clearCityBtn = document.getElementById('clear-city-btn');
  dom.refreshWeatherBtn = document.getElementById('refresh-weather-btn');

  dom.syncCatalogBtn = document.getElementById('sync-catalog-btn');
  dom.updateCatalogText = document.getElementById('update-catalog-text');
  dom.checkUpdatesBtn = document.getElementById('check-updates-btn');
  dom.settingsUpdateBox = document.getElementById('settings-update-box');
  dom.updateStatusText = document.getElementById('update-status-text');
  dom.settingsUpdateActions = document.getElementById('settings-update-actions');
  dom.settingsDownloadUpdateBtn = document.getElementById('settings-download-update-btn');
  dom.settingsOpenExtBtn = document.getElementById('settings-open-ext-btn');
  dom.updateBannerPill = document.getElementById('update-banner-pill');
  dom.updateBannerText = document.getElementById('update-banner-text');
  dom.updateBannerDownload = document.getElementById('update-banner-download');
  dom.updateBannerExt = document.getElementById('update-banner-ext');
  dom.updateBannerDismiss = document.getElementById('update-banner-dismiss');

  dom.exportBackupBtn = document.getElementById('export-backup-btn');
  dom.importBackupInput = document.getElementById('import-backup-input');
  dom.resetDefaultsBtn = document.getElementById('reset-defaults-btn');

  document.getElementById('zen-toggle-btn')?.addEventListener('click', () => {
    toggleZenMode(overlayController);
  });
  document.getElementById('zen-exit-btn')?.addEventListener('click', () => {
    setZenMode(false, overlayController);
  });

  populateSettingsForm(settings);
  bindSettingsControls(overlayController);
  void initUpdateUI();
}

let latestUpdateInfo = null;

async function applyUpdateUI(info, { showBanner = true } = {}) {
  latestUpdateInfo = info;
  if (dom.updateStatusText) {
    dom.updateStatusText.textContent = info.hasUpdate
      ? `v${info.installedVersion} · Update v${info.remoteVersion} available`
      : info.error
        ? `v${info.installedVersion} · Offline check skipped`
        : `v${info.installedVersion} · Up to date`;
  }
  dom.settingsUpdateBox?.classList.toggle('has-update', Boolean(info.hasUpdate));
  if (dom.settingsUpdateActions) {
    dom.settingsUpdateActions.hidden = !info.hasUpdate;
  }

  if (!dom.updateBannerPill) return;
  if (showBanner && info.hasUpdate) {
    const dismissed = await getDismissedUpdateVersion();
    if (dismissed !== info.remoteVersion) {
      if (dom.updateBannerText) {
        dom.updateBannerText.textContent = `AetherTab v${info.remoteVersion} ready`;
      }
      dom.updateBannerPill.hidden = false;
      return;
    }
  }
  dom.updateBannerPill.hidden = true;
}

function renderCatalogStatus(meta) {
  if (!dom.updateCatalogText || !meta) return;
  const tag = meta.source === 'ota' ? `OTA v${meta.catalogVersion}` : `v${meta.catalogVersion}`;
  dom.updateCatalogText.textContent = `Wallpapers: ${meta.count} loops (${tag})`;
}

async function initUpdateUI() {
  renderCatalogStatus(getLiveCatalogMeta());
  if (dom.updateStatusText) {
    dom.updateStatusText.textContent = `v${getInstalledVersion()} · Up to date`;
  }
  const cached = await getCachedUpdateState();
  await applyUpdateUI(cached);

  chrome?.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes?.aether_ota_catalog_v1) return;
    initLiveCatalog()
      .then((meta) => renderCatalogStatus(meta))
      .catch(() => {});
  });

  window.setTimeout(async () => {
    const info = await checkForExtensionUpdate({ force: false });
    await applyUpdateUI(info);
    renderCatalogStatus(getLiveCatalogMeta());
  }, 1500);
}
