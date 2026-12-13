const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

let currentSettings = null;
let onNameChangeCb = null;
let timerId = null;

const dom = {
  clockDisplay: null,
  clockAmPm: null,
  dateDisplay: null,
  greetingPrefix: null,
  greetingNameBtn: null,
  greetingNameText: null,
  greetingNameInput: null
};

function setTextIfChanged(el, value) {
  if (el && el.textContent !== value) {
    el.textContent = value;
  }
}

function getGreetingPhrase(hour) {
  if (hour >= 5 && hour < 12) return 'Good morning,';
  if (hour >= 12 && hour < 17) return 'Good afternoon,';
  if (hour >= 17 && hour < 22) return 'Good evening,';
  return 'Late night,';
}

function renderTick() {
  if (!currentSettings) return;

  const now = new Date();
  const hours24 = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  let displayHours = hours24;
  if (!currentSettings.clock24h) {
    displayHours = hours24 % 12 || 12;
  }

  const hh = currentSettings.clock24h
    ? String(displayHours).padStart(2, '0')
    : String(displayHours);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const nextClockText = currentSettings.showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  setTextIfChanged(dom.clockDisplay, nextClockText);

  if (dom.clockAmPm) {
    if (currentSettings.clock24h) {
      if (!dom.clockAmPm.hidden) dom.clockAmPm.hidden = true;
    } else {
      if (dom.clockAmPm.hidden) dom.clockAmPm.hidden = false;
      setTextIfChanged(dom.clockAmPm, hours24 >= 12 ? 'PM' : 'AM');
    }
  }

  const weekday = WEEKDAYS[now.getDay()];
  const month = MONTHS[now.getMonth()];
  setTextIfChanged(dom.dateDisplay, `${weekday}, ${month} ${now.getDate()}, ${now.getFullYear()}`);
  setTextIfChanged(dom.greetingPrefix, getGreetingPhrase(hours24));
}

function scheduleNextTick() {
  if (timerId !== null) {
    window.clearTimeout(timerId);
  }
  const now = new Date();
  let delay;
  if (currentSettings?.showSeconds) {
    delay = 1000 - now.getMilliseconds() + 12;
  } else {
    const msIntoMinute = now.getSeconds() * 1000 + now.getMilliseconds();
    delay = Math.max(250, 60000 - msIntoMinute + 25);
  }
  timerId = window.setTimeout(() => {
    renderTick();
    scheduleNextTick();
  }, delay);
}

function bindInlineNameEditor() {
  if (!dom.greetingNameBtn || !dom.greetingNameInput) return;

  const startEdit = () => {
    dom.greetingNameInput.value = currentSettings?.userName || 'Traveler';
    dom.greetingNameBtn.hidden = true;
    dom.greetingNameInput.hidden = false;
    dom.greetingNameInput.focus();
    dom.greetingNameInput.select();
  };

  const commitEdit = async () => {
    if (dom.greetingNameInput.hidden) return;
    const trimmed = dom.greetingNameInput.value.trim() || 'Traveler';
    dom.greetingNameInput.hidden = true;
    dom.greetingNameBtn.hidden = false;
    if (dom.greetingNameText) {
      dom.greetingNameText.textContent = trimmed;
    }
    if (onNameChangeCb && trimmed !== currentSettings?.userName) {
      await onNameChangeCb(trimmed);
    }
  };

  const cancelEdit = () => {
    dom.greetingNameInput.hidden = true;
    dom.greetingNameBtn.hidden = false;
  };

  dom.greetingNameBtn.addEventListener('click', startEdit);
  dom.greetingNameInput.addEventListener('blur', commitEdit);
  dom.greetingNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEdit();
    }
  });
}

export function updateClockSettings(settings) {
  const prevShowSeconds = currentSettings?.showSeconds;
  currentSettings = settings;
  const styleVal = settings.clockStyle || 'editorial';
  if (document.body.dataset.clockStyle !== styleVal) {
    document.body.dataset.clockStyle = styleVal;
  }
  setTextIfChanged(dom.greetingNameText, settings.userName || 'Traveler');
  renderTick();
  if (Boolean(prevShowSeconds) !== Boolean(settings.showSeconds)) {
    scheduleNextTick();
  }
}

export function initClock(settings, onNameChange) {
  currentSettings = settings;
  onNameChangeCb = onNameChange;

  dom.clockDisplay = document.getElementById('clock-display');
  dom.clockAmPm = document.getElementById('clock-ampm');
  dom.dateDisplay = document.getElementById('date-display');
  dom.greetingPrefix = document.getElementById('greeting-prefix');
  dom.greetingNameBtn = document.getElementById('greeting-name-btn');
  dom.greetingNameText = document.getElementById('greeting-name-text');
  dom.greetingNameInput = document.getElementById('greeting-name-input');

  document.body.dataset.clockStyle = settings.clockStyle || 'editorial';

  if (dom.greetingNameText) {
    dom.greetingNameText.textContent = settings.userName || 'Traveler';
  }

  bindInlineNameEditor();
  renderTick();
  scheduleNextTick();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      renderTick();
      scheduleNextTick();
    }
  });
}
