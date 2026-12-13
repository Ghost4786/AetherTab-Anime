import {
  localGet,
  localSet,
  saveTodos,
  saveNotes,
  showToast
} from './storage.js';

const SEARCH_ENGINES = {
  google: {
    name: 'Google',
    bang: '!g',
    buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.23c0-.72-.06-1.42-.19-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.09v2.57h3.3c1.93-1.78 3.04-4.4 3.04-7.53z"/><path fill="#34A853" d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.57c-.91.61-2.08.97-3.45.97-2.66 0-4.91-1.79-5.71-4.2H2.88v2.65A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.29 13.74a5.98 5.98 0 0 1 0-3.48V7.61H2.88a10 10 0 0 0 0 8.78l3.41-2.65z"/><path fill="#EA4335" d="M12 6.06c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 3 14.74 2 12 2A10 10 0 0 0 2.88 7.61l3.41 2.65c.8-2.41 3.05-4.2 5.71-4.2z"/></svg>'
  },
  duckduckgo: {
    name: 'DuckDuckGo',
    bang: '!d',
    buildUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#DE5833"/><path fill="#FFFFFF" d="M15.6 10.6c-.4-2.1-2-3.6-4.1-3.6-2.3 0-4.1 1.8-4.1 4.1 0 .6.1 1.2.4 1.7l-.9 3.6c-.1.4.2.8.6.8h4.8c2.6 0 4.6-1.8 4.6-4.4 0-.7-.1-1.3-.3-1.8.8-.1 1.4-.3 1.7-.7.2-.3-.1-.7-.5-.6-.7.2-1.5.5-2.2.9z"/><circle cx="10.8" cy="10.2" r="0.95" fill="#1E293B"/><path fill="#FBBF24" d="M14.3 11.9c1.2-.2 2.4.1 3.1.7.4.3.2.9-.3.9-.9.1-1.9 0-2.8-.4-.5-.2-.5-1 0-1.2z"/></svg>'
  },
  youtube: {
    name: 'YouTube',
    bang: '!y',
    buildUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4.5" fill="#FF0033"/><polygon points="10,8.8 16,12 10,15.2" fill="#FFFFFF"/></svg>'
  },
  github: {
    name: 'GitHub',
    bang: '!gh',
    buildUrl: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.04-.01-1.88-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.36 9.36 0 0 1 12 6.84c.85 0 1.71.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.25C22 6.59 17.52 2 12 2z"/></svg>'
  },
  perplexity: {
    name: 'Perplexity',
    bang: '!p',
    buildUrl: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="#22D3EE" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20"/><path d="M4.5 7.5 12 12l7.5-4.5"/><path d="M4.5 16.5 12 12l7.5 4.5"/><path d="M6.5 3.5v4h4"/><path d="M17.5 3.5v4h-4"/><path d="M6.5 20.5v-4h4"/><path d="M17.5 20.5v-4h-4"/></svg>'
  },
  brave: {
    name: 'Brave',
    bang: '!b',
    buildUrl: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FB542B" d="M12 2.4 4.6 5.2l-.9 5.9c0 5.3 3.7 9.1 8.3 10.5 4.6-1.4 8.3-5.2 8.3-10.5l-.9-5.9L12 2.4z"/><path fill="#FFFFFF" d="M12 6.3 8.4 8.2l.6 2.8 1.9.8L12 14l1.1-2.2 1.9-.8.6-2.8L12 6.3zm-2.4 8.1L12 17l2.4-2.6-2.4-.9-2.4.9z"/></svg>'
  }
};

const BANG_MAP = {
  '!g': 'google',
  '!d': 'duckduckgo',
  '!ddg': 'duckduckgo',
  '!y': 'youtube',
  '!yt': 'youtube',
  '!gh': 'github',
  '!p': 'perplexity',
  '!px': 'perplexity',
  '!b': 'brave',
  '!br': 'brave'
};

const WEATHER_CACHE_KEY = 'weather_cache_v2';
const WEATHER_TTL_MS = 30 * 60 * 1000;
const POMO_KEY = 'aether_pomodoro_v1';
const FOCUS_MS = 25 * 60 * 1000;
const BREAK_MS = 5 * 60 * 1000;

let appSettings = null;
let onSettingsPatchCb = null;
let overlayCtrl = null;
let todosList = [];
let notesText = '';
let notesSaveTimer = null;
let weatherErrored = false;
let latestWeatherRecord = null;
let weatherPopoverTimer = null;

let pomoState = {
  mode: 'focus',
  running: false,
  endTime: null,
  remainingMs: FOCUS_MS
};
let pomoIntervalId = null;

const dom = {};

/* ---------------- Search Bar & Brand Icons ---------------- */

function buildEngineMenu() {
  if (!dom.engineMenu) return;
  dom.engineMenu.innerHTML = '';

  Object.entries(SEARCH_ENGINES).forEach(([key, engine]) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.dataset.engine = key;
    li.setAttribute('aria-selected', 'false');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'engine-opt-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = engine.icon;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'engine-opt-name';
    nameSpan.textContent = engine.name;

    const kbd = document.createElement('kbd');
    kbd.textContent = engine.bang;

    li.appendChild(iconWrap);
    li.appendChild(nameSpan);
    li.appendChild(kbd);
    dom.engineMenu.appendChild(li);
  });
}

