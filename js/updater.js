import { localGet, localSet } from './storage.js';

export const UPDATE_MANIFEST_URL =
  'https://raw.githubusercontent.com/Ghost4786/AetherTab-Anime/main/manifest.json';
export const UPDATE_ZIP_URL =
  'https://github.com/Ghost4786/AetherTab-Anime/releases/latest/download/AetherTab-extension.zip';
export const UPDATE_RELEASES_URL =
  'https://github.com/Ghost4786/AetherTab-Anime/releases';

const UPDATE_CACHE_KEY = 'aether_update_cache_v1';
const DISMISSED_VERSION_KEY = 'aether_update_dismissed_v1';
const CHECK_TTL_MS = 15 * 60 * 1000;

export function getInstalledVersion() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
      return chrome.runtime.getManifest().version || '1.0.4';
    }
  } catch {
    // Fallback outside extension context
  }
  return '1.0.4';
}

export function compareVersions(remoteVer, localVer) {
  const parse = (v) =>
    String(v || '0')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(remoteVer);
  const b = parse(localVer);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i += 1) {
    const da = a[i] || 0;
    const db = b[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function getExtensionsPageUrl() {
  return /Edg\//i.test(navigator.userAgent || '') ? 'edge://extensions' : 'chrome://extensions';
}

export function openExtensionTab(url) {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
      return;
    }
  } catch {
    // Fallback to window.open below
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function syncActionBadge(hasUpdate, remoteVersion = '') {
  try {
    if (typeof chrome === 'undefined' || !chrome.action?.setBadgeText) return;
    if (hasUpdate) {
      chrome.action.setBadgeText({ text: 'NEW' });
      chrome.action.setBadgeBackgroundColor?.({ color: '#4da3ff' });
      chrome.action.setTitle?.({
        title: `AetherTab v${remoteVersion} available — click to update`
      });
    } else {
      chrome.action.setBadgeText({ text: '' });
      chrome.action.setTitle?.({ title: 'AetherTab — Status & Updates' });
    }
  } catch {
    // Ignore badge API errors
  }
}

export async function getDismissedUpdateVersion() {
  const val = await localGet(DISMISSED_VERSION_KEY, '');
  return typeof val === 'string' ? val : '';
}

export async function dismissUpdateVersion(version) {
  await localSet(DISMISSED_VERSION_KEY, String(version || ''));
}

export async function getCachedUpdateState() {
  const installedVersion = getInstalledVersion();
  const cached = await localGet(UPDATE_CACHE_KEY, null);
  if (!cached || typeof cached !== 'object' || !cached.remoteVersion) {
    return {
      installedVersion,
      remoteVersion: installedVersion,
      hasUpdate: false,
      checkedAt: 0,
      downloadUrl: UPDATE_ZIP_URL,
      releasesUrl: UPDATE_RELEASES_URL,
      error: ''
    };
  }
  const hasUpdate = compareVersions(cached.remoteVersion, installedVersion) > 0;
  return {
    installedVersion,
    remoteVersion: cached.remoteVersion,
    hasUpdate,
    checkedAt: Number(cached.checkedAt) || 0,
    downloadUrl: UPDATE_ZIP_URL,
    releasesUrl: UPDATE_RELEASES_URL,
    error: ''
  };
}

export async function checkForExtensionUpdate({ force = false } = {}) {
  const installedVersion = getInstalledVersion();
  const cached = await localGet(UPDATE_CACHE_KEY, null);

  if (
    !force &&
    cached &&
    typeof cached.checkedAt === 'number' &&
    Date.now() - cached.checkedAt < CHECK_TTL_MS &&
    cached.remoteVersion
  ) {
    const hasUpdate = compareVersions(cached.remoteVersion, installedVersion) > 0;
    syncActionBadge(hasUpdate, cached.remoteVersion);
    return {
      installedVersion,
      remoteVersion: cached.remoteVersion,
      hasUpdate,
      checkedAt: cached.checkedAt,
      downloadUrl: UPDATE_ZIP_URL,
      releasesUrl: UPDATE_RELEASES_URL,
      error: ''
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const bust = force ? Date.now() : Math.floor(Date.now() / (5 * 60 * 1000));
    const resp = await fetch(`${UPDATE_MANIFEST_URL}?t=${bust}`, {
      cache: 'no-store',
      signal: controller.signal
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const remoteManifest = await resp.json();
    const remoteVersion = String(remoteManifest?.version || '').trim();
    if (!remoteVersion) {
      throw new Error('Invalid remote manifest');
    }

    const hasUpdate = compareVersions(remoteVersion, installedVersion) > 0;
    const result = {
      installedVersion,
      remoteVersion,
      hasUpdate,
      checkedAt: Date.now(),
      downloadUrl: UPDATE_ZIP_URL,
      releasesUrl: UPDATE_RELEASES_URL,
      error: ''
    };
    await localSet(UPDATE_CACHE_KEY, {
      remoteVersion,
      checkedAt: result.checkedAt
    });
    syncActionBadge(hasUpdate, remoteVersion);
    return result;
  } catch (err) {
    return {
      installedVersion,
      remoteVersion: cached?.remoteVersion || installedVersion,
      hasUpdate: cached?.remoteVersion
        ? compareVersions(cached.remoteVersion, installedVersion) > 0
        : false,
      checkedAt: Number(cached?.checkedAt) || 0,
      downloadUrl: UPDATE_ZIP_URL,
      releasesUrl: UPDATE_RELEASES_URL,
      error: err?.message || 'Offline or unavailable'
    };
  } finally {
    window.clearTimeout(timer);
  }
}
