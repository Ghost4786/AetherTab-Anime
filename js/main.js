import {
  loadSettings,
  saveSettings,
  loadDockItems,
  loadTodos,
  loadNotes,
  applyVisualVariables
} from './storage.js';
import {
  initWallpaper,
  syncWallpaperSettings,
  setWallpaperPauseReason
} from './wallpaper.js';
import { initMotion, syncMotionSettings, setMotionPauseReason } from './motion.js';
import { initClock, updateClockSettings } from './clock.js';
import { initBookmarks } from './bookmarks.js';
import {
  initWidgets,
  applyWidgetVisibility,
  isWeatherPopoverOpen,
  closeWeatherPopover
} from './widgets.js';
import {
  initLayout,
  syncLayoutSettings,
  isLayoutEditMode,
  setLayoutEditMode,
  toggleLayoutEditMode
} from './layout.js';
import {
  createOverlayController,
  initSettings,
  populateSettingsForm,
  setZenMode,
  toggleZenMode
} from './settings.js';

function isEditableElement(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function initLiquidPointerSheen() {
  let rafPending = false;
  let lastEvent = null;

  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch') return;
      if (
        document.body.classList.contains('is-video-active') &&
        document.body.classList.contains('is-video-eco')
      ) {
        return;
      }
      lastEvent = event;
      if (rafPending) return;
      rafPending = true;

      window.requestAnimationFrame(() => {
        rafPending = false;
        if (!lastEvent || !lastEvent.target || typeof lastEvent.target.closest !== 'function') {
          return;
        }
        const surface = lastEvent.target.closest('[data-liquid]');
        if (!surface) return;
        const rect = surface.getBoundingClientRect();
        surface.style.setProperty('--mx', `${(lastEvent.clientX - rect.left).toFixed(1)}px`);
        surface.style.setProperty('--my', `${(lastEvent.clientY - rect.top).toFixed(1)}px`);
      });
    },
    { passive: true }
  );
}

async function bootstrapAetherTab() {
  try {
    const [settings, dockItems, todos, notes] = await Promise.all([
      loadSettings(),
      loadDockItems(),
      loadTodos(),
      loadNotes()
    ]);

    let currentSettings = settings;
    applyVisualVariables(currentSettings);
    initLiquidPointerSheen();

    const overlayController = createOverlayController();

    const patchSettings = async (patch) => {
      currentSettings = { ...currentSettings, ...patch };
      await saveSettings(currentSettings);
      applyVisualVariables(currentSettings);
      syncWallpaperSettings(currentSettings);
      syncMotionSettings(currentSettings);
      applyWidgetVisibility(currentSettings);
      updateClockSettings(currentSettings);
      syncLayoutSettings(currentSettings);
      populateSettingsForm(currentSettings);
      return currentSettings;
    };

    const setMediaPause = (reason, paused) => {
      setWallpaperPauseReason(reason, paused);
      setMotionPauseReason(reason, paused);
    };

    const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (document.hidden) setMediaPause('hidden', true);
    if (reducedMotionMq.matches) setMediaPause('reduced', true);

    document.addEventListener('visibilitychange', () => {
      setMediaPause('hidden', document.hidden);
    });
    window.addEventListener('blur', () => setMediaPause('blur', true));
    window.addEventListener('focus', () => setMediaPause('blur', false));
    document.addEventListener('aether:overlay-change', (event) => {
      setMediaPause('overlay', Boolean(event.detail?.open));
    });
    document.addEventListener('aether:layout-change', (event) => {
      setMediaPause('layout', Boolean(event.detail?.editing));
    });
    reducedMotionMq.addEventListener('change', (event) => {
      setMediaPause('reduced', event.matches);
    });

    initClock(currentSettings, async (newName) => {
      await patchSettings({ userName: newName });
    });

    initMotion(currentSettings);
    initSettings(currentSettings, patchSettings, overlayController);

    // Initialize Bookmarks, Widgets, and initial Wallpaper before revealing HUD
    await Promise.all([
      initBookmarks(dockItems, currentSettings, overlayController, patchSettings),
      initWidgets({
        settings: currentSettings,
        todos,
        notes,
        onSettingsPatch: patchSettings,
        overlayController
      }),
      initWallpaper(currentSettings, patchSettings)
    ]);

    initLayout(currentSettings, patchSettings, overlayController);

    // Global keyboard shortcuts: '/' focuses search, 'Alt+Z' toggles Zen, 'Alt+L' toggles Layout Edit, 'Escape' dismisses
    document.addEventListener('keydown', (event) => {
      if (event.altKey && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        toggleZenMode(overlayController);
        return;
      }

      if (event.altKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        toggleLayoutEditMode();
        return;
      }

      if (event.altKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        overlayController.openDrawer('bookmarks-hub');
        return;
      }

      if (event.key === 'Escape') {
        if (isLayoutEditMode()) {
          setLayoutEditMode(false);
          return;
        }
        if (isWeatherPopoverOpen()) {
          closeWeatherPopover();
          return;
        }
        if (document.body.classList.contains('is-zen')) {
          setZenMode(false, overlayController);
          return;
        }
        if (overlayController.hasOpenOverlay()) {
          overlayController.closeTopOverlay();
        }
        return;
      }

      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditableElement(document.activeElement) &&
        !document.body.classList.contains('is-zen') &&
        !isLayoutEditMode() &&
        !isWeatherPopoverOpen() &&
        !overlayController.hasOpenOverlay()
      ) {
        const searchInput = document.getElementById('search-input');
        if (searchInput && currentSettings.showSearch) {
          event.preventDefault();
          searchInput.focus();
        }
      }
    });
  } finally {
    if (typeof window.__aetherClearBootFailsafe === 'function') {
      window.__aetherClearBootFailsafe();
    }
    window.requestAnimationFrame(() => {
      document.documentElement.classList.add('aether-ready');
    });
  }
}

bootstrapAetherTab();
