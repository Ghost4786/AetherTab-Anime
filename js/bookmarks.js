import { saveDockItems, showToast } from './storage.js';

const AVATAR_PALETTE = [
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#14b8a6',
  '#0ea5e9',
  '#10b981'
];

let dockItems = [];
let appSettings = null;
let onSettingsPatchCb = null;
let editingDockId = null;
let draggingId = null;
let overlayCtrl = null;

let rawTreeRoots = [];
let folderById = new Map();
let flatBookmarks = [];
let expandedFolders = new Set(['1', '2']);
let selectedFolderId = 'all';
let bookmarksView = 'grid';
let bookmarksSort = 'order';
let draggedBookmarkId = null;

const CURATED_DOMAIN_ICONS = {
  'github.com': '<svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true"><path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.04-.01-1.88-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.36 9.36 0 0 1 12 6.84c.85 0 1.71.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.25C22 6.59 17.52 2 12 2z"/></svg>',
  'youtube.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4.5" fill="#FF0033"/><polygon points="10,8.8 16,12 10,15.2" fill="#FFFFFF"/></svg>',
  'mail.google.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M3 6.5v11c0 .83.67 1.5 1.5 1.5H7V10.5L3 7.5z"/><path fill="#34A853" d="M21 6.5v11c0 .83-.67 1.5-1.5 1.5H17V10.5l4-3z"/><path fill="#FBBC05" d="M17 10.5V5.6l-5 3.7-5-3.7v4.9l5 3.7 5-3.7z"/><path fill="#EA4335" d="M3 6.5c0-.94 1.07-1.48 1.83-.92L12 10.8l7.17-5.22c.76-.56 1.83-.02 1.83.92v1.2l-9 6.6-9-6.6v-1.2z"/></svg>',
  'chatgpt.com': '<svg viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5a4.2 4.2 0 0 1 3.7 2.2 4.2 4.2 0 0 1 5.1 4.2 4.2 4.2 0 0 1-.8 5.4 4.2 4.2 0 0 1-3.6 6.2 4.2 4.2 0 0 1-5.8-1.4 4.2 4.2 0 0 1-5.8-3.8 4.2 4.2 0 0 1 .4-5.7 4.2 4.2 0 0 1 3.5-6.1A4.2 4.2 0 0 1 12 2.5z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  'openai.com': '<svg viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5a4.2 4.2 0 0 1 3.7 2.2 4.2 4.2 0 0 1 5.1 4.2 4.2 4.2 0 0 1-.8 5.4 4.2 4.2 0 0 1-3.6 6.2 4.2 4.2 0 0 1-5.8-1.4 4.2 4.2 0 0 1-5.8-3.8 4.2 4.2 0 0 1 .4-5.7 4.2 4.2 0 0 1 3.5-6.1A4.2 4.2 0 0 1 12 2.5z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  'claude.ai': '<svg viewBox="0 0 24 24" fill="none" stroke="#D97757" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M5.6 5.6l12.8 12.8M3 12h18M5.6 18.4 18.4 5.6"/></svg>',
  'developer.mozilla.org': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="4" fill="#1E293B" stroke="#60A5FA" stroke-width="1.4"/><path fill="#93C5FD" d="M6.5 16.5V7.8h2l2.1 5 2.1-5h2v8.7h-1.8v-5.3l-1.7 4h-1.2l-1.7-4v5.3H6.5zm10.1 0V7.8h1.8v8.7h-1.8z"/></svg>',
  'wallhaven.cc': '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="whg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#818CF8"/></linearGradient></defs><rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="url(#whg)"/><path fill="#0F172A" fill-opacity="0.82" d="M5.5 16.8 10 11l3 3.6 2.2-2.4 3.3 4.6H5.5z"/><circle cx="15.8" cy="8.2" r="1.6" fill="#FFFFFF"/></svg>',
  'reddit.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FF4500"/><path fill="#FFFFFF" d="M17.5 12c0-.8-.7-1.4-1.5-1.4-.4 0-.8.2-1 .4-1-.7-2.4-1.1-3.9-1.2l.7-3.1 2.2.5a1 1 0 1 0 .2-.9l-2.6-.6c-.3-.1-.5.1-.6.4l-.8 3.6c-1.5.1-2.9.5-3.9 1.2-.3-.3-.6-.4-1-.4-.8 0-1.5.6-1.5 1.4 0 .6.3 1.1.8 1.3-.1.3-.1.6-.1.9 0 2.4 2.8 4.4 6.2 4.4s6.2-2 6.2-4.4c0-.3 0-.6-.1-.9.5-.2.8-.7.8-1.3zm-8.4 1.3a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm4.8 2.6c-.7.7-1.9.8-2.9.8s-2.2-.1-2.9-.8a.4.4 0 0 1 .6-.6c.5.5 1.4.6 2.3.6.9 0 1.8-.1 2.3-.6a.4.4 0 0 1 .6.6zm-.1-2.6a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg>',
  'x.com': '<svg viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M17.8 3.5h2.9l-6.3 7.2L21.8 20.5h-5.8l-4.5-6-5.2 6H3.4l6.7-7.7L3 3.5h6l4.1 5.5 4.7-5.5zm-1 15.3h1.6L8.2 5.1H6.5l10.3 13.7z"/></svg>',
  'twitter.com': '<svg viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M17.8 3.5h2.9l-6.3 7.2L21.8 20.5h-5.8l-4.5-6-5.2 6H3.4l6.7-7.7L3 3.5h6l4.1 5.5 4.7-5.5zm-1 15.3h1.6L8.2 5.1H6.5l10.3 13.7z"/></svg>',
  'figma.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#F24E1E" d="M8.5 3h3.5v6H8.5a3 3 0 0 1 0-6z"/><path fill="#FF7262" d="M12 3h3.5a3 3 0 0 1 0 6H12V3z"/><path fill="#A259FF" d="M8.5 9H12v6H8.5a3 3 0 0 1 0-6z"/><path fill="#1ABCFE" d="M15 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/><path fill="#0ACF83" d="M8.5 15H12v3a3 3 0 0 1-3.5 0 3 3 0 0 1 0-3z"/></svg>',
  'notion.so': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3.5" fill="#FFFFFF"/><path fill="#111827" d="M7.8 7.5h2.4l4.1 6.3V7.5h2v9h-2.3l-4.2-6.5v6.5h-2v-9z"/></svg>',
  'linear.app': '<svg viewBox="0 0 24 24" fill="none" stroke="#818CF8" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.5 15.5 15.5 5.5M8 18.5 18.5 8M11.5 20 20 11.5"/></svg>',
  'spotify.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1DB954"/><path fill="none" stroke="#0B0E14" stroke-width="1.9" stroke-linecap="round" d="M7.2 9.8c3.4-.9 7-.7 9.9.6M7.9 12.8c2.8-.7 5.8-.5 8.2.6M8.7 15.6c2.1-.5 4.4-.4 6.2.5"/></svg>',
  'discord.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#5865F2" d="M19.5 5.8A16 16 0 0 0 15.6 4.6l-.4.8a14.4 14.4 0 0 0-6.4 0l-.4-.8a16 16 0 0 0-3.9 1.2C2 9.5 1.3 13.1 1.6 16.7a16.4 16.4 0 0 0 4.8 2.4l.9-1.5c-.6-.2-1.2-.5-1.7-.8l.4-.3a11.7 11.7 0 0 0 12 0l.4.3c-.5.3-1.1.6-1.7.8l.9 1.5a16.4 16.4 0 0 0 4.8-2.4c.4-4.1-.6-7.7-2.9-10.9z"/><circle cx="9.2" cy="13.2" r="1.4" fill="#FFFFFF"/><circle cx="14.8" cy="13.2" r="1.4" fill="#FFFFFF"/></svg>',
  'twitch.tv': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#9146FF" d="M4 3h16v11l-4 4h-3l-2.5 2.5V18H6V6L4 3zm3 2v10h4v2l2-2h3.5l1.5-1.5V5H7zm4 2.5h1.8v4.5H11V7.5zm4 0h1.8v4.5H15V7.5z"/></svg>',
  'vercel.com': '<svg viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><polygon points="12,4 21,19.5 3,19.5"/></svg>',
  'stackoverflow.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#94A3B8" d="M5 14.5h2v4.5h10v-4.5h2V21H5v-6.5z"/><path fill="#F48024" d="M8.5 16h7v1.8h-7V16zm.3-3.1 6.8 1.4.4-1.8-6.8-1.4-.4 1.8zm1-3.2 6.3 2.9.8-1.6-6.3-2.9-.8 1.6zm2-3.1 5.3 4.4 1.1-1.4-5.3-4.4-1.1 1.4zm3.2-2.6 4.1 5.5 1.4-1.1L16.4 3 15 4z"/></svg>',
  'google.com': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.23c0-.72-.06-1.42-.19-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.09v2.57h3.3c1.93-1.78 3.04-4.4 3.04-7.53z"/><path fill="#34A853" d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.57c-.91.61-2.08.97-3.45.97-2.66 0-4.91-1.79-5.71-4.2H2.88v2.65A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.29 13.74a5.98 5.98 0 0 1 0-3.48V7.61H2.88a10 10 0 0 0 0 8.78l3.41-2.65z"/><path fill="#EA4335" d="M12 6.06c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 3 14.74 2 12 2A10 10 0 0 0 2.88 7.61l3.41 2.65c.8-2.41 3.05-4.2 5.71-4.2z"/></svg>',
  'perplexity.ai': '<svg viewBox="0 0 24 24" fill="none" stroke="#22D3EE" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20"/><path d="M4.5 7.5 12 12l7.5-4.5"/><path d="M4.5 16.5 12 12l7.5 4.5"/><path d="M6.5 3.5v4h4"/><path d="M17.5 3.5v4h-4"/><path d="M6.5 20.5v-4h4"/><path d="M17.5 20.5v-4h-4"/></svg>'
};

