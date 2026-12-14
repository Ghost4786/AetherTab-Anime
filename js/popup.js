import { loadSettings } from './storage.js';
import {
  UPDATE_RELEASES_URL,
  checkForExtensionUpdate,
  getCachedUpdateState,
  getExtensionsPageUrl,
  getInstalledVersion,
  openExtensionTab
} from './updater.js';

const REPO_URL = 'https://github.com/Ghost4786/AetherTab-Anime';

const versionLabel = document.getElementById('popup-version-label');
const updateCard = document.getElementById('popup-update-card');
const statusText = document.getElementById('popup-status-text');
const checkBtn = document.getElementById('popup-check-btn');
const updateActions = document.getElementById('popup-update-actions');
const downloadBtn = document.getElementById('popup-download-btn');
const extBtn = document.getElementById('popup-ext-btn');
const releasesBtn = document.getElementById('popup-releases-btn');
const newTabBtn = document.getElementById('popup-newtab-btn');
const liveBadge = document.getElementById('popup-live-badge');
const githubBtn = document.getElementById('popup-github-btn');

let latestState = null;

function renderUpdateState(info) {
  latestState = info;
  if (versionLabel) {
    versionLabel.textContent = `v${info.installedVersion}`;
  }
  if (!updateCard || !statusText || !updateActions) return;

  if (info.hasUpdate) {
    updateCard.classList.add('has-update');
    statusText.textContent = `Update available: v${info.remoteVersion}`;
    updateActions.hidden = false;
  } else {
    updateCard.classList.remove('has-update');
    updateActions.hidden = true;
    statusText.textContent = info.error
      ? `v${info.installedVersion} · Offline check skipped`
      : `Up to date · v${info.installedVersion}`;
  }
}

async function runCheck(force = false) {
  if (checkBtn) checkBtn.disabled = true;
  if (statusText && force) statusText.textContent = 'Checking GitHub...';
  try {
    const info = await checkForExtensionUpdate({ force });
    renderUpdateState(info);
  } finally {
    if (checkBtn) checkBtn.disabled = false;
  }
}

async function initPopup() {
  if (versionLabel) {
    versionLabel.textContent = `v${getInstalledVersion()}`;
  }

  const [cached, settings] = await Promise.all([getCachedUpdateState(), loadSettings()]);
  renderUpdateState(cached);

  if (liveBadge) {
    const modeLabel = !settings.liveEnabled
      ? 'Static artwork'
      : settings.liveSource === 'motion'
        ? `Motion (${settings.motionEffect || 'sakura'})`
        : 'Live video';
    liveBadge.textContent = `Mode: ${modeLabel}`;
  }

  checkBtn?.addEventListener('click', () => void runCheck(true));
  downloadBtn?.addEventListener('click', () => {
    if (latestState?.downloadUrl) {
      openExtensionTab(latestState.downloadUrl);
    }
  });
  extBtn?.addEventListener('click', () => openExtensionTab(getExtensionsPageUrl()));
  releasesBtn?.addEventListener('click', () => openExtensionTab(UPDATE_RELEASES_URL));
  githubBtn?.addEventListener('click', () => openExtensionTab(REPO_URL));
  newTabBtn?.addEventListener('click', () => {
    const nt = /Edg\//i.test(navigator.userAgent || '') ? 'edge://newtab' : 'chrome://newtab';
    openExtensionTab(nt);
    window.close();
  });

  void runCheck(false);
}

initPopup();
