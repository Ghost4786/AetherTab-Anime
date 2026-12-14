import { applyVisualVariables, showToast } from './storage.js';

const VIEWPORT_PAD = 12;
const SNAP_THRESHOLD = 8;
const DRAG_ACTIVATION_PX = 2;
const DEFAULT_SEARCH_WIDTH = 560;

let appSettings = null;
let onSettingsPatchCb = null;
let overlayCtrl = null;
let isEditMode = false;
let dragState = null;
let resizeState = null;
let selectedWidgetId = null;
let resizeTimer = null;

const dom = {
  widgets: [],
  vignette: null,
  editBar: null,
  editTriggerBtn: null,
  doneBtn: null,
  resetBtn: null,
  guideV: null,
  guideH: null
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function getAllWidgets() {
  return Array.from(document.querySelectorAll('[data-widget-id]'));
}

function setClockVignetteCoords(cx, cy) {
  const target = dom.vignette || document.documentElement;
  if (!target) return;
  const xVal = typeof cx === 'number' ? `${cx}px` : cx;
  const yVal = typeof cy === 'number' ? `${cy}px` : cy;
  if (target.style.getPropertyValue('--vignette-x') !== xVal) {
    target.style.setProperty('--vignette-x', xVal);
  }
  if (target.style.getPropertyValue('--vignette-y') !== yVal) {
    target.style.setProperty('--vignette-y', yVal);
  }
}

function updateClockVignette(clockEl) {
  if (!clockEl || clockEl.hidden || clockEl.dataset.customPos !== 'true') {
    setClockVignetteCoords('50%', '48%');
    return;
  }
  const left = parseFloat(clockEl.style.left);
  const top = parseFloat(clockEl.style.top);
  if (!Number.isFinite(left) || !Number.isFinite(top)) return;
  const cx = Math.round(left + clockEl.offsetWidth / 2);
  const cy = Math.round(top + clockEl.offsetHeight / 2);
  setClockVignetteCoords(cx, cy);
}

function clampElementToViewport(el, cx, cy) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const maxX = Math.max(VIEWPORT_PAD, vw - w - VIEWPORT_PAD);
  const maxY = Math.max(VIEWPORT_PAD, vh - h - VIEWPORT_PAD);
  const x = Math.round(clamp(cx * vw - w / 2, VIEWPORT_PAD, maxX));
  const y = Math.round(clamp(cy * vh - h / 2, VIEWPORT_PAD, maxY));
  return { x, y };
}

function syncHeroSlotReserve(el, reserve) {
  const slot = el.parentElement;
  if (!slot || !slot.classList.contains('hero-slot')) return;
  if (reserve && !el.hidden) {
    if (!slot.style.height) {
      const nextH = `${Math.round(el.offsetHeight)}px`;
      if (slot.style.height !== nextH) slot.style.height = nextH;
    }
  } else if (slot.style.height !== '') {
    slot.style.height = '';
  }
}

function syncWidgetEdgeHints(el, cx, topPx, leftPx = null, widthPx = null) {
  const id = el.dataset.widgetId;
  if (id === 'clock') {
    if (cx === null && leftPx === null) {
      if ('align' in el.dataset) delete el.dataset.align;
      return;
    }
    const nearLeft =
      (typeof leftPx === 'number' && leftPx <= 72) ||
      (typeof cx === 'number' && cx < 0.28);
    const nearRight =
      (typeof leftPx === 'number' &&
        typeof widthPx === 'number' &&
        window.innerWidth - (leftPx + widthPx) <= 72) ||
      (typeof cx === 'number' && cx > 0.72);

    if (nearLeft && !nearRight) {
      if (el.dataset.align !== 'left') el.dataset.align = 'left';
    } else if (nearRight && !nearLeft) {
      if (el.dataset.align !== 'right') el.dataset.align = 'right';
    } else if ('align' in el.dataset) {
      delete el.dataset.align;
    }
  } else if (id === 'dock') {
    if (typeof topPx === 'number' && topPx < 90) {
      if (el.dataset.dockEdge !== 'top') el.dataset.dockEdge = 'top';
    } else if ('dockEdge' in el.dataset) {
      delete el.dataset.dockEdge;
    }
  }
}

function getScaleBounds(widgetId) {
  return widgetId === 'clock' ? { min: 0.55, max: 1.75 } : { min: 0.72, max: 1.45 };
}