const domainTemplateCache = new Map();

function getCuratedDomainSvg(url, svgClass) {
  const host = getDomainLabel(url).toLowerCase();
  let key = '';
  if (CURATED_DOMAIN_ICONS[host]) {
    key = host;
  } else {
    const parts = host.split('.');
    if (parts.length > 2) {
      const rootDomain = parts.slice(-2).join('.');
      if (CURATED_DOMAIN_ICONS[rootDomain]) key = rootDomain;
    }
  }
  if (!key) return null;

  let tpl = domainTemplateCache.get(key);
  if (!tpl) {
    tpl = document.createElement('template');
    tpl.innerHTML = CURATED_DOMAIN_ICONS[key];
    domainTemplateCache.set(key, tpl);
  }
  const el = tpl.content.firstElementChild.cloneNode(true);
  el.setAttribute('class', svgClass);
  return el;
}

const SVG_SOURCES = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
  newtab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  folder: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>'
};

const svgTemplateCache = new Map();

function cloneSvg(name) {
  let tpl = svgTemplateCache.get(name);
  if (!tpl) {
    tpl = document.createElement('template');
    tpl.innerHTML = SVG_SOURCES[name];
    svgTemplateCache.set(name, tpl);
  }
  return tpl.content.firstElementChild.cloneNode(true);
}

const PAGE_BATCH_SIZE = 48;

let armedDeleteId = null;
let armedDeleteTimer = null;
let armedFolderDeleteId = null;
let armedFolderDeleteTimer = null;
let openAllArmed = false;
let openAllTimer = null;
let searchDebounceTimer = null;
let crudState = null;

let currentRenderItems = [];
let renderedCount = 0;
let listObserver = null;
let loadSentinel = null;

const dom = {};

export function normalizeSafeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getDomainLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function isHttpUrl(url) {
  return /^https?:\/\//i.test(String(url || '').trim());
}

function getFaviconUrl(pageUrl) {
  if (!isHttpUrl(pageUrl)) {
    return '';
  }
  if (
    typeof chrome !== 'undefined' &&
    chrome.runtime &&
    typeof chrome.runtime.getURL === 'function'
  ) {
    return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=64`);
  }
  return '';
}

function getAvatarStyle(title, url) {
  const seedText = (title || url || 'A').trim();
  let hash = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  const color = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
  let letter = seedText.charAt(0).toUpperCase();
  if (!/[A-Z0-9]/.test(letter)) {
    letter = getDomainLabel(url).charAt(0).toUpperCase() || 'A';
  }
  return { color, letter };
}

function createIconNode(url, title, imgClass) {
  const wrap = document.createDocumentFragment();
  const brandClass = imgClass === 'dock-favicon' ? 'dock-brand-svg' : 'bm-brand-svg';
  const curated = getCuratedDomainSvg(url, brandClass);
  if (curated) {
    wrap.appendChild(curated);
    return wrap;
  }

  const faviconUrl = getFaviconUrl(url);
  const { color, letter } = getAvatarStyle(title, url);

  const fallback = document.createElement('span');
  fallback.className = 'letter-avatar';
  fallback.style.backgroundColor = color;
  fallback.textContent = letter;

  if (!faviconUrl) {
    wrap.appendChild(fallback);
    return wrap;
  }

  const img = document.createElement('img');
  img.className = imgClass;
  img.alt = '';
  img.loading = 'lazy';
  fallback.hidden = true;

  img.addEventListener('error', () => {
    img.hidden = true;
    fallback.hidden = false;
  });

  img.src = faviconUrl;
  wrap.appendChild(img);
  wrap.appendChild(fallback);
  return wrap;
}

/* ---------------- Quick Dock + Liquid Magnification ---------------- */

function resetDockMagnification() {
  if (!dom.dockList) return;
  dom.dockList.querySelectorAll('.dock-item').forEach((item) => {
    item.style.setProperty('--dock-scale', '1');
    item.style.setProperty('--dock-lift', '0px');
  });
}

function initDockMagnification() {
  if (!dom.quickDock) return;
  let rafId = null;
  let lastClientX = 0;

  const updateWave = () => {
    rafId = null;
    if (draggingId || !dom.dockList) {
      resetDockMagnification();
      return;
    }

    const items = Array.from(dom.dockList.querySelectorAll('.dock-item'));
    // Batch all layout reads before style writes to avoid forced synchronous reflow
    const metrics = items.map((item) => {
      const rect = item.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const dist = Math.abs(lastClientX - centerX);
      const factor = Math.exp(-(dist * dist) / (2 * 64 * 64));
      return {
        item,
        scale: (1 + 0.32 * factor).toFixed(3),
        lift: (-9 * factor).toFixed(2)
      };
    });

    for (let i = 0; i < metrics.length; i += 1) {
      const { item, scale, lift } = metrics[i];
      item.style.setProperty('--dock-scale', scale);
      item.style.setProperty('--dock-lift', `${lift}px`);
    }
  };

  dom.quickDock.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    lastClientX = event.clientX;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(updateWave);
    }
  });

  dom.quickDock.addEventListener('pointerleave', () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    resetDockMagnification();
  });
}

function isUrlInDock(url) {
  const norm = normalizeSafeUrl(url);
  if (!norm) return false;
  return dockItems.some((d) => normalizeSafeUrl(d.url) === norm);
}

async function toggleBookmarkInDock(bm) {
  const norm = normalizeSafeUrl(bm.url);
  if (!norm) return;

  const existingIdx = dockItems.findIndex((d) => normalizeSafeUrl(d.url) === norm);
  if (existingIdx !== -1) {
    dockItems.splice(existingIdx, 1);
    showToast('Removed from Quick Dock');
  } else {
    dockItems.push({
      id: `dock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(bm.title || getDomainLabel(norm)).slice(0, 24),
      url: norm
    });
    showToast('Pinned to Quick Dock');
  }

  renderDock();
  await saveDockItems(dockItems);
  renderSidebarFolders();
  renderBookmarksMain();
}