function renderSearchEngine(engineKey) {
  const key = SEARCH_ENGINES[engineKey] ? engineKey : 'google';
  const engine = SEARCH_ENGINES[key];

  if (dom.engineLabel) dom.engineLabel.textContent = engine.name;
  if (dom.engineIcon) dom.engineIcon.innerHTML = engine.icon;

  dom.engineMenu?.querySelectorAll('li[data-engine]').forEach((li) => {
    li.setAttribute('aria-selected', String(li.dataset.engine === key));
  });
}

function updateSearchInputControls() {
  const hasText = Boolean(dom.searchInput?.value);
  if (dom.searchClearBtn) dom.searchClearBtn.hidden = !hasText;
  if (dom.searchShortcutHint) dom.searchShortcutHint.hidden = hasText;
}

function closeEngineMenu() {
  if (!dom.engineMenu || !dom.engineBtn) return;
  dom.engineMenu.hidden = true;
  dom.engineBtn.setAttribute('aria-expanded', 'false');
  dom.searchSection?.classList.remove('is-menu-open');
}

function positionEngineMenu() {
  if (!dom.engineMenu || !dom.engineBtn) return;
  const btnRect = dom.engineBtn.getBoundingClientRect();
  const menuHeight = dom.engineMenu.offsetHeight || 236;
  const menuWidth = dom.engineMenu.offsetWidth || 210;
  const spaceBelow = window.innerHeight - btnRect.bottom;
  const spaceAbove = btnRect.top;
  const dropUp = spaceBelow < menuHeight + 16 && spaceAbove > menuHeight + 16;
  const alignRight = btnRect.left + menuWidth + 12 > window.innerWidth && btnRect.right > menuWidth + 12;

  dom.engineMenu.classList.toggle('is-dropup', dropUp);
  dom.engineMenu.classList.toggle('is-align-right', alignRight);
}

function initSearchWidget() {
  buildEngineMenu();
  renderSearchEngine(appSettings.searchEngine);
  updateSearchInputControls();

  dom.engineBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    const shouldOpen = dom.engineMenu.hidden;
    if (shouldOpen) {
      dom.engineMenu.hidden = false;
      dom.searchSection?.classList.add('is-menu-open');
      positionEngineMenu();
    } else {
      closeEngineMenu();
    }
    dom.engineBtn.setAttribute('aria-expanded', String(shouldOpen));
  });

  document.addEventListener('aether:close-popovers', closeEngineMenu);
  window.addEventListener('resize', () => {
    if (!dom.engineMenu?.hidden) {
      positionEngineMenu();
    }
  });

  const selectEngineKey = async (key) => {
    if (!SEARCH_ENGINES[key]) return;
    renderSearchEngine(key);
    closeEngineMenu();
    await onSettingsPatchCb({ searchEngine: key });
    dom.searchInput?.focus();
  };

  dom.engineMenu?.addEventListener('click', async (event) => {
    const option = event.target.closest('li[data-engine]');
    if (!option) return;
    await selectEngineKey(option.dataset.engine);
  });

  document.addEventListener('click', (event) => {
    if (!dom.engineMenu?.hidden && !event.target.closest('.engine-selector, #engine-menu')) {
      closeEngineMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (dom.engineMenu?.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeEngineMenu();
      dom.engineBtn?.focus();
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter') {
      const options = Array.from(dom.engineMenu.querySelectorAll('li[data-engine]'));
      if (options.length === 0) return;
      const curIdx = options.findIndex((li) => li.getAttribute('aria-selected') === 'true');
      if (event.key === 'Enter') {
        if (!event.target.closest('.engine-selector, #engine-menu, #engine-btn')) return;
        event.preventDefault();
        const chosen = options[Math.max(0, curIdx)];
        if (chosen) selectEngineKey(chosen.dataset.engine);
        return;
      }
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (curIdx + step + options.length) % options.length;
      options.forEach((li, i) => li.setAttribute('aria-selected', String(i === nextIdx)));
    }
  });

  dom.searchInput?.addEventListener('input', async () => {
    const val = dom.searchInput.value;
    const match = val.match(/^(!(?:g|d|ddg|y|yt|gh|p|px|b|br))\s+(.*)$/i);
    if (match) {
      const targetKey = BANG_MAP[match[1].toLowerCase()];
      if (targetKey) {
        dom.searchInput.value = match[2];
        renderSearchEngine(targetKey);
        await onSettingsPatchCb({ searchEngine: targetKey });
      }
    }
    updateSearchInputControls();
  });

  dom.searchClearBtn?.addEventListener('click', () => {
    if (!dom.searchInput) return;
    dom.searchInput.value = '';
    updateSearchInputControls();
    dom.searchInput.focus();
  });

  dom.searchForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const rawQuery = dom.searchInput?.value.trim() || '';
    if (!rawQuery) return;

    const key = SEARCH_ENGINES[appSettings.searchEngine] ? appSettings.searchEngine : 'google';
    const targetUrl = SEARCH_ENGINES[key].buildUrl(rawQuery);
    window.location.assign(targetUrl);
  });

  dom.searchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      const rawQuery = dom.searchInput.value.trim();
      if (!rawQuery) return;
      const key = SEARCH_ENGINES[appSettings.searchEngine] ? appSettings.searchEngine : 'google';
      window.open(SEARCH_ENGINES[key].buildUrl(rawQuery), '_blank', 'noopener,noreferrer');
    }
  });
}

/* ---------------- Minimal Weather ---------------- */