export function applyWidgetSizes(sizesMap) {
  const map = sizesMap && typeof sizesMap === 'object' ? sizesMap : {};

  getAllWidgets().forEach((el) => {
    const id = el.dataset.widgetId;
    const sz = map[id];
    if (id === 'search') {
      if (sz && Number.isFinite(Number(sz.width))) {
        const w = Math.round(clamp(Number(sz.width), 260, Math.min(820, window.innerWidth - VIEWPORT_PAD * 2)));
        const val = `${w}px`;
        if (el.style.getPropertyValue('--search-width') !== val) {
          el.style.setProperty('--search-width', val);
        }
      } else if (el.style.getPropertyValue('--search-width') !== '') {
        el.style.removeProperty('--search-width');
      }
      return;
    }

    if (sz && Number.isFinite(Number(sz.scale))) {
      const { min, max } = getScaleBounds(id);
      const val = clamp(Number(sz.scale), min, max).toFixed(3);
      if (el.style.getPropertyValue('--widget-scale') !== val) {
        el.style.setProperty('--widget-scale', val);
      }
    } else if (el.style.getPropertyValue('--widget-scale') !== '') {
      el.style.removeProperty('--widget-scale');
    }
  });
}

export function applyWidgetPositions(positionsMap) {
  const map = positionsMap && typeof positionsMap === 'object' ? positionsMap : {};
  let clockEl = null;

  getAllWidgets().forEach((el) => {
    const id = el.dataset.widgetId;
    if (id === 'clock') clockEl = el;
    const pos = map[id];
    if (pos && typeof pos.cx === 'number' && typeof pos.cy === 'number') {
      syncHeroSlotReserve(el, true);
      if (el.dataset.customPos !== 'true') {
        el.dataset.customPos = 'true';
      }
      if (!el.hidden) {
        const { x, y } = clampElementToViewport(el, pos.cx, pos.cy);
        const nextLeft = `${x}px`;
        const nextTop = `${y}px`;
        if (el.style.left !== nextLeft) el.style.left = nextLeft;
        if (el.style.top !== nextTop) el.style.top = nextTop;
        syncWidgetEdgeHints(el, pos.cx, y, x, el.offsetWidth);
      }
    } else {
      if ('customPos' in el.dataset) delete el.dataset.customPos;
      if (el.style.left !== '') el.style.left = '';
      if (el.style.top !== '') el.style.top = '';
      syncWidgetEdgeHints(el, null, null);
      syncHeroSlotReserve(el, false);
    }
  });

  updateClockVignette(clockEl);
}

function findBestAxisSnap(candidates, targets) {
  let bestDelta = Infinity;
  let bestGuide = null;

  for (const anchor of candidates) {
    for (const target of targets) {
      const diff = target - anchor;
      if (Math.abs(diff) <= SNAP_THRESHOLD && Math.abs(diff) < Math.abs(bestDelta)) {
        bestDelta = diff;
        bestGuide = target;
      }
    }
  }

  return bestGuide === null ? { delta: 0, guide: null } : { delta: bestDelta, guide: bestGuide };
}

function computeSnappedPosition(rawX, rawY, width, height, siblingRects) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampedX = clamp(rawX, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vw - width - VIEWPORT_PAD));
  const clampedY = clamp(rawY, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vh - height - VIEWPORT_PAD));

  const xTargets = [vw / 2];
  const yTargets = [vh / 2];
  for (const r of siblingRects) {
    xTargets.push(r.left, r.left + r.width / 2, r.right);
    yTargets.push(r.top, r.top + r.height / 2, r.bottom);
  }

  const snapX = findBestAxisSnap([clampedX, clampedX + width / 2, clampedX + width], xTargets);
  const snapY = findBestAxisSnap([clampedY, clampedY + height / 2, clampedY + height], yTargets);

  return {
    x: Math.round(clamp(clampedX + snapX.delta, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vw - width - VIEWPORT_PAD))),
    y: Math.round(clamp(clampedY + snapY.delta, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vh - height - VIEWPORT_PAD))),
    guideX: snapX.guide !== null ? Math.round(snapX.guide) : null,
    guideY: snapY.guide !== null ? Math.round(snapY.guide) : null
  };
}