function renderDock() {
  if (!dom.dockList) return;
  dom.dockList.innerHTML = '';

  dockItems.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'dock-item';
    li.draggable = true;
    li.dataset.id = item.id;

    const link = document.createElement('a');
    link.className = 'dock-link';
    link.href = item.url;
    link.draggable = false;
    link.ariaLabel = item.title;
    link.appendChild(createIconNode(item.url, item.title, 'dock-favicon'));

    const tooltip = document.createElement('span');
    tooltip.className = 'dock-tooltip';
    tooltip.textContent = item.title;

    const editBtn = document.createElement('button');
    editBtn.className = 'dock-edit-btn';
    editBtn.type = 'button';
    editBtn.title = `Edit ${item.title}`;
    editBtn.setAttribute('aria-label', `Edit ${item.title}`);
    editBtn.appendChild(cloneSvg('edit'));

    editBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openDockModal(item);
    });

    li.addEventListener('dragstart', (event) => {
      draggingId = item.id;
      resetDockMagnification();
      li.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', item.id);
      }
    });

    li.addEventListener('dragover', (event) => {
      if (!draggingId || draggingId === item.id) return;
      event.preventDefault();
      li.classList.add('is-drop-target');
    });

    li.addEventListener('dragleave', () => {
      li.classList.remove('is-drop-target');
    });

    li.addEventListener('drop', async (event) => {
      event.preventDefault();
      li.classList.remove('is-drop-target');
      if (!draggingId || draggingId === item.id) return;

      const fromIdx = dockItems.findIndex((d) => d.id === draggingId);
      const toIdx = dockItems.findIndex((d) => d.id === item.id);
      if (fromIdx === -1 || toIdx === -1) return;

      const [moved] = dockItems.splice(fromIdx, 1);
      dockItems.splice(toIdx, 0, moved);
      renderDock();
      await saveDockItems(dockItems);
    });

    li.addEventListener('dragend', () => {
      draggingId = null;
      li.classList.remove('is-dragging');
      dom.dockList.querySelectorAll('.is-drop-target').forEach((el) => {
        el.classList.remove('is-drop-target');
      });
    });

    li.appendChild(link);
    li.appendChild(tooltip);
    li.appendChild(editBtn);
    dom.dockList.appendChild(li);
  });
}

function openDockModal(existingItem = null) {
  if (!dom.dockModal || !overlayCtrl) return;

  editingDockId = existingItem ? existingItem.id : null;
  dom.dockModalTitle.textContent = existingItem ? 'Edit Shortcut' : 'Add Shortcut';
  dom.dockTitleInput.value = existingItem ? existingItem.title : '';
  dom.dockUrlInput.value = existingItem ? existingItem.url : '';
  dom.dockDeleteBtn.hidden = !existingItem;

  overlayCtrl.openModal('dock-modal');
  window.setTimeout(() => dom.dockTitleInput.focus(), 60);
}

