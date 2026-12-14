const MAX_DPR = 1.25;
const FRAME_INTERVAL_MS = 32; // ~30 FPS cap to keep CPU/GPU load minimal

const EFFECT_LIMITS = Object.freeze({
  sakura: 22,
  rain: 28,
  fireflies: 18,
  embers: 22
});

const pauseReasons = new Set();
let reducedMotion = false;
let motionSettings = null;
let canvasEl = null;
let ctx = null;
let width = 0;
let height = 0;
let dpr = 1;
let rafId = 0;
let lastTickMs = 0;
let lastDrawMs = 0;
let activeCanvasEffect = 'off';
const particles = [];

function createParticle(effect, widthPx, heightPx, randomY = false) {
  if (effect === 'rain') {
    return {
      x: Math.random() * (widthPx + 80) - 40,
      y: randomY ? Math.random() * heightPx : -20 - Math.random() * 120,
      len: 14 + Math.random() * 20,
      speedY: 480 + Math.random() * 340,
      speedX: -65 - Math.random() * 40,
      alpha: 0.16 + Math.random() * 0.24
    };
  }

  if (effect === 'fireflies') {
    return {
      x: Math.random() * widthPx,
      y: Math.random() * heightPx,
      r: 1.3 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 18,
      vy: (Math.random() - 0.5) * 14,
      phase: Math.random() * Math.PI * 2,
      pulseSpeed: 1.1 + Math.random() * 1.4
    };
  }

  if (effect === 'embers') {
    return {
      x: Math.random() * widthPx,
      y: randomY ? Math.random() * heightPx : heightPx + Math.random() * 60,
      r: 1.2 + Math.random() * 2.2,
      vy: -(24 + Math.random() * 38),
      vx: (Math.random() - 0.5) * 22,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.45
    };
  }

  // sakura petals
  return {
    x: Math.random() * (widthPx + 100) - 50,
    y: randomY ? Math.random() * heightPx : -20 - Math.random() * 90,
    w: 6 + Math.random() * 6,
    h: 4 + Math.random() * 4,
    vy: 28 + Math.random() * 34,
    vx: 14 + Math.random() * 22,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 1.8,
    swayPhase: Math.random() * Math.PI * 2,
    alpha: 0.38 + Math.random() * 0.36
  };
}