function updateGuideLines(guideX, guideY) {
  if (dom.guideV) {
    if (guideX !== null) {
      dom.guideV.style.transform = `translate3d(${guideX}px, 0, 0)`;
      if (!dom.guideV.classList.contains('is-visible')) {
        dom.guideV.classList.add('is-visible');
      }
    } else if (dom.guideV.classList.contains('is-visible')) {
      dom.guideV.classList.remove('is-visible');
    }
  }
  if (dom.guideH) {
    if (guideY !== null) {
      dom.guideH.style.transform = `translate3d(0, ${guideY}px, 0)`;
      if (!dom.guideH.classList.contains('is-visible')) {
        dom.guideH.classList.add('is-visible');
      }
    } else if (dom.guideH.classList.contains('is-visible')) {
      dom.guideH.classList.remove('is-visible');
    }
  }
}

function commitWidgetPosition(el, targetX, targetY, width, height) {
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const cx = Number(((targetX + width / 2) / vw).toFixed(4));
  const cy = Number(((targetY + height / 2) / vh).toFixed(4));
  const id = el.dataset.widgetId;

  syncWidgetEdgeHints(el, cx, targetY, targetX, width);
  if (id === 'clock') {
    setClockVignetteCoords(Math.round(targetX + width / 2), Math.round(targetY + height / 2));
  }

  const nextPositions = {
    ...(appSettings?.widgetPositions && typeof appSettings.widgetPositions === 'object'
      ? appSettings.widgetPositions
      : {}),
    [id]: { cx, cy }
  };

  if (onSettingsPatchCb) {
    onSettingsPatchCb({ widgetPositions: nextPositions }).then((updated) => {
      appSettings = updated;
      applyVisualVariables(updated);
    });
  }
}

function selectWidgetForEdit(widget) {
  selectedWidgetId = widget ? widget.dataset.widgetId : null;
  getAllWidgets().forEach((el) => {
    el.classList.toggle('is-widget-selected', Boolean(widget && el === widget));
  });
}

function finishActiveDrag() {
  if (!dragState) return;
  const { el, hasMoved, currentX, currentY, width, height, pointerId } = dragState;
  el.classList.remove('is-widget-dragging');
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore pointer capture release errors
  }

  updateGuideLines(null, null);
  dragState = null;

  if (!hasMoved) return;

  el.style.transform = '';
  el.style.left = `${currentX}px`;
  el.style.top = `${currentY}px`;
  commitWidgetPosition(el, currentX, currentY, width, height);
}

function handleWidgetPointerDown(event) {
  if (!isEditMode || event.button !== 0 || event.target.closest('.widget-resize-handle')) return;
  const widget = event.target.closest('[data-widget-id]');
  if (!widget || widget.hidden) return;

  event.preventDefault();
  selectWidgetForEdit(widget);
  const rect = widget.getBoundingClientRect();
  const siblingRects = getAllWidgets()
    .filter((other) => other !== widget && !other.hidden)
    .map((other) => other.getBoundingClientRect());

  dragState = {
    el: widget,
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startLeft: rect.left,
    startTop: rect.top,
    width: rect.width,
    height: rect.height,
    currentX: rect.left,
    currentY: rect.top,
    hasMoved: false,
    siblingRects
  };

  try {
    widget.setPointerCapture(event.pointerId);
  } catch {
    // Ignore synthetic pointer capture edge cases
  }
}

function handleWidgetPointerMove(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) return;

  const dx = event.clientX - dragState.startClientX;
  const dy = event.clientY - dragState.startClientY;

  if (!dragState.hasMoved) {
    if (Math.hypot(dx, dy) < DRAG_ACTIVATION_PX) return;
    dragState.hasMoved = true;
    syncHeroSlotReserve(dragState.el, true);
    dragState.el.dataset.customPos = 'true';
    dragState.el.style.left = `${Math.round(dragState.startLeft)}px`;
    dragState.el.style.top = `${Math.round(dragState.startTop)}px`;
    dragState.el.classList.add('is-widget-dragging');
  }

  const snapped = computeSnappedPosition(
    dragState.startLeft + dx,
    dragState.startTop + dy,
    dragState.width,
    dragState.height,
    dragState.siblingRects
  );

  dragState.currentX = snapped.x;
  dragState.currentY = snapped.y;
  const tx = Math.round(snapped.x - dragState.startLeft);
  const ty = Math.round(snapped.y - dragState.startTop);
  dragState.el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
  updateGuideLines(snapped.guideX, snapped.guideY);

  if (dragState.el.dataset.widgetId === 'clock') {
    setClockVignetteCoords(
      Math.round(snapped.x + dragState.width / 2),
      Math.round(snapped.y + dragState.height / 2)
    );
  }
}

