import { hexToRgbTuple, loadSettings } from './storage.js';
import { initLiveCatalog, syncRemoteCatalog } from './live-catalog.js';
import {
  UPDATE_RELEASES_URL,
  checkForExtensionUpdate,
  getCachedUpdateState,
  getExtensionsPageUrl,
  getInstalledVersion,
  openExtensionTab
} from './updater.js';

const REPO_URL = 'https://github.com/Ghost4786/AetherTab-Anime';

function applyPopupBootTheme() {
  try {
    const raw = localStorage.getItem('aether_boot_v1');
    if (!raw) return;
    const data = JSON.parse(raw);
    const root = document.documentElement.style;
    if (typeof data.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.accentColor)) {
      root.setProperty('--accent-color', data.accentColor);
      root.setProperty('--accent-rgb', data.accentRgb || hexToRgbTuple(data.accentColor));
    }
    if (typeof data.bootPreview === 'string' && data.bootPreview.startsWith('data:image/')) {
      root.setProperty('--boot-preview', `url("${data.bootPreview}")`);
    }
  } catch {
    // Ignore local boot cache read failures
  }
}

applyPopupBootTheme();

const versionLabel = document.getElementById('popup-version-label');
const catalogText = document.getElementById('popup-catalog-text');
const syncCatalogBtn = document.getElementById('popup-sync-catalog-btn');
const updateCard = document.getElementById('popup-update-card');
const statusText = document.getElementById('popup-status-text');
const checkBtn = document.getElementById('popup-check-btn');
const updateActions = document.getElementById('popup-update-actions');
const downloadBtn = document.getElementById('popup-download-btn');
const extBtn = document.getElementById('popup-ext-btn');
const releasesBtn = document.getElementById('popup-releases-btn');
const footerExtBtn = document.getElementById('popup-footer-ext-btn');
const newTabBtn = document.getElementById('popup-newtab-btn');
const liveBadge = document.getElementById('popup-live-badge');
const githubBtn = document.getElementById('popup-github-btn');

let latestState = null;

function renderCatalogMeta(meta, flashStatus = '') {
  if (!catalogText || !meta) return;
  if (flashStatus) {
    catalogText.textContent = flashStatus;
    return;
  }
  const srcLabel = meta.source === 'ota' ? `OTA v${meta.catalogVersion}` : `Built-in v${meta.catalogVersion}`;
  catalogText.textContent = `${meta.count} loops · ${srcLabel}`;
}

function renderUpdateState(info) {
  latestState = info;
  if (versionLabel) {
    versionLabel.textContent = `v${info.installedVersion}`;
  }
  if (!updateCard || !statusText || !updateActions) return;

  if (info.hasUpdate) {
    updateCard.classList.add('has-update');
    statusText.textContent = `Update ready: v${info.remoteVersion}`;
    updateActions.hidden = false;
  } else {
    updateCard.classList.remove('has-update');
    updateActions.hidden = true;
    statusText.textContent = info.error
      ? `v${info.installedVersion} · Offline`
      : `Up to date · v${info.installedVersion}`;
  }
}

async function runCodeCheck(force = false) {
  if (checkBtn) {
    checkBtn.disabled = true;
    checkBtn.classList.add('is-checking');
  }
  if (statusText && force) statusText.textContent = 'Checking GitHub...';
  try {
    const info = await checkForExtensionUpdate({ force });
    renderUpdateState(info);
  } finally {
    if (checkBtn) {
      checkBtn.disabled = false;
      checkBtn.classList.remove('is-checking');
    }
  }
}

async function runCatalogSync(force = false) {
  if (syncCatalogBtn) {
    syncCatalogBtn.disabled = true;
    syncCatalogBtn.classList.add('is-syncing');
  }
  if (force && catalogText) catalogText.textContent = 'Syncing catalog...';
  try {
    const res = await syncRemoteCatalog({ force });
    if (force && !res.error) {
      renderCatalogMeta(
        res,
        res.updated ? `Updated · ${res.count} loops (v${res.catalogVersion})` : `Latest · ${res.count} loops`
      );
    } else {
      renderCatalogMeta(res);
    }
  } finally {
    if (syncCatalogBtn) {
      syncCatalogBtn.disabled = false;
      syncCatalogBtn.classList.remove('is-syncing');
    }
  }
}

async function initPopup() {
  if (versionLabel) {
    versionLabel.textContent = `v${getInstalledVersion()}`;
  }

  const [catalogMeta, cached, settings] = await Promise.all([
    initLiveCatalog(),
    getCachedUpdateState(),
    loadSettings()
  ]);
  renderCatalogMeta(catalogMeta);
  renderUpdateState(cached);

  if (liveBadge) {
    const modeLabel = !settings.liveEnabled
      ? 'Static art'
      : settings.liveSource === 'motion'
        ? `Motion (${settings.motionEffect || 'sakura'})`
        : 'Live video';
    liveBadge.textContent = modeLabel;
  }

  syncCatalogBtn?.addEventListener('click', () => void runCatalogSync(true));
  checkBtn?.addEventListener('click', () => void runCodeCheck(true));
  downloadBtn?.addEventListener('click', () => {
    if (latestState?.downloadUrl) {
      openExtensionTab(latestState.downloadUrl);
    }
  });
  extBtn?.addEventListener('click', () => openExtensionTab(getExtensionsPageUrl()));
  footerExtBtn?.addEventListener('click', () => openExtensionTab(getExtensionsPageUrl()));
  releasesBtn?.addEventListener('click', () => openExtensionTab(UPDATE_RELEASES_URL));
  githubBtn?.addEventListener('click', () => openExtensionTab(REPO_URL));
  newTabBtn?.addEventListener('click', () => {
    const nt = /Edg\//i.test(navigator.userAgent || '') ? 'edge://newtab' : 'chrome://newtab';
    openExtensionTab(nt);
    window.close();
  });

  // Always check GitHub live when toolbar popup opens
  void runCodeCheck(true);
  void runCatalogSync(false);
}

initPopup();