function describeWmoCode(code, isDay) {
  if (code === 0) return { label: isDay ? 'Clear' : 'Clear Night', icon: isDay ? 'sun' : 'moon' };
  if (code <= 2) return { label: 'Partly Cloudy', icon: 'partly' };
  if (code === 3) return { label: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'rain' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Rain', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: 'Snow', icon: 'snow' };
  }
  if (code >= 95) return { label: 'Storm', icon: 'storm' };
  return { label: 'Cloudy', icon: 'cloud' };
}

function getWeatherSvg(kind) {
  switch (kind) {
    case 'sun':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4" fill="rgba(251,191,36,0.22)"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    case 'moon':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" fill="rgba(147,197,253,0.18)"/></svg>';
    case 'partly':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="#fbbf24" d="M12 2v2m-7.07.93 1.41 1.41M20 12h2m-2.93-7.07-1.41 1.41M15.95 11.6A4 4 0 0 0 9 10.2"/><path stroke="#e2e8f0" fill="rgba(226,232,240,0.16)" d="M17.5 20H9a4.5 4.5 0 0 1-.4-8.98 6 6 0 0 1 11.4 1.98A3.5 3.5 0 0 1 17.5 20Z"/></svg>';
    case 'rain':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="#cbd5e1" fill="rgba(203,213,225,0.14)" d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path stroke="#60a5fa" d="M8 19v2m4-2v2m4-2v2"/></svg>';
    case 'snow':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="#e2e8f0" d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path stroke="#bae6fd" d="M8 19h.01M12 19h.01M16 19h.01M10 22h.01M14 22h.01"/></svg>';
    case 'storm':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path stroke="#cbd5e1" d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 8.9"/><polyline stroke="#fbbf24" points="13 12 9 18 13 18 11 22"/></svg>';
    case 'fog':
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h16M4 18h12M6 10h12"/></svg>';
    default:
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path fill="rgba(203,213,225,0.14)" d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 0 1 0 9Z"/></svg>';
  }
}

async function canUseBrowserGeolocation() {
  if (!navigator.geolocation) return false;
  if (typeof chrome !== 'undefined' && chrome.permissions?.contains) {
    try {
      const granted = await new Promise((resolve) => {
        chrome.permissions.contains({ permissions: ['geolocation'] }, (res) => resolve(Boolean(res)));
      });
      if (!granted) return false;
    } catch {
      return false;
    }
  }
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status.state === 'denied') return false;
    } catch {
      // Ignore Permissions API query mismatch across Chromium builds
    }
  }
  return true;
}

async function getBrowserPosition() {
  const allowed = await canUseBrowserGeolocation();
  if (!allowed) {
    throw new Error('Geolocation unavailable or denied');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
    );
  });
}

function formatDayShort(isoDate, index) {
  if (index === 0) return 'Today';
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', { weekday: 'short' });
}

function renderWeatherPopover(record, unit) {
  const symbol = unit === 'fahrenheit' ? '°F' : '°C';
  const cityTitle = appSettings?.weatherCity || 'Current Location (GPS)';
  if (dom.wpLocationLabel) dom.wpLocationLabel.textContent = cityTitle;
  if (dom.wpUnitToggle) dom.wpUnitToggle.textContent = symbol;
  if (dom.wpGpsStatus) {
    dom.wpGpsStatus.textContent = appSettings?.weatherCity
      ? `City: ${appSettings.weatherCity}`
      : 'Source: Auto GPS';
  }
  if (dom.wpUseGpsBtn) {
    dom.wpUseGpsBtn.hidden = !appSettings?.weatherCity;
  }

  if (!record) {
    if (dom.wpHeroIcon) dom.wpHeroIcon.innerHTML = getWeatherSvg('partly');
    if (dom.wpHeroTemp) dom.wpHeroTemp.textContent = `--${symbol}`;
    if (dom.wpHeroCond) dom.wpHeroCond.textContent = 'Set a city below';
    if (dom.wpHeroRange) dom.wpHeroRange.textContent = 'Location needed';
    if (dom.wpFeelsLike) dom.wpFeelsLike.textContent = '--';
    if (dom.wpHumidity) dom.wpHumidity.textContent = '--%';
    if (dom.wpWind) dom.wpWind.textContent = '--';
    if (dom.wpForecastList) dom.wpForecastList.innerHTML = '';
    return;
  }

  const info = describeWmoCode(record.code, record.isDay);
  if (dom.wpHeroIcon) dom.wpHeroIcon.innerHTML = getWeatherSvg(info.icon);
  if (dom.wpHeroTemp) dom.wpHeroTemp.textContent = `${Math.round(record.temp)}${symbol}`;
  if (dom.wpHeroCond) dom.wpHeroCond.textContent = info.label;

  const todayForecast = Array.isArray(record.daily) && record.daily[0] ? record.daily[0] : null;
  if (dom.wpHeroRange) {
    dom.wpHeroRange.textContent = todayForecast
      ? `H ${Math.round(todayForecast.max)}° · L ${Math.round(todayForecast.min)}°`
      : '';
  }
  if (dom.wpFeelsLike) {
    dom.wpFeelsLike.textContent =
      typeof record.feelsLike === 'number' ? `${Math.round(record.feelsLike)}${symbol}` : '--';
  }
  if (dom.wpHumidity) {
    dom.wpHumidity.textContent =
      typeof record.humidity === 'number' ? `${Math.round(record.humidity)}%` : '--%';
  }
  if (dom.wpWind) {
    dom.wpWind.textContent =
      typeof record.windSpeed === 'number'
        ? `${Math.round(record.windSpeed)} ${record.windUnit || 'km/h'}`
        : '--';
  }

  if (dom.wpForecastList) {
    dom.wpForecastList.innerHTML = '';
    const days = Array.isArray(record.daily) ? record.daily.slice(0, 3) : [];
    days.forEach((day, idx) => {
      const dayInfo = describeWmoCode(day.code, true);
      const card = document.createElement('div');
      card.className = 'wp-day-card';

      const nameEl = document.createElement('span');
      nameEl.className = 'wp-day-name';
      nameEl.textContent = formatDayShort(day.date, idx);

      const iconEl = document.createElement('span');
      iconEl.className = 'wp-day-icon';
      iconEl.innerHTML = getWeatherSvg(dayInfo.icon);

      const tempsEl = document.createElement('span');
      tempsEl.className = 'wp-day-temps';
      tempsEl.innerHTML = `${Math.round(day.max)}° <span class="wp-day-min">${Math.round(day.min)}°</span>`;

      card.appendChild(nameEl);
      card.appendChild(iconEl);
      card.appendChild(tempsEl);
      dom.wpForecastList.appendChild(card);
    });
  }
}