function formatSizeBadge(id, sizeObj) {
  if (id === 'search') return `${Math.round(sizeObj.width)}px`;
  return `${Math.round(sizeObj.scale * 100)}%`;
}

function finishActiveResize() {
  if (!resizeState) return;
  const { el, handle, id, hasResized, nextSize, pointerId } = resizeState;
  el.classList.remove('is-widget-resizing');
  delete handle.dataset.resizeVal;
  try {
    if (handle.hasPointerCapture(pointerId)) {
      handle.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore pointer capture release errors
  }
  resizeState = null;

  if (!hasResized || !nextSize) return;

  const nextSizes = {
    ...(appSettings?.widgetSizes && typeof appSettings.widgetSizes === 'object'
      ? appSettings.widgetSizes
      : {}),
    [id]: nextSize
  };

  let nextPositions = appSettings?.widgetPositions;
  if (el.dataset.customPos === 'true') {
    const rect = el.getBoundingClientRect();
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    nextPositions = {
      ...(nextPositions && typeof nextPositions === 'object' ? nextPositions : {}),
      [id]: {
        cx: Number(((rect.left + rect.width / 2) / vw).toFixed(4)),
        cy: Number(((rect.top + rect.height / 2) / vh).toFixed(4))
      }
    };
  }

  if (onSettingsPatchCb) {
    onSettingsPatchCb({ widgetSizes: nextSizes, widgetPositions: nextPositions }).then((updated) => {
      appSettings = updated;
      applyVisualVariables(updated);
    });
  }
}

function handleResizePointerDown(event) {
  const handle = event.target.closest('.widget-resize-handle');
  if (!isEditMode || event.button !== 0 || !handle) return;
  const widget = handle.closest('[data-widget-id]');
  if (!widget || widget.hidden) return;

  event.preventDefault();
  event.stopPropagation();
  selectWidgetForEdit(widget);

  const id = widget.dataset.widgetId;
  const rect = widget.getBoundingClientRect();
  const savedSize = appSettings?.widgetSizes?.[id];
  const startWidth =
    id === 'search'
      ? (savedSize?.width || Math.round(rect.width) || DEFAULT_SEARCH_WIDTH)
      : rect.width;
  const startScale = id === 'search' ? 1 : (savedSize?.scale || 1);

  widget.classList.add('is-widget-resizing');
  handle.dataset.resizeVal =
    id === 'search' ? `${Math.round(startWidth)}px` : `${Math.round(startScale * 100)}%`;

  resizeState = {
    el: widget,
    handle,
    id,
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startWidth,
    startScale,
    startLeft: rect.left,
    startRight: rect.right,
    startTop: rect.top,
    anchorRight: widget.dataset.align === 'right',
    hasResized: false,
    nextSize: null
  };

  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // Ignore pointer capture errors
  }
}

function handleResizePointerMove(event) {
  if (!resizeState || event.pointerId !== resizeState.pointerId) return;
  const {
    el,
    handle,
    id,
    startClientX,
    startClientY,
    startWidth,
    startScale,
    startLeft,
    startRight,
    startTop,
    anchorRight
  } = resizeState;

  const dx = event.clientX - startClientX;
  const dy = event.clientY - startClientY;
  if (!resizeState.hasResized && Math.hypot(dx, dy) < DRAG_ACTIVATION_PX) return;
  resizeState.hasResized = true;

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (id === 'search') {
    const isCustom = el.dataset.customPos === 'true';
    const maxAllowed = isCustom
      ? Math.min(820, vw - startLeft - VIEWPORT_PAD)
      : Math.min(820, vw - VIEWPORT_PAD * 2);
    const deltaW = isCustom ? dx : dx * 2;
    const width = Math.round(clamp(startWidth + deltaW, 260, Math.max(260, maxAllowed)));
    el.style.setProperty('--search-width', `${width}px`);
    resizeState.nextSize = { width };
    handle.dataset.resizeVal = formatSizeBadge(id, resizeState.nextSize);
    return;
  }

  const { min, max } = getScaleBounds(id);
  const delta = (dx + dy) / 2;
  const scale = Number(clamp(startScale + delta / 180, min, max).toFixed(3));
  el.style.setProperty('--widget-scale', String(scale));
  resizeState.nextSize = { scale };
  handle.dataset.resizeVal = formatSizeBadge(id, resizeState.nextSize);

  if (el.dataset.customPos === 'true') {
    const newW = el.offsetWidth;
    const newH = el.offsetHeight;
    const desiredLeft = anchorRight ? startRight - newW : startLeft;
    const nx = Math.round(clamp(desiredLeft, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vw - newW - VIEWPORT_PAD)));
    const ny = Math.round(clamp(startTop, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vh - newH - VIEWPORT_PAD)));
    el.style.left = `${nx}px`;
    el.style.top = `${ny}px`;
    if (id === 'clock') {
      setClockVignetteCoords(Math.round(nx + newW / 2), Math.round(ny + newH / 2));
    }
  }
}