function bindDockModal() {
  if (!dom.dockModalForm) return;

  dom.dockAddBtn?.addEventListener('click', () => openDockModal(null));
  document.getElementById('dock-modal-close')?.addEventListener('click', () => {
    overlayCtrl?.closeAll();
  });
  document.getElementById('dock-modal-cancel')?.addEventListener('click', () => {
    overlayCtrl?.closeAll();
  });

  dom.dockModalForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = dom.dockTitleInput.value.trim();
    const normalizedUrl = normalizeSafeUrl(dom.dockUrlInput.value);

    if (!title || !normalizedUrl) {
      showToast('Enter a valid name and http/https URL');
      return;
    }

    if (editingDockId) {
      const idx = dockItems.findIndex((d) => d.id === editingDockId);
      if (idx !== -1) {
        dockItems[idx] = { ...dockItems[idx], title, url: normalizedUrl };
      }
      showToast('Shortcut updated');
    } else {
      dockItems.push({
        id: `dock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        url: normalizedUrl
      });
      showToast('Shortcut added');
    }

    renderDock();
  await saveDockItems(dockItems);
  renderSidebarFolders();
  if (!dom.bookmarksHub?.hidden) renderBookmarksMain();
  overlayCtrl?.closeAll();
});

  dom.dockDeleteBtn?.addEventListener('click', async () => {
    if (!editingDockId) return;
    dockItems = dockItems.filter((d) => d.id !== editingDockId);
    renderDock();
    await saveDockItems(dockItems);
    renderSidebarFolders();
    if (!dom.bookmarksHub?.hidden) renderBookmarksMain();
    overlayCtrl?.closeAll();
    showToast('Shortcut removed');
  });
}

/* ---------------- visionOS Split-Pane Bookmarks Hub ---------------- */

const hasChromeBookmarks = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.bookmarks && chrome.bookmarks.getTree);

function indexBookmarkTree(nodes, pathParts = []) {
  for (const node of nodes) {
    if (node.url) {
      flatBookmarks.push({
        id: node.id,
        parentId: node.parentId || '1',
        title: node.title || getDomainLabel(node.url),
        url: node.url,
        path: pathParts.join(' / ')
      });
    } else if (Array.isArray(node.children)) {
      const nextParts = node.title ? [...pathParts, node.title] : pathParts;
      folderById.set(node.id, {
        node,
        title: node.title || 'Folder',
        path: nextParts.join(' / '),
        parentId: node.parentId || '0'
      });
      indexBookmarkTree(node.children, nextParts);
    }
  }
}

function countDescendantLinks(node) {
  if (node.url) return 1;
  if (!Array.isArray(node.children)) return 0;
  return node.children.reduce((sum, child) => sum + countDescendantLinks(child), 0);
}

function collectFolderLinks(folderNode, pathPrefix = '') {
  const items = [];
  if (!folderNode || !Array.isArray(folderNode.children)) return items;

  for (const child of folderNode.children) {
    if (child.url) {
      items.push({
        id: child.id,
        parentId: child.parentId || folderNode.id,
        title: child.title || getDomainLabel(child.url),
        url: child.url,
        path: pathPrefix || folderNode.title || ''
      });
    } else if (Array.isArray(child.children)) {
      const subPath = pathPrefix ? `${pathPrefix} / ${child.title}` : child.title;
      items.push(...collectFolderLinks(child, subPath));
    }
  }
  return items;
}

function getPinnedLibraryItems() {
  const seenUrls = new Set();
  const matched = [];
  for (const bm of flatBookmarks) {
    const norm = normalizeSafeUrl(bm.url);
    if (norm && isUrlInDock(norm) && !seenUrls.has(norm)) {
      seenUrls.add(norm);
      matched.push(bm);
    }
  }
  for (const d of dockItems) {
    const norm = normalizeSafeUrl(d.url);
    if (norm && !seenUrls.has(norm)) {
      seenUrls.add(norm);
      matched.push({
        id: d.id,
        parentId: '',
        title: d.title,
        url: norm,
        path: 'Quick Dock',
        isStandaloneDock: true
      });
    }
  }
  return matched;
}

function renderSidebarFolders() {
  if (!dom.folderTree) return;
  dom.folderTree.innerHTML = '';

  if (dom.allBtn) {
    dom.allBtn.classList.toggle('is-active', selectedFolderId === 'all');
  }
  if (dom.allCount) {
    dom.allCount.textContent = String(flatBookmarks.length);
  }
  if (dom.pinnedBtn) {
    dom.pinnedBtn.classList.toggle('is-active', selectedFolderId === 'pinned');
  }
  if (dom.pinnedCount) {
    dom.pinnedCount.textContent = String(getPinnedLibraryItems().length);
  }

  const buildFolderPill = (folderNode) => {
    const header = document.createElement('div');
    header.className = 'bm-folder-header';

    if (hasChromeBookmarks()) {
      header.addEventListener('dragover', (event) => {
        if (!draggedBookmarkId) return;
        event.preventDefault();
        header.classList.add('is-drop-target');
      });
      header.addEventListener('dragleave', () => {
        header.classList.remove('is-drop-target');
      });
      header.addEventListener('drop', async (event) => {
        event.preventDefault();
        header.classList.remove('is-drop-target');
        const bmId = draggedBookmarkId;
        draggedBookmarkId = null;
        if (!bmId) return;
        try {
          await chrome.bookmarks.move(bmId, { parentId: folderNode.id });
          showToast(`Moved to ${folderNode.title || 'Folder'}`);
          await refreshChromeBookmarks();
        } catch {
          showToast('Could not move bookmark');
        }
      });
    }

    const isSelected = selectedFolderId === folderNode.id;
    const navBtn = document.createElement('button');
    navBtn.className = `bm-nav-btn${isSelected ? ' is-active' : ''}`;
    navBtn.type = 'button';
    navBtn.appendChild(cloneSvg('folder'));

    const label = document.createElement('span');
    label.className = 'bm-folder-label';
    label.textContent = folderNode.title || 'Folder';
    navBtn.appendChild(label);

    const count = document.createElement('span');
    count.className = 'bm-folder-count';
    count.textContent = String(countDescendantLinks(folderNode));
    navBtn.appendChild(count);

    navBtn.addEventListener('click', () => {
      selectedFolderId = folderNode.id;
      renderSidebarFolders();
      renderBookmarksMain();
    });

    header.appendChild(navBtn);

    const isSystemRoot = folderNode.id === '1' || folderNode.id === '2' || folderNode.id === '3';
    if (hasChromeBookmarks() && !isSystemRoot) {
      const fActions = document.createElement('div');
      fActions.className = 'bm-folder-actions';

      const renameBtn = document.createElement('button');
      renameBtn.className = 'icon-btn bm-folder-act-btn';
      renameBtn.type = 'button';
      renameBtn.title = 'Rename folder';
      renameBtn.setAttribute('aria-label', `Rename ${folderNode.title}`);
      renameBtn.appendChild(cloneSvg('edit'));
      renameBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        openBookmarkCrudModal('rename-folder', folderNode);
      });

      const isFolderArmed = armedFolderDeleteId === folderNode.id;
      const delFolderBtn = document.createElement('button');
      delFolderBtn.className = `icon-btn bm-folder-act-btn${isFolderArmed ? ' is-armed' : ''}`;
      delFolderBtn.type = 'button';
      delFolderBtn.title = isFolderArmed ? 'Click again to delete folder' : 'Delete folder';
      delFolderBtn.setAttribute('aria-label', delFolderBtn.title);
      delFolderBtn.appendChild(cloneSvg('trash'));
      delFolderBtn.addEventListener('click', async (event) => {
        event.stopPropagation();
        await handleTwoClickFolderDelete(folderNode);
      });

      fActions.appendChild(renameBtn);
      fActions.appendChild(delFolderBtn);
      header.appendChild(fActions);
    }

    return header;
  };

  const appendFlatFolders = (nodes) => {
    nodes.forEach((node) => {
      if (!Array.isArray(node.children)) return;
      const childFolders = node.children.filter((c) => Array.isArray(c.children));
      const linkCount = countDescendantLinks(node);
      const isSystemRoot = node.id === '1' || node.id === '2' || node.id === '3';
      if (node.title && (!isSystemRoot || linkCount > 0 || childFolders.length > 0)) {
        dom.folderTree.appendChild(buildFolderPill(node));
      }
      if (childFolders.length > 0) {
        appendFlatFolders(childFolders);
      }
    });
  };

  appendFlatFolders(rawTreeRoots);
}

function applyBookmarkSort(items) {
  if (bookmarksSort === 'alpha') {
    return [...items].sort((a, b) => a.title.localeCompare(b.title));
  }
  if (bookmarksSort === 'domain') {
    return [...items].sort((a, b) => getDomainLabel(a.url).localeCompare(getDomainLabel(b.url)));
  }
  return items;
}

function getCurrentBookmarkSelection() {
  const query = (dom.bookmarksSearch?.value || '').trim().toLowerCase();
  if (dom.searchClearBtn) {
    dom.searchClearBtn.hidden = query.length === 0;
  }

  let sourceList = [];
  let breadcrumb = 'All Bookmarks';
  let childFolders = [];

  if (selectedFolderId === 'pinned') {
    breadcrumb = 'Quick Dock Shortcuts';
    sourceList = getPinnedLibraryItems();
  } else if (selectedFolderId !== 'all' && folderById.has(selectedFolderId)) {
    const info = folderById.get(selectedFolderId);
    breadcrumb = info.path || info.title;
    sourceList = collectFolderLinks(info.node, info.title);
    childFolders = (info.node.children || []).filter((c) => Array.isArray(c.children));
  } else {
    selectedFolderId = 'all';
    sourceList = flatBookmarks;
  }

  if (query) {
    const base = selectedFolderId === 'all' ? flatBookmarks : sourceList;
    const filtered = base.filter(
      (b) =>
        b.title.toLowerCase().includes(query) ||
        b.url.toLowerCase().includes(query) ||
        (b.path || '').toLowerCase().includes(query)
    );
    return {
      items: applyBookmarkSort(filtered),
      childFolders: [],
      breadcrumb: `${breadcrumb} · Search "${dom.bookmarksSearch.value.trim()}"`
    };
  }

  return { items: applyBookmarkSort(sourceList), childFolders, breadcrumb };
}

function getSafeHref(url) {
  return isHttpUrl(url) ? url : '#';
}

function buildActionButtons(bm) {
  const actions = document.createElement('div');
  actions.className = 'bm-card-actions';

  const safeHref = getSafeHref(bm.url);
  const pinned = isUrlInDock(bm.url);
  const pinBtn = document.createElement('button');
  pinBtn.className = `icon-btn bm-action-btn${pinned ? ' is-pinned' : ''}`;
  pinBtn.type = 'button';
  pinBtn.hidden = safeHref === '#';
  pinBtn.title = pinned ? 'Pinned to Quick Dock (click to unpin)' : 'Pin to Quick Dock';
  pinBtn.setAttribute('aria-label', pinBtn.title);
  pinBtn.appendChild(cloneSvg('pin'));
  pinBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleBookmarkInDock(bm);
  });

  const newTabLink = document.createElement('a');
  newTabLink.className = 'icon-btn bm-action-btn';
  newTabLink.href = safeHref;
  newTabLink.hidden = safeHref === '#';
  newTabLink.target = '_blank';
  newTabLink.rel = 'noopener noreferrer';
  newTabLink.title = 'Open in new tab';
  newTabLink.setAttribute('aria-label', `Open ${bm.title} in new tab`);
  newTabLink.appendChild(cloneSvg('newtab'));

  actions.appendChild(pinBtn);
  actions.appendChild(newTabLink);

  if (hasChromeBookmarks() && !bm.isStandaloneDock) {
    const editBtn = document.createElement('button');
    editBtn.className = 'icon-btn bm-action-btn';
    editBtn.type = 'button';
    editBtn.title = 'Edit bookmark';
    editBtn.setAttribute('aria-label', `Edit ${bm.title}`);
    editBtn.appendChild(cloneSvg('edit'));
    editBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openBookmarkCrudModal('edit-bookmark', bm);
    });

    const isArmed = armedDeleteId === bm.id;
    const delBtn = document.createElement('button');
    delBtn.className = `icon-btn bm-action-btn${isArmed ? ' is-armed' : ''}`;
    delBtn.type = 'button';
    delBtn.title = isArmed ? 'Click again to confirm delete' : 'Delete bookmark';
    delBtn.setAttribute('aria-label', delBtn.title);
    delBtn.appendChild(cloneSvg('trash'));
    delBtn.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      await handleTwoClickDelete(bm);
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
  }

  return actions;
}

async function handleTwoClickFolderDelete(folderNode) {
  if (armedFolderDeleteId !== folderNode.id) {
    armedFolderDeleteId = folderNode.id;
    if (armedFolderDeleteTimer) window.clearTimeout(armedFolderDeleteTimer);
    armedFolderDeleteTimer = window.setTimeout(() => {
      armedFolderDeleteId = null;
      renderSidebarFolders();
    }, 3500);
    renderSidebarFolders();
    showToast('Click trash again to delete folder and contents', 2200);
    return;
  }

  if (armedFolderDeleteTimer) window.clearTimeout(armedFolderDeleteTimer);
  armedFolderDeleteId = null;

  try {
    await chrome.bookmarks.removeTree(folderNode.id);
    if (selectedFolderId === folderNode.id) {
      selectedFolderId = 'all';
    }
    showToast('Folder deleted');
    await refreshChromeBookmarks();
  } catch {
    showToast('Could not delete folder');
  }
}

async function handleTwoClickDelete(bm) {
  if (armedDeleteId !== bm.id) {
    armedDeleteId = bm.id;
    if (armedDeleteTimer) window.clearTimeout(armedDeleteTimer);
    armedDeleteTimer = window.setTimeout(() => {
      armedDeleteId = null;
      renderBookmarksMain();
    }, 3500);
    renderBookmarksMain();
    showToast('Click trash again to delete bookmark', 2000);
    return;
  }

  if (armedDeleteTimer) window.clearTimeout(armedDeleteTimer);
  armedDeleteId = null;

  try {
    await chrome.bookmarks.remove(bm.id);
    showToast('Bookmark deleted');
    await refreshChromeBookmarks();
  } catch {
    showToast('Could not delete bookmark');
  }
}

function buildBookmarkCard(bm) {
  const pinned = isUrlInDock(bm.url);
  const card = document.createElement('article');
  card.className = `bm-card${armedDeleteId === bm.id ? ' has-armed' : ''}`;

  if (hasChromeBookmarks() && !bm.isStandaloneDock) {
    card.draggable = true;
    card.addEventListener('dragstart', (event) => {
      draggedBookmarkId = bm.id;
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', bm.id);
      }
    });
    card.addEventListener('dragend', () => {
      draggedBookmarkId = null;
      dom.folderTree?.querySelectorAll('.is-drop-target').forEach((el) => {
        el.classList.remove('is-drop-target');
      });
    });
  }

  const iconWrap = document.createElement('div');
  iconWrap.className = 'bm-card-icon-wrap';
  iconWrap.appendChild(createIconNode(bm.url, bm.title, 'bm-link-icon'));

  const link = document.createElement('a');
  link.className = 'bm-card-link';
  link.href = getSafeHref(bm.url);
  link.title = bm.url;
  if (link.getAttribute('href') === '#') {
    link.addEventListener('click', (event) => event.preventDefault());
  }

  const title = document.createElement('span');
  title.className = 'bm-card-title';
  title.textContent = bm.title;

  const metaRow = document.createElement('div');
  metaRow.className = 'bm-card-meta-row';

  if (pinned) {
    const dot = document.createElement('span');
    dot.className = 'bm-dock-dot';
    dot.title = 'Pinned to Quick Dock';
    metaRow.appendChild(dot);
  }

  const domain = document.createElement('span');
  domain.className = 'bm-card-domain';
  domain.textContent = getDomainLabel(bm.url);
  metaRow.appendChild(domain);

  if (bm.path && (selectedFolderId === 'all' || selectedFolderId === 'pinned')) {
    const shortFolder = bm.path.split(' / ').pop() || '';
    const isGenericRoot = /^(bookmarks bar|favorites bar|favourites bar|other bookmarks|other favourites|mobile bookmarks)$/i.test(
      shortFolder
    );
    if (shortFolder && !isGenericRoot) {
      const folderTag = document.createElement('span');
      folderTag.className = 'bm-folder-tag';
      folderTag.textContent = shortFolder;
      metaRow.appendChild(folderTag);
    }
  }

  link.appendChild(title);
  link.appendChild(metaRow);

  card.appendChild(iconWrap);
  card.appendChild(link);
  card.appendChild(buildActionButtons(bm));
  return card;
}

function buildBookmarkRow(bm) {
  const row = document.createElement('div');
  row.className = `bm-list-row${armedDeleteId === bm.id ? ' has-armed' : ''}`;

  const link = document.createElement('a');
  link.className = 'bm-list-link';
  link.href = getSafeHref(bm.url);
  link.title = bm.url;
  if (link.getAttribute('href') === '#') {
    link.addEventListener('click', (event) => event.preventDefault());
  }
  link.appendChild(createIconNode(bm.url, bm.title, 'bm-link-icon'));

  const meta = document.createElement('div');
  meta.className = 'bm-link-meta';

  const title = document.createElement('span');
  title.className = 'bm-link-title';
  title.textContent = bm.title;

  const path = document.createElement('span');
  path.className = 'bm-link-path';
  path.textContent = bm.path ? `${getDomainLabel(bm.url)} · ${bm.path}` : getDomainLabel(bm.url);

  meta.appendChild(title);
  meta.appendChild(path);
  link.appendChild(meta);

  row.appendChild(link);
  row.appendChild(buildActionButtons(bm));
  return row;
}

function appendBookmarkBatch() {
  if (!dom.itemsContainer || renderedCount >= currentRenderItems.length) return;

  const sliceEnd = Math.min(renderedCount + PAGE_BATCH_SIZE, currentRenderItems.length);
  const fragment = document.createDocumentFragment();
  for (let i = renderedCount; i < sliceEnd; i += 1) {
    const bm = currentRenderItems[i];
    fragment.appendChild(bookmarksView === 'list' ? buildBookmarkRow(bm) : buildBookmarkCard(bm));
  }
  dom.itemsContainer.appendChild(fragment);
  renderedCount = sliceEnd;

  if (loadSentinel) {
    loadSentinel.hidden = renderedCount >= currentRenderItems.length;
  }
}

function setupIncrementalScroll() {
  if (!dom.itemsScroll || !dom.itemsContainer) return;

  loadSentinel = document.createElement('div');
  loadSentinel.className = 'bm-scroll-sentinel';
  loadSentinel.hidden = true;
  dom.itemsScroll.appendChild(loadSentinel);

  if (typeof IntersectionObserver === 'function') {
    listObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          appendBookmarkBatch();
        }
      },
      { root: dom.itemsScroll, rootMargin: '160px 0px' }
    );
    listObserver.observe(loadSentinel);
  }

  dom.itemsScroll.addEventListener(
    'scroll',
    () => {
      if (
        renderedCount < currentRenderItems.length &&
        dom.itemsScroll.scrollTop + dom.itemsScroll.clientHeight >= dom.itemsScroll.scrollHeight - 200
      ) {
        appendBookmarkBatch();
      }
    },
    { passive: true }
  );
}

function renderSubfolderChips(childFolders) {
  if (!dom.subfoldersStrip) return;
  dom.subfoldersStrip.innerHTML = '';
  if (!Array.isArray(childFolders) || childFolders.length === 0) {
    dom.subfoldersStrip.hidden = true;
    return;
  }

  childFolders.forEach((folderNode) => {
    const chip = document.createElement('button');
    chip.className = 'bm-subfolder-chip';
    chip.type = 'button';
    chip.appendChild(cloneSvg('folder'));

    const name = document.createElement('span');
    name.textContent = folderNode.title || 'Folder';
    chip.appendChild(name);

    const cnt = document.createElement('span');
    cnt.className = 'bm-subfolder-count';
    cnt.textContent = String(countDescendantLinks(folderNode));
    chip.appendChild(cnt);

    chip.addEventListener('click', () => {
      selectedFolderId = folderNode.id;
      expandedFolders.add(folderNode.id);
      renderSidebarFolders();
      renderBookmarksMain();
    });

    dom.subfoldersStrip.appendChild(chip);
  });

  dom.subfoldersStrip.hidden = false;
}

function renderBookmarksMain() {
  if (!dom.itemsContainer) return;
  const { items, childFolders, breadcrumb } = getCurrentBookmarkSelection();

  if (dom.breadcrumb) dom.breadcrumb.textContent = breadcrumb;
  if (dom.countLabel) {
    dom.countLabel.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  }

  renderSubfolderChips(childFolders);
  dom.itemsContainer.className = bookmarksView === 'list' ? 'bm-items-list' : 'bm-items-grid';
  dom.itemsContainer.innerHTML = '';
  currentRenderItems = items;
  renderedCount = 0;

  if (items.length === 0) {
    if (loadSentinel) loadSentinel.hidden = true;
    const wrap = document.createElement('div');
    wrap.className = 'bm-empty-state';
    const empty = document.createElement('p');
    empty.className = 'bm-empty';
    empty.textContent = hasChromeBookmarks()
      ? (selectedFolderId === 'pinned' ? 'Nothing pinned to Quick Dock yet.' : 'No bookmarks in this view yet.')
      : 'Chrome Bookmarks API is available when loaded as an unpacked extension.';
    wrap.appendChild(empty);

    if (hasChromeBookmarks() && selectedFolderId !== 'pinned') {
      const addCta = document.createElement('button');
      addCta.className = 'glass-action-btn compact primary';
      addCta.type = 'button';
      addCta.textContent = '+ Add Bookmark';
      addCta.addEventListener('click', () => openBookmarkCrudModal('add-bookmark'));
      wrap.appendChild(addCta);
    }

    dom.itemsContainer.appendChild(wrap);
    return;
  }

  appendBookmarkBatch();
}

function updateViewToggleUI() {
  const isGrid = bookmarksView === 'grid';
  dom.viewGridBtn?.classList.toggle('is-active', isGrid);
  dom.viewGridBtn?.setAttribute('aria-pressed', String(isGrid));
  dom.viewListBtn?.classList.toggle('is-active', !isGrid);
  dom.viewListBtn?.setAttribute('aria-pressed', String(!isGrid));
}

function populateParentFolderSelect(selectedId) {
  if (!dom.crudParentSelect) return;
  dom.crudParentSelect.innerHTML = '';

  for (const [id, info] of folderById.entries()) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = info.path || info.title;
    if (id === selectedId) opt.selected = true;
    dom.crudParentSelect.appendChild(opt);
  }
}

function openBookmarkCrudModal(mode, item = null) {
  if (!hasChromeBookmarks()) {
    showToast('Load extension in Chrome to manage bookmarks');
    return;
  }

  crudState = { mode, item };
  const isFolder = mode === 'add-folder' || mode === 'rename-folder';
  const isRenameFolder = mode === 'rename-folder';
  dom.crudUrlWrap.hidden = isFolder;
  dom.crudUrlInput.required = !isFolder;
  dom.crudParentWrap.hidden = isRenameFolder;
  if (dom.crudPinWrap) dom.crudPinWrap.hidden = isFolder;

  const defaultParent =
    selectedFolderId !== 'all' && selectedFolderId !== 'pinned' && folderById.has(selectedFolderId)
      ? selectedFolderId
      : rawTreeRoots[0]?.id || '1';

  if (mode === 'add-bookmark') {
    dom.crudTitle.textContent = 'Add Bookmark';
    dom.crudNameInput.value = '';
    dom.crudUrlInput.value = '';
    if (dom.crudPinInput) dom.crudPinInput.checked = selectedFolderId === 'pinned';
    populateParentFolderSelect(defaultParent);
  } else if (mode === 'edit-bookmark' && item) {
    dom.crudTitle.textContent = 'Edit Bookmark';
    dom.crudNameInput.value = item.title || '';
    dom.crudUrlInput.value = item.url || '';
    if (dom.crudPinInput) dom.crudPinInput.checked = isUrlInDock(item.url);
    populateParentFolderSelect(item.parentId || defaultParent);
  } else if (mode === 'add-folder') {
    dom.crudTitle.textContent = 'New Bookmark Folder';
    dom.crudNameInput.value = '';
    dom.crudUrlInput.value = '';
    if (dom.crudPinInput) dom.crudPinInput.checked = false;
    populateParentFolderSelect(defaultParent);
  } else if (mode === 'rename-folder' && item) {
    dom.crudTitle.textContent = 'Rename Folder';
    dom.crudNameInput.value = item.title || '';
    dom.crudUrlInput.value = '';
    if (dom.crudPinInput) dom.crudPinInput.checked = false;
  }

  overlayCtrl?.openSubModal('bookmark-crud-modal');
  window.setTimeout(() => dom.crudNameInput?.focus(), 60);
}

function suggestTitleFromUrl(rawUrl) {
  const safe = normalizeSafeUrl(rawUrl);
  if (!safe) return '';
  const host = getDomainLabel(safe).split('.')[0] || '';
  if (!host) return '';
  return host.charAt(0).toUpperCase() + host.slice(1);
}

function bindBookmarkCrudModal() {
  document.getElementById('bm-crud-close')?.addEventListener('click', () => {
    overlayCtrl?.closeSubModal();
  });
  document.getElementById('bm-crud-cancel')?.addEventListener('click', () => {
    overlayCtrl?.closeSubModal();
  });

  dom.crudUrlInput?.addEventListener('blur', () => {
    if (!dom.crudNameInput || dom.crudNameInput.value.trim()) return;
    const suggestion = suggestTitleFromUrl(dom.crudUrlInput.value);
    if (suggestion) dom.crudNameInput.value = suggestion;
  });

  dom.crudForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!crudState || !hasChromeBookmarks()) return;

    const rawUrl = dom.crudUrlInput?.value || '';
    const autoName = crudState.mode.includes('bookmark') ? suggestTitleFromUrl(rawUrl) : '';
    const title = dom.crudNameInput.value.trim() || autoName;
    const parentId = dom.crudParentSelect.value || '1';
    if (!title) return;

    try {
      if (crudState.mode === 'add-folder') {
        const created = await chrome.bookmarks.create({ parentId, title });
        expandedFolders.add(parentId);
        selectedFolderId = created.id;
        showToast('Folder created');
      } else if (crudState.mode === 'rename-folder' && crudState.item) {
        await chrome.bookmarks.update(crudState.item.id, { title });
        showToast('Folder renamed');
      } else {
        const safeUrl = normalizeSafeUrl(rawUrl);
        if (!safeUrl) {
          showToast('Enter a valid http/https URL');
          return;
        }

        if (crudState.mode === 'add-bookmark') {
          await chrome.bookmarks.create({ parentId, title, url: safeUrl });
          showToast('Bookmark added');
        } else if (crudState.mode === 'edit-bookmark' && crudState.item) {
          await chrome.bookmarks.update(crudState.item.id, { title, url: safeUrl });
          if (parentId !== crudState.item.parentId) {
            await chrome.bookmarks.move(crudState.item.id, { parentId });
          }
          showToast('Bookmark updated');
        }

        const wantPinned = Boolean(dom.crudPinInput?.checked);
        const alreadyPinned = isUrlInDock(safeUrl);
        if (wantPinned && !alreadyPinned) {
          dockItems.push({
            id: `dock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            title: title.slice(0, 24),
            url: safeUrl
          });
          renderDock();
          await saveDockItems(dockItems);
        } else if (!wantPinned && alreadyPinned) {
          dockItems = dockItems.filter((d) => normalizeSafeUrl(d.url) !== safeUrl);
          renderDock();
          await saveDockItems(dockItems);
        }
      }

      overlayCtrl?.closeSubModal();
      await refreshChromeBookmarks();
    } catch {
      showToast('Failed to save Chrome bookmark');
    }
  });
}