function renderWeatherData(record, unit) {
  weatherErrored = false;
  latestWeatherRecord = record;
  const info = describeWmoCode(record.code, record.isDay);
  const symbol = unit === 'fahrenheit' ? '°F' : '°C';
  if (dom.weatherIcon) dom.weatherIcon.innerHTML = getWeatherSvg(info.icon);
  if (dom.weatherTemp) dom.weatherTemp.textContent = `${Math.round(record.temp)}${symbol}`;
  if (dom.weatherCond) dom.weatherCond.textContent = info.label;
  if (dom.weatherTriggerBtn) {
    const locLabel = appSettings.weatherCity ? `${appSettings.weatherCity} — ` : '';
    dom.weatherTriggerBtn.title = `${locLabel}Click for forecast & city settings`;
  }
  renderWeatherPopover(record, unit);
}

export async function searchWeatherCities(query) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`;
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Geocoding HTTP ${resp.status}`);
  }
  const payload = await resp.json();
  const list = Array.isArray(payload?.results) ? payload.results : [];
  return list.map((item) => {
    const parts = [item.admin1, item.country].filter((p) => p && p !== item.name);
    const subtitle = parts.join(', ');
    return {
      name: item.name,
      subtitle,
      label: item.country ? `${item.name}, ${item.country}` : item.name,
      lat: String(item.latitude),
      lon: String(item.longitude)
    };
  });
}

export function renderCityResultsList(container, cities, onSelectCity) {
  if (!container) return;
  container.innerHTML = '';

  if (!cities || cities.length === 0) {
    container.hidden = false;
    const empty = document.createElement('span');
    empty.className = 'muted-label';
    empty.style.padding = '6px 8px';
    empty.textContent = 'No matching cities found';
    container.appendChild(empty);
    return;
  }

  cities.forEach((city) => {
    const btn = document.createElement('button');
    btn.className = 'city-result-btn';
    btn.type = 'button';

    const title = document.createElement('span');
    title.className = 'city-result-name';
    title.textContent = city.name;

    btn.appendChild(title);
    if (city.subtitle) {
      const sub = document.createElement('span');
      sub.className = 'city-result-sub';
      sub.textContent = city.subtitle;
      btn.appendChild(sub);
    }

    btn.addEventListener('click', () => onSelectCity(city));
    container.appendChild(btn);
  });
  container.hidden = false;
}

export async function hydrateCachedWeather() {
  if (!appSettings?.showWeather) return false;
  const unit = appSettings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const manualLat = parseFloat(appSettings.weatherLat);
  const manualLon = parseFloat(appSettings.weatherLon);
  const hasManual = Number.isFinite(manualLat) && Number.isFinite(manualLon);
  const cached = await localGet(WEATHER_CACHE_KEY, null);
  if (!cached || cached.unit !== unit) return false;

  const locationMatches =
    !hasManual ||
    (Math.abs(cached.lat - manualLat) < 0.05 && Math.abs(cached.lon - manualLon) < 0.05);
  if (!locationMatches) return false;

  renderWeatherData(cached, unit);
  return Date.now() - cached.fetchedAt < WEATHER_TTL_MS;
}