export function isLayoutEditMode() {
  return isEditMode;
}

export function setLayoutEditMode(enabled) {
  const next = Boolean(enabled);
  if (next === isEditMode) return;

  if (next) {
    overlayCtrl?.closeAll();
    document.dispatchEvent(new CustomEvent('aether:close-popovers'));
    document.body.classList.remove('is-zen');
  } else {
    finishActiveDrag();
    finishActiveResize();
    selectWidgetForEdit(null);
  }

  isEditMode = next;
  document.body.classList.toggle('is-layout-edit', isEditMode);
  if (dom.editBar) dom.editBar.hidden = !isEditMode;
  dom.editTriggerBtn?.setAttribute('aria-pressed', String(isEditMode));
  document.dispatchEvent(new CustomEvent('aether:layout-change', { detail: { editing: isEditMode } }));
}

export function toggleLayoutEditMode() {
  setLayoutEditMode(!isEditMode);
}

export async function resetWidgetPositions() {
  finishActiveDrag();
  finishActiveResize();
  applyWidgetSizes({});
  applyWidgetPositions({});
  if (onSettingsPatchCb) {
    const updated = await onSettingsPatchCb({ widgetPositions: {}, widgetSizes: {} });
    appSettings = updated;
    applyVisualVariables(updated);
  }
  showToast('Widget layout and sizes reset');
}

export function syncLayoutSettings(settings) {
  appSettings = settings;
  if (!dragState && !resizeState) {
    applyWidgetSizes(settings.widgetSizes);
    applyWidgetPositions(settings.widgetPositions);
  }
}

function attachResizeHandles(widgets) {
  widgets.forEach((el) => {
    if (el.querySelector(':scope > .widget-resize-handle')) return;
    const handle = document.createElement('button');
    handle.className = 'widget-resize-handle';
    handle.type = 'button';
    handle.tabIndex = -1;
    handle.setAttribute('aria-label', `Resize ${el.dataset.widgetLabel || 'widget'}`);
    handle.title = 'Drag to resize · Double-click to reset size';
    el.appendChild(handle);
  });
}