let refreshSeq = 0;

export async function refreshChromeBookmarks() {
  const seq = ++refreshSeq;
  if (!hasChromeBookmarks()) {
    rawTreeRoots = [];
    folderById = new Map();
    flatBookmarks = [];
    renderSidebarFolders();
    renderBookmarksMain();
    return;
  }

  try {
    const tree = await chrome.bookmarks.getTree();
    if (seq !== refreshSeq) return;
    const root = Array.isArray(tree) && tree[0] ? tree[0] : null;
    rawTreeRoots = root && Array.isArray(root.children) ? root.children : [];
    folderById = new Map();
    flatBookmarks = [];
    indexBookmarkTree(rawTreeRoots);
    renderSidebarFolders();
    renderBookmarksMain();
  } catch {
    if (seq !== refreshSeq) return;
    rawTreeRoots = [];
    folderById = new Map();
    flatBookmarks = [];
    renderSidebarFolders();
    renderBookmarksMain();
  }
}

function bindBookmarksHub() {
  dom.bookmarksToggleBtn?.addEventListener('click', () => {
    overlayCtrl?.openDrawer('bookmarks-hub');
    window.setTimeout(() => dom.bookmarksSearch?.focus(), 80);
  });

  dom.allBtn?.addEventListener('click', () => {
    selectedFolderId = 'all';
    renderSidebarFolders();
    renderBookmarksMain();
  });

  dom.pinnedBtn?.addEventListener('click', () => {
    selectedFolderId = 'pinned';
    renderSidebarFolders();
    renderBookmarksMain();
  });

  dom.sortSelect?.addEventListener('change', () => {
    bookmarksSort = dom.sortSelect.value || 'order';
    renderBookmarksMain();
  });

  dom.bookmarksSearch?.addEventListener('input', () => {
    if (searchDebounceTimer) window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = window.setTimeout(() => {
      renderBookmarksMain();
    }, 60);
  });

  dom.bookmarksSearch?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && currentRenderItems.length > 0) {
      const topItem = currentRenderItems[0];
      if (isHttpUrl(topItem.url)) {
        event.preventDefault();
        window.location.assign(topItem.url);
      }
    }
  });

  dom.searchClearBtn?.addEventListener('click', () => {
    if (!dom.bookmarksSearch) return;
    dom.bookmarksSearch.value = '';
    renderBookmarksMain();
    dom.bookmarksSearch.focus();
  });

  const setView = async (mode) => {
    bookmarksView = mode === 'list' ? 'list' : 'grid';
    updateViewToggleUI();
    renderBookmarksMain();
    if (onSettingsPatchCb) {
      await onSettingsPatchCb({ bookmarksView });
    }
  };

  dom.viewGridBtn?.addEventListener('click', () => setView('grid'));
  dom.viewListBtn?.addEventListener('click', () => setView('list'));

  dom.addBookmarkBtn?.addEventListener('click', () => openBookmarkCrudModal('add-bookmark'));
  dom.newFolderBtn?.addEventListener('click', () => openBookmarkCrudModal('add-folder'));

  dom.openAllBtn?.addEventListener('click', () => {
    const { items } = getCurrentBookmarkSelection();
    if (items.length === 0) {
      showToast('No bookmarks to open');
      return;
    }

    if (items.length > 8 && !openAllArmed) {
      openAllArmed = true;
      dom.openAllBtn.querySelector('span').textContent = `Open ${items.length}?`;
      if (openAllTimer) window.clearTimeout(openAllTimer);
      openAllTimer = window.setTimeout(() => {
        openAllArmed = false;
        const label = dom.openAllBtn.querySelector('span');
        if (label) label.textContent = 'Open All';
      }, 3500);
      return;
    }

    if (openAllTimer) window.clearTimeout(openAllTimer);
    openAllArmed = false;
    const label = dom.openAllBtn.querySelector('span');
    if (label) label.textContent = 'Open All';

    items.forEach((bm) => {
      if (isHttpUrl(bm.url)) {
        window.open(bm.url, '_blank', 'noopener,noreferrer');
      }
    });
  });

  if (hasChromeBookmarks()) {
    const syncEvents = ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered'];
    syncEvents.forEach((evt) => {
      chrome.bookmarks[evt]?.addListener(() => {
        refreshChromeBookmarks();
      });
    });
  }
}