export async function updateWeather(forceRefresh = false) {
  if (!appSettings.showWeather) return;

  const unit = appSettings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const manualLat = parseFloat(appSettings.weatherLat);
  const manualLon = parseFloat(appSettings.weatherLon);
  const hasManual = Number.isFinite(manualLat) && Number.isFinite(manualLon);

  const cached = await localGet(WEATHER_CACHE_KEY, null);
  const locationMatches =
    !hasManual ||
    (Math.abs(cached?.lat - manualLat) < 0.05 && Math.abs(cached?.lon - manualLon) < 0.05);

  if (cached && cached.unit === unit && locationMatches) {
    renderWeatherData(cached, unit);
    if (!forceRefresh && Date.now() - cached.fetchedAt < WEATHER_TTL_MS) {
      return;
    }
  }

  try {
    let coords;
    if (hasManual) {
      coords = { lat: manualLat, lon: manualLon };
    } else {
      coords = await getBrowserPosition();
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(4)}` +
      `&longitude=${coords.lon.toFixed(4)}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto` +
      `&temperature_unit=${unit}`;

    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }

    const payload = await resp.json();
    const current = payload?.current;
    if (!current || typeof current.temperature_2m !== 'number') {
      throw new Error('Malformed Open-Meteo response');
    }

    const dailyPayload = payload?.daily || {};
    const dailyTimes = Array.isArray(dailyPayload.time) ? dailyPayload.time : [];
    const dailyCodes = Array.isArray(dailyPayload.weather_code) ? dailyPayload.weather_code : [];
    const dailyMax = Array.isArray(dailyPayload.temperature_2m_max) ? dailyPayload.temperature_2m_max : [];
    const dailyMin = Array.isArray(dailyPayload.temperature_2m_min) ? dailyPayload.temperature_2m_min : [];

    const daily = dailyTimes
      .map((dateStr, i) => ({
        date: dateStr,
        code: Number(dailyCodes[i]) || 0,
        max: typeof dailyMax[i] === 'number' ? dailyMax[i] : current.temperature_2m,
        min: typeof dailyMin[i] === 'number' ? dailyMin[i] : current.temperature_2m
      }))
      .slice(0, 4);

    const record = {
      lat: coords.lat,
      lon: coords.lon,
      unit,
      temp: current.temperature_2m,
      feelsLike:
        typeof current.apparent_temperature === 'number'
          ? current.apparent_temperature
          : current.temperature_2m,
      humidity:
        typeof current.relative_humidity_2m === 'number' ? current.relative_humidity_2m : null,
      windSpeed: typeof current.wind_speed_10m === 'number' ? current.wind_speed_10m : null,
      windUnit: payload?.current_units?.wind_speed_10m || 'km/h',
      code: Number(current.weather_code) || 0,
      isDay: current.is_day !== 0,
      daily,
      fetchedAt: Date.now()
    };

    await localSet(WEATHER_CACHE_KEY, record);
    renderWeatherData(record, unit);
    if (forceRefresh) {
      showToast('Weather updated');
    }
  } catch {
    if (cached && cached.unit === unit) {
      renderWeatherData(cached, unit);
      return;
    }
    weatherErrored = true;
    latestWeatherRecord = null;
    if (dom.weatherIcon) dom.weatherIcon.innerHTML = getWeatherSvg('partly');
    if (dom.weatherTemp) dom.weatherTemp.textContent = '--°';
    if (dom.weatherCond) dom.weatherCond.textContent = 'Set City';
    renderWeatherPopover(null, unit);
  }
}

function positionWeatherPopover() {
  if (!dom.weatherPopover || !dom.weatherWidget) return;
  const triggerRect = dom.weatherWidget.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const popW = dom.weatherPopover.offsetWidth || 336;
  const popH = dom.weatherPopover.offsetHeight || 340;
  const pad = 12;

  const left = Math.min(Math.max(pad, triggerRect.left), Math.max(pad, vw - popW - pad));
  const fitsBelow = triggerRect.bottom + 10 + popH <= vh - pad;
  const top = fitsBelow
    ? triggerRect.bottom + 10
    : Math.max(pad, triggerRect.top - popH - 10);

  dom.weatherPopover.style.left = `${Math.round(left)}px`;
  dom.weatherPopover.style.top = `${Math.round(top)}px`;
}

export function isWeatherPopoverOpen() {
  return Boolean(dom.weatherPopover && !dom.weatherPopover.hidden);
}

export function closeWeatherPopover() {
  if (!dom.weatherPopover || dom.weatherPopover.hidden) return;
  if (weatherPopoverTimer) {
    window.clearTimeout(weatherPopoverTimer);
    weatherPopoverTimer = null;
  }
  dom.weatherPopover.classList.remove('is-open');
  dom.weatherTriggerBtn?.setAttribute('aria-expanded', 'false');
  weatherPopoverTimer = window.setTimeout(() => {
    if (dom.weatherPopover) dom.weatherPopover.hidden = true;
    weatherPopoverTimer = null;
  }, 190);
}

function openWeatherPopover(focusCityInput = false) {
  if (!dom.weatherPopover) return;
  if (weatherPopoverTimer) {
    window.clearTimeout(weatherPopoverTimer);
    weatherPopoverTimer = null;
  }
  overlayCtrl?.closeAll();
  renderWeatherPopover(latestWeatherRecord, appSettings?.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius');
  if (dom.popoverCityInput) dom.popoverCityInput.value = appSettings?.weatherCity || '';
  if (dom.popoverCityResults) {
    dom.popoverCityResults.innerHTML = '';
    dom.popoverCityResults.hidden = true;
  }

  dom.weatherPopover.hidden = false;
  positionWeatherPopover();
  void dom.weatherPopover.offsetWidth;
  dom.weatherPopover.classList.add('is-open');
  dom.weatherTriggerBtn?.setAttribute('aria-expanded', 'true');

  if (focusCityInput || weatherErrored) {
    window.setTimeout(() => dom.popoverCityInput?.focus(), 60);
  }
}

function bindWeatherWidget() {
  dom.weatherTriggerBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (isWeatherPopoverOpen() && !event.altKey) {
      closeWeatherPopover();
      return;
    }
    openWeatherPopover(event.altKey);
  });

  dom.wpCloseBtn?.addEventListener('click', closeWeatherPopover);

  dom.wpRefreshBtn?.addEventListener('click', () => {
    updateWeather(true);
  });

  dom.wpUnitToggle?.addEventListener('click', async () => {
    const nextUnit = appSettings.weatherUnit === 'fahrenheit' ? 'celsius' : 'fahrenheit';
    if (dom.wpUnitToggle) {
      dom.wpUnitToggle.textContent = nextUnit === 'fahrenheit' ? '°F' : '°C';
    }
    await onSettingsPatchCb({ weatherUnit: nextUnit });
    updateWeather(true);
  });

  dom.wpUseGpsBtn?.addEventListener('click', async () => {
    await onSettingsPatchCb({ weatherCity: '', weatherLat: '', weatherLon: '' });
    if (dom.popoverCityInput) dom.popoverCityInput.value = '';
    if (dom.popoverCityResults) dom.popoverCityResults.hidden = true;
    updateWeather(true);
    showToast('Switched weather to Auto GPS');
  });

  dom.popoverCityForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = dom.popoverCityInput?.value.trim() || '';
    if (!query) {
      await onSettingsPatchCb({ weatherCity: '', weatherLat: '', weatherLon: '' });
      if (dom.popoverCityResults) dom.popoverCityResults.hidden = true;
      updateWeather(true);
      return;
    }

    try {
      const results = await searchWeatherCities(query);
      renderCityResultsList(dom.popoverCityResults, results, async (city) => {
        await onSettingsPatchCb({
          weatherCity: city.label,
          weatherLat: city.lat,
          weatherLon: city.lon
        });
        if (dom.popoverCityResults) dom.popoverCityResults.hidden = true;
        if (dom.popoverCityInput) dom.popoverCityInput.value = city.label;
        positionWeatherPopover();
        updateWeather(true);
        showToast(`Weather set to ${city.label}`);
      });
      positionWeatherPopover();
    } catch {
      showToast('Could not search cities right now');
    }
  });

  document.addEventListener('click', (event) => {
    if (
      isWeatherPopoverOpen() &&
      !event.target.closest('#weather-popover') &&
      !event.target.closest('#weather-widget')
    ) {
      closeWeatherPopover();
    }
  });

  document.addEventListener('aether:close-popovers', closeWeatherPopover);
  window.addEventListener('resize', () => {
    if (isWeatherPopoverOpen()) {
      positionWeatherPopover();
    }
  });
}

/* ---------------- Scratchpad & To-Do List ---------------- */

function renderTodos() {
  if (!dom.todoList) return;
  dom.todoList.innerHTML = '';

  const remaining = todosList.filter((t) => !t.done).length;
  if (dom.todoBadge) {
    dom.todoBadge.textContent = String(remaining);
    dom.todoBadge.hidden = remaining === 0;
  }
  if (dom.todoSummaryText) {
    dom.todoSummaryText.textContent = `${remaining} remaining`;
  }

  if (todosList.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'bm-empty';
    empty.textContent = 'No tasks yet. Add one above.';
    dom.todoList.appendChild(empty);
    return;
  }

  todosList.forEach((todo) => {
    const li = document.createElement('li');
    li.className = `todo-item${todo.done ? ' is-done' : ''}`;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'todo-checkbox';
    checkbox.checked = Boolean(todo.done);
    checkbox.ariaLabel = `Mark "${todo.text}" completed`;

    checkbox.addEventListener('change', async () => {
      todo.done = checkbox.checked;
      renderTodos();
      await saveTodos(todosList);
    });

    const span = document.createElement('span');
    span.className = 'todo-text';
    span.textContent = todo.text;

    const delBtn = document.createElement('button');
    delBtn.className = 'icon-btn';
    delBtn.type = 'button';
    delBtn.ariaLabel = 'Delete task';
    delBtn.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

    delBtn.addEventListener('click', async () => {
      todosList = todosList.filter((t) => t.id !== todo.id);
      renderTodos();
      await saveTodos(todosList);
    });

    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(delBtn);
    dom.todoList.appendChild(li);
  });
}

function bindScratchpadDrawer() {
  dom.scratchpadToggleBtn?.addEventListener('click', () => {
    overlayCtrl?.openDrawer('scratchpad-drawer');
  });

  const switchTab = (tabName) => {
    const isTasks = tabName === 'tasks';
    dom.tabTasksBtn.classList.toggle('is-active', isTasks);
    dom.tabTasksBtn.setAttribute('aria-selected', String(isTasks));
    dom.tabNotesBtn.classList.toggle('is-active', !isTasks);
    dom.tabNotesBtn.setAttribute('aria-selected', String(!isTasks));
    dom.panelTasks.hidden = !isTasks;
    dom.panelNotes.hidden = isTasks;
  };

  dom.tabTasksBtn?.addEventListener('click', () => switchTab('tasks'));
  dom.tabNotesBtn?.addEventListener('click', () => switchTab('notes'));

  dom.todoAddForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = dom.todoInput.value.trim();
    if (!text) return;

    todosList.unshift({
      id: `todo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      done: false
    });
    dom.todoInput.value = '';
    renderTodos();
    await saveTodos(todosList);
  });

  dom.todoClearDoneBtn?.addEventListener('click', async () => {
    const before = todosList.length;
    todosList = todosList.filter((t) => !t.done);
    if (todosList.length === before) return;
    renderTodos();
    await saveTodos(todosList);
  });

  if (dom.notesTextarea) {
    dom.notesTextarea.value = notesText;
    dom.notesTextarea.addEventListener('input', () => {
      notesText = dom.notesTextarea.value;
      if (dom.notesSaveStatus) dom.notesSaveStatus.textContent = 'Saving...';
      if (notesSaveTimer) window.clearTimeout(notesSaveTimer);
      notesSaveTimer = window.setTimeout(async () => {
        await saveNotes(notesText);
        if (dom.notesSaveStatus) dom.notesSaveStatus.textContent = 'Saved';
      }, 300);
    });
  }
}