export function initLayout(settings, onSettingsPatch, overlayController) {
  appSettings = settings;
  onSettingsPatchCb = onSettingsPatch;
  overlayCtrl = overlayController;

  dom.widgets = getAllWidgets();
  dom.vignette = document.getElementById('hero-vignette');
  dom.editBar = document.getElementById('layout-edit-bar');
  dom.editTriggerBtn = document.getElementById('layout-edit-btn');
  dom.doneBtn = document.getElementById('layout-done-btn');
  dom.resetBtn = document.getElementById('layout-reset-btn');
  dom.guideV = document.getElementById('guide-line-v');
  dom.guideH = document.getElementById('guide-line-h');

  const appShell = document.getElementById('app-shell');

  attachResizeHandles(dom.widgets);
  applyWidgetSizes(settings.widgetSizes);
  applyWidgetPositions(settings.widgetPositions);

  dom.editTriggerBtn?.addEventListener('click', () => {
    toggleLayoutEditMode();
  });

  dom.doneBtn?.addEventListener('click', () => {
    setLayoutEditMode(false);
    showToast('Widget layout saved');
  });

  dom.resetBtn?.addEventListener('click', () => {
    resetWidgetPositions();
  });

  // Intercept inner widget clicks & HTML5 dock dragging while rearranging layout
  appShell?.addEventListener(
    'click',
    (event) => {
      if (isEditMode && event.target.closest('[data-widget-id]')) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );

  appShell?.addEventListener(
    'dragstart',
    (event) => {
      if (isEditMode && event.target.closest('[data-widget-id]')) {
        event.preventDefault();
      }
    },
    true
  );

  appShell?.addEventListener('pointerdown', handleResizePointerDown);
  appShell?.addEventListener('pointerdown', handleWidgetPointerDown);
  appShell?.addEventListener('dblclick', async (event) => {
    if (!isEditMode) return;
    const handle = event.target.closest('.widget-resize-handle');
    if (handle) {
      event.preventDefault();
      event.stopPropagation();
      const widget = handle.closest('[data-widget-id]');
      if (!widget) return;
      const id = widget.dataset.widgetId;
      const nextSizes = { ...(appSettings?.widgetSizes || {}) };
      if (!(id in nextSizes)) return;
      delete nextSizes[id];
      applyWidgetSizes(nextSizes);
      applyWidgetPositions(appSettings?.widgetPositions);
      if (onSettingsPatchCb) {
        const updated = await onSettingsPatchCb({ widgetSizes: nextSizes });
        appSettings = updated;
        applyVisualVariables(updated);
      }
      showToast(`Reset ${widget.dataset.widgetLabel || id} size`);
      return;
    }

    const widget = event.target.closest('[data-widget-id]');
    if (!widget) return;
    event.preventDefault();
    const id = widget.dataset.widgetId;
    const nextPositions = { ...(appSettings?.widgetPositions || {}) };
    const nextSizes = { ...(appSettings?.widgetSizes || {}) };
    if (!(id in nextPositions) && !(id in nextSizes)) return;
    delete nextPositions[id];
    delete nextSizes[id];
    applyWidgetSizes(nextSizes);
    applyWidgetPositions(nextPositions);
    if (onSettingsPatchCb) {
      const updated = await onSettingsPatchCb({
        widgetPositions: nextPositions,
        widgetSizes: nextSizes
      });
      appSettings = updated;
      applyVisualVariables(updated);
    }
    showToast(`Reset ${widget.dataset.widgetLabel || id}`);
  });

  window.addEventListener('keydown', (event) => {
    if (!isEditMode || !selectedWidgetId) return;
    const deltaMap = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    const dir = deltaMap[event.key];
    if (!dir) return;
    const widget = getAllWidgets().find((el) => el.dataset.widgetId === selectedWidgetId);
    if (!widget || widget.hidden) return;

    event.preventDefault();
    const step = event.shiftKey ? 10 : 2;
    const rect = widget.getBoundingClientRect();
    syncHeroSlotReserve(widget, true);
    widget.dataset.customPos = 'true';
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const nx = Math.round(clamp(rect.left + dir[0] * step, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vw - rect.width - VIEWPORT_PAD)));
    const ny = Math.round(clamp(rect.top + dir[1] * step, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vh - rect.height - VIEWPORT_PAD)));
    widget.style.left = `${nx}px`;
    widget.style.top = `${ny}px`;
    commitWidgetPosition(widget, nx, ny, rect.width, rect.height);
  });

  window.addEventListener('pointermove', (event) => {
    handleResizePointerMove(event);
    handleWidgetPointerMove(event);
  });
  window.addEventListener('pointerup', () => {
    finishActiveResize();
    finishActiveDrag();
  });
  window.addEventListener('pointercancel', () => {
    finishActiveResize();
    finishActiveDrag();
  });

  window.addEventListener('resize', () => {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!dragState && !resizeState) {
        applyWidgetSizes(appSettings?.widgetSizes);
        applyWidgetPositions(appSettings?.widgetPositions);
      }
    }, 60);
  });

  if (typeof ResizeObserver === 'function') {
    let roRafId = 0;
    const ro = new ResizeObserver(() => {
      if (
        dragState ||
        resizeState ||
        !appSettings?.widgetPositions ||
        Object.keys(appSettings.widgetPositions).length === 0
      ) {
        return;
      }
      if (roRafId) window.cancelAnimationFrame(roRafId);
      roRafId = window.requestAnimationFrame(() => {
        roRafId = 0;
        if (!dragState && !resizeState) {
          applyWidgetPositions(appSettings?.widgetPositions);
        }
      });
    });
    dom.widgets.forEach((el) => ro.observe(el));
  }
}