export function setDockVisibility(visible) {
  if (dom.dockWrap) {
    dom.dockWrap.hidden = !visible;
  }
}

export async function updateDockItemsFromBackup(items) {
  if (!Array.isArray(items)) return;
  dockItems = items
    .map((item, index) => {
      const safeUrl = normalizeSafeUrl(item?.url);
      if (!safeUrl) return null;
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `dock-${Date.now()}-${index}`,
        title: String(item.title || safeUrl).slice(0, 24),
        url: safeUrl
      };
    })
    .filter(Boolean);
  renderDock();
  await saveDockItems(dockItems);
}

export function getDockItems() {
  return [...dockItems];
}

export async function initBookmarks(initialDockItems, settings, overlayController, onSettingsPatch) {
  dockItems = Array.isArray(initialDockItems) ? [...initialDockItems] : [];
  appSettings = settings;
  bookmarksView = settings.bookmarksView === 'list' ? 'list' : 'grid';
  overlayCtrl = overlayController;
  onSettingsPatchCb = onSettingsPatch;

  dom.dockWrap = document.getElementById('quick-dock-wrap');
  dom.quickDock = document.getElementById('quick-dock');
  dom.dockList = document.getElementById('dock-list');
  dom.dockAddBtn = document.getElementById('dock-add-btn');
  dom.dockModal = document.getElementById('dock-modal');
  dom.dockModalTitle = document.getElementById('dock-modal-title');
  dom.dockModalForm = document.getElementById('dock-modal-form');
  dom.dockTitleInput = document.getElementById('dock-field-title');
  dom.dockUrlInput = document.getElementById('dock-field-url');
  dom.dockDeleteBtn = document.getElementById('dock-modal-delete');

  dom.bookmarksHub = document.getElementById('bookmarks-hub');
  dom.bookmarksToggleBtn = document.getElementById('bookmarks-toggle-btn');
  dom.bookmarksSearch = document.getElementById('bookmarks-search-input');
  dom.searchClearBtn = document.getElementById('bm-search-clear-btn');
  dom.viewGridBtn = document.getElementById('bm-view-grid-btn');
  dom.viewListBtn = document.getElementById('bm-view-list-btn');
  dom.allBtn = document.getElementById('bm-all-btn');
  dom.allCount = document.getElementById('bm-all-count');
  dom.pinnedBtn = document.getElementById('bm-pinned-btn');
  dom.pinnedCount = document.getElementById('bm-pinned-count');
  dom.sortSelect = document.getElementById('bm-sort-select');
  dom.subfoldersStrip = document.getElementById('bm-subfolders-strip');
  dom.folderTree = document.getElementById('bookmarks-folder-tree');
  dom.newFolderBtn = document.getElementById('bm-new-folder-btn');
  dom.breadcrumb = document.getElementById('bm-breadcrumb');
  dom.countLabel = document.getElementById('bm-count-label');
  dom.addBookmarkBtn = document.getElementById('bm-add-bookmark-btn');
  dom.openAllBtn = document.getElementById('bm-open-all-btn');
  dom.itemsContainer = document.getElementById('bookmarks-items-container');
  dom.itemsScroll = dom.itemsContainer?.parentElement || null;

  dom.crudTitle = document.getElementById('bm-crud-title');
  dom.crudForm = document.getElementById('bm-crud-form');
  dom.crudNameInput = document.getElementById('bm-crud-name');
  dom.crudUrlWrap = document.getElementById('bm-crud-url-wrap');
  dom.crudUrlInput = document.getElementById('bm-crud-url');
  dom.crudParentWrap = document.getElementById('bm-crud-parent-wrap');
  dom.crudParentSelect = document.getElementById('bm-crud-parent');
  dom.crudPinWrap = document.getElementById('bm-crud-pin-wrap');
  dom.crudPinInput = document.getElementById('bm-crud-pin');

  setDockVisibility(appSettings.showDock);
  updateViewToggleUI();
  renderDock();
  initDockMagnification();
  setupIncrementalScroll();
  bindDockModal();
  bindBookmarkCrudModal();
  bindBookmarksHub();
  // Index Chrome bookmarks tree in background so HUD reveals immediately
  void refreshChromeBookmarks();
}