/* ---------------- Minimal Pomodoro Timer ---------------- */

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq, startOffset, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.05);
    };

    playTone(523.25, 0, 0.35);
    playTone(659.25, 0.22, 0.45);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore Web Audio autoplay blocks
  }
}

function getEffectiveRemainingMs() {
  if (pomoState.running && pomoState.endTime) {
    return Math.max(0, pomoState.endTime - Date.now());
  }
  return Math.max(0, pomoState.remainingMs);
}

function formatTimerMs(ms) {
  const totalSeconds = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderPomodoro() {
  const remaining = getEffectiveRemainingMs();
  if (dom.pomoTime) dom.pomoTime.textContent = formatTimerMs(remaining);
  if (dom.pomoModeLabel) {
    dom.pomoModeLabel.textContent = pomoState.mode === 'break' ? 'Break' : 'Focus';
  }
  if (dom.pomoModeIcon) {
    dom.pomoModeIcon.innerHTML =
      pomoState.mode === 'break'
        ? '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/>'
        : '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>';
  }
  if (dom.pomoWidget) {
    dom.pomoWidget.classList.toggle('is-break', pomoState.mode === 'break');
    dom.pomoWidget.classList.toggle('is-running', Boolean(pomoState.running));
  }
  if (dom.pomoPlayIcon && dom.pomoPauseIcon) {
    dom.pomoPlayIcon.hidden = pomoState.running;
    dom.pomoPauseIcon.hidden = !pomoState.running;
  }
  if (dom.pomoToggleBtn) {
    dom.pomoToggleBtn.setAttribute(
      'aria-label',
      pomoState.running ? 'Pause Pomodoro' : 'Start Pomodoro'
    );
  }
}

async function handlePomodoroTick() {
  if (!pomoState.running) {
    renderPomodoro();
    return;
  }

  const remaining = getEffectiveRemainingMs();
  if (remaining <= 0) {
    const latest = await localGet(POMO_KEY, null);
    const wasStillRunning = latest ? Boolean(latest.running) : true;
    const nextMode = pomoState.mode === 'focus' ? 'break' : 'focus';
    pomoState = {
      mode: nextMode,
      running: false,
      endTime: null,
      remainingMs: nextMode === 'focus' ? FOCUS_MS : BREAK_MS
    };
    if (wasStillRunning) {
      await localSet(POMO_KEY, pomoState);
      if (document.visibilityState === 'visible') {
        playChime();
        showToast(nextMode === 'break' ? 'Focus complete — take 5 minutes' : 'Break complete — ready to focus');
      }
    }
  }
  renderPomodoro();
}

function ensurePomoTicker() {
  if (pomoIntervalId !== null) {
    window.clearInterval(pomoIntervalId);
    pomoIntervalId = null;
  }
  if (pomoState.running) {
    pomoIntervalId = window.setInterval(handlePomodoroTick, 500);
  }
}

async function initPomodoroWidget() {
  const saved = await localGet(POMO_KEY, null);
  if (saved && typeof saved === 'object') {
    pomoState = {
      mode: saved.mode === 'break' ? 'break' : 'focus',
      running: Boolean(saved.running),
      endTime: typeof saved.endTime === 'number' ? saved.endTime : null,
      remainingMs: typeof saved.remainingMs === 'number' ? saved.remainingMs : FOCUS_MS
    };
  }

  await handlePomodoroTick();
  ensurePomoTicker();

  dom.pomoToggleBtn?.addEventListener('click', async () => {
    if (pomoState.running) {
      pomoState = {
        ...pomoState,
        running: false,
        remainingMs: getEffectiveRemainingMs(),
        endTime: null
      };
    } else {
      const rem = pomoState.remainingMs > 0 ? pomoState.remainingMs : FOCUS_MS;
      pomoState = {
        ...pomoState,
        running: true,
        remainingMs: rem,
        endTime: Date.now() + rem
      };
    }
    await localSet(POMO_KEY, pomoState);
    renderPomodoro();
    ensurePomoTicker();
  });

  dom.pomoResetBtn?.addEventListener('click', async () => {
    pomoState = {
      ...pomoState,
      running: false,
      endTime: null,
      remainingMs: pomoState.mode === 'break' ? BREAK_MS : FOCUS_MS
    };
    await localSet(POMO_KEY, pomoState);
    renderPomodoro();
    ensurePomoTicker();
  });

  dom.pomoModeBtn?.addEventListener('click', async () => {
    const nextMode = pomoState.mode === 'focus' ? 'break' : 'focus';
    pomoState = {
      mode: nextMode,
      running: false,
      endTime: null,
      remainingMs: nextMode === 'break' ? BREAK_MS : FOCUS_MS
    };
    await localSet(POMO_KEY, pomoState);
    renderPomodoro();
    ensurePomoTicker();
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[POMO_KEY]?.newValue) {
        pomoState = changes[POMO_KEY].newValue;
        renderPomodoro();
        ensurePomoTicker();
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      handlePomodoroTick();
    }
  });
}