function resizeCanvas() {
  if (!canvasEl) return;
  dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  width = Math.max(1, window.innerWidth);
  height = Math.max(1, window.innerHeight);
  canvasEl.width = Math.round(width * dpr);
  canvasEl.height = Math.round(height * dpr);
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function populateParticles(effect) {
  particles.length = 0;
  const count = EFFECT_LIMITS[effect] || 0;
  for (let i = 0; i < count; i += 1) {
    particles.push(createParticle(effect, width || 1280, height || 720, true));
  }
}

function clearCanvas() {
  if (!ctx || !canvasEl) return;
  ctx.clearRect(0, 0, width || canvasEl.width, height || canvasEl.height);
}

function drawFrame(dt, nowSec) {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);

  if (activeCanvasEffect === 'rain') {
    ctx.strokeStyle = 'rgba(205, 226, 255, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += p.speedX * dt;
      p.y += p.speedY * dt;
      if (p.y > height + 30 || p.x < -60) {
        Object.assign(p, createParticle('rain', width, height, false));
      }
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.speedX * 0.032, p.y + p.len);
    }
    ctx.stroke();
    return;
  }

  if (activeCanvasEffect === 'fireflies') {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += (p.vx + Math.sin(nowSec * 0.7 + p.phase) * 7) * dt;
      p.y += (p.vy + Math.cos(nowSec * 0.6 + p.phase) * 6) * dt;
      if (p.x < -20) p.x = width + 20;
      if (p.x > width + 20) p.x = -20;
      if (p.y < -20) p.y = height + 20;
      if (p.y > height + 20) p.y = -20;

      const glow = 0.18 + 0.55 * (0.5 + 0.5 * Math.sin(nowSec * p.pulseSpeed + p.phase));
      ctx.fillStyle = `rgba(195, 240, 255, ${glow.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (activeCanvasEffect === 'embers') {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += (p.vx + Math.sin(nowSec * 1.4 + p.swayPhase) * 14) * dt;
      p.y += p.vy * dt;
      if (p.y < -20) {
        Object.assign(p, createParticle('embers', width, height, false));
      }
      ctx.fillStyle = `rgba(255, 166, 92, ${p.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // sakura
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.x += (p.vx + Math.sin(nowSec * 1.2 + p.swayPhase) * 16) * dt;
    p.y += p.vy * dt;
    p.rot += p.vRot * dt;
    if (p.y > height + 20 || p.x > width + 50) {
      Object.assign(p, createParticle('sakura', width, height, false));
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = `rgba(255, 198, 221, ${p.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.w * 0.5, p.h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function tick(now) {
  rafId = 0;
  if (!shouldRunCanvas()) {
    return;
  }

  if (now - lastTickMs >= FRAME_INTERVAL_MS) {
    const dt = lastDrawMs ? Math.min(0.05, (now - lastDrawMs) / 1000) : 0.032;
    lastTickMs = now;
    lastDrawMs = now;
    drawFrame(dt, now * 0.001);
  }

  rafId = window.requestAnimationFrame(tick);
}

function shouldRunCanvas() {
  return (
    Boolean(canvasEl && ctx) &&
    Boolean(motionSettings?.liveEnabled) &&
    motionSettings?.liveSource === 'motion' &&
    Boolean(EFFECT_LIMITS[activeCanvasEffect]) &&
    pauseReasons.size === 0 &&
    !reducedMotion
  );
}

function stopLoop({ clear = false } = {}) {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  lastTickMs = 0;
  lastDrawMs = 0;
  if (clear) {
    clearCanvas();
  }
}

function syncMotionState() {
  const isMotionMode =
    Boolean(motionSettings?.liveEnabled) && motionSettings?.liveSource === 'motion';
  const effect = isMotionMode ? motionSettings?.motionEffect || 'sakura' : 'off';

  const useDrift = isMotionMode && effect === 'drift' && !reducedMotion;
  document.body.classList.toggle('is-motion-drift', useDrift);
  document.body.classList.toggle('is-motion-paused', pauseReasons.size > 0);

  const nextCanvasEffect = isMotionMode && EFFECT_LIMITS[effect] ? effect : 'off';
  if (nextCanvasEffect !== activeCanvasEffect) {
    activeCanvasEffect = nextCanvasEffect;
    if (activeCanvasEffect === 'off') {
      particles.length = 0;
      if (canvasEl) canvasEl.classList.remove('is-active');
      stopLoop({ clear: true });
      return;
    }
    resizeCanvas();
    populateParticles(activeCanvasEffect);
  }

  if (shouldRunCanvas()) {
    if (canvasEl) canvasEl.classList.add('is-active');
    if (!rafId) {
      lastTickMs = 0;
      lastDrawMs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  } else {
    if (activeCanvasEffect === 'off' && canvasEl) {
      canvasEl.classList.remove('is-active');
    }
    stopLoop({ clear: activeCanvasEffect === 'off' });
  }
}

export function setMotionPauseReason(reason, paused) {
  if (!reason) return;
  if (paused) {
    pauseReasons.add(reason);
  } else {
    pauseReasons.delete(reason);
  }
  syncMotionState();
}

export function syncMotionSettings(settings) {
  motionSettings = settings;
  syncMotionState();
}

export function getMotionStatus() {
  return {
    activeCanvasEffect,
    running: Boolean(rafId),
    drift: document.body.classList.contains('is-motion-drift'),
    pauseReasons: Array.from(pauseReasons),
    particleCount: particles.length
  };
}

export function initMotion(settings) {
  motionSettings = settings;
  canvasEl = document.getElementById('wallpaper-motion-canvas');
  ctx = canvasEl ? canvasEl.getContext('2d') : null;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotion = mq.matches;
  mq.addEventListener('change', (event) => {
    reducedMotion = event.matches;
    syncMotionState();
  });

  window.addEventListener(
    'resize',
    () => {
      if (activeCanvasEffect !== 'off') {
        resizeCanvas();
      }
    },
    { passive: true }
  );

  resizeCanvas();
  syncMotionState();
}