/* ---------------- Public Widget API ---------------- */

export function applyWidgetVisibility(settings) {
  appSettings = settings;
  if (dom.searchSection) {
    dom.searchSection.hidden = !settings.showSearch;
    if (!settings.showSearch) closeEngineMenu();
  }
  if (dom.weatherWidget) {
    dom.weatherWidget.hidden = !settings.showWeather;
    if (!settings.showWeather) closeWeatherPopover();
  }
  if (dom.pomoWidget) dom.pomoWidget.hidden = !settings.showPomodoro;
  if (dom.notesWidget) dom.notesWidget.hidden = !settings.showScratchpad;
}

export function getTodosAndNotes() {
  return {
    todos: [...todosList],
    notes: notesText
  };
}

export async function restoreTodosAndNotes(todos, notes) {
  if (Array.isArray(todos)) {
    todosList = todos
      .filter((t) => t && typeof t.text === 'string' && t.text.trim())
      .map((t, idx) => ({
        id: typeof t.id === 'string' && t.id ? t.id : `todo-${Date.now()}-${idx}`,
        text: t.text.trim().slice(0, 160),
        done: Boolean(t.done)
      }));
    renderTodos();
    await saveTodos(todosList);
  }
  if (typeof notes === 'string') {
    notesText = notes;
    if (dom.notesTextarea) dom.notesTextarea.value = notesText;
    await saveNotes(notesText);
  }
}

export async function initWidgets({ settings, todos, notes, onSettingsPatch, overlayController }) {
  appSettings = settings;
  todosList = Array.isArray(todos) ? [...todos] : [];
  notesText = typeof notes === 'string' ? notes : '';
  onSettingsPatchCb = onSettingsPatch;
  overlayCtrl = overlayController;

  dom.searchSection = document.getElementById('search-section');
  dom.searchForm = document.getElementById('search-form');
  dom.searchInput = document.getElementById('search-input');
  dom.searchClearBtn = document.getElementById('search-clear-btn');
  dom.searchShortcutHint = document.getElementById('search-shortcut-hint');
  dom.engineBtn = document.getElementById('engine-btn');
  dom.engineIcon = document.getElementById('engine-icon');
  dom.engineLabel = document.getElementById('engine-label');
  dom.engineMenu = document.getElementById('engine-menu');

  dom.weatherWidget = document.getElementById('weather-widget');
  dom.weatherTriggerBtn = document.getElementById('weather-trigger-btn');
  dom.weatherIcon = document.getElementById('weather-icon');
  dom.weatherTemp = document.getElementById('weather-temp');
  dom.weatherCond = document.getElementById('weather-cond');
  dom.weatherPopover = document.getElementById('weather-popover');
  dom.wpLocationLabel = document.getElementById('wp-location-label');
  dom.wpUnitToggle = document.getElementById('wp-unit-toggle');
  dom.wpRefreshBtn = document.getElementById('wp-refresh-btn');
  dom.wpCloseBtn = document.getElementById('wp-close-btn');
  dom.wpHeroIcon = document.getElementById('wp-hero-icon');
  dom.wpHeroTemp = document.getElementById('wp-hero-temp');
  dom.wpHeroCond = document.getElementById('wp-hero-cond');
  dom.wpHeroRange = document.getElementById('wp-hero-range');
  dom.wpFeelsLike = document.getElementById('wp-feels-like');
  dom.wpHumidity = document.getElementById('wp-humidity');
  dom.wpWind = document.getElementById('wp-wind');
  dom.wpForecastList = document.getElementById('wp-forecast-list');
  dom.popoverCityForm = document.getElementById('popover-city-form');
  dom.popoverCityInput = document.getElementById('popover-city-input');
  dom.popoverCityResults = document.getElementById('popover-city-results');
  dom.wpGpsStatus = document.getElementById('wp-gps-status');
  dom.wpUseGpsBtn = document.getElementById('wp-use-gps-btn');

  dom.notesWidget = document.getElementById('widget-notes');
  dom.scratchpadToggleBtn = document.getElementById('scratchpad-toggle-btn');
  dom.todoBadge = document.getElementById('todo-count-badge');
  dom.tabTasksBtn = document.getElementById('tab-tasks-btn');
  dom.tabNotesBtn = document.getElementById('tab-notes-btn');
  dom.panelTasks = document.getElementById('panel-tasks');
  dom.panelNotes = document.getElementById('panel-notes');
  dom.todoAddForm = document.getElementById('todo-add-form');
  dom.todoInput = document.getElementById('todo-input');
  dom.todoSummaryText = document.getElementById('todo-summary-text');
  dom.todoClearDoneBtn = document.getElementById('todo-clear-done-btn');
  dom.todoList = document.getElementById('todo-list');
  dom.notesTextarea = document.getElementById('notes-textarea');
  dom.notesSaveStatus = document.getElementById('notes-save-status');

  dom.pomoWidget = document.getElementById('pomodoro-widget');
  dom.pomoModeBtn = document.getElementById('pomo-mode-btn');
  dom.pomoModeIcon = document.getElementById('pomo-mode-icon');
  dom.pomoModeLabel = document.getElementById('pomo-mode-label');
  dom.pomoTime = document.getElementById('pomo-time');
  dom.pomoToggleBtn = document.getElementById('pomo-toggle-btn');
  dom.pomoPlayIcon = document.getElementById('pomo-play-icon');
  dom.pomoPauseIcon = document.getElementById('pomo-pause-icon');
  dom.pomoResetBtn = document.getElementById('pomo-reset-btn');

  applyWidgetVisibility(settings);
  initSearchWidget();
  bindWeatherWidget();
  renderTodos();
  bindScratchpadDrawer();
  await Promise.all([initPomodoroWidget(), hydrateCachedWeather()]);

  if (settings.showWeather) {
    updateWeather(false);
  }
}
