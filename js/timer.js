'use strict';

window.BoxfitTimer = (() => {
  const TIMER_KEY = 'boxfit_timer_v4';
  let timerInterval = null;
  let timerState = {
    remainingSec: 90,
    presetSec: 90,
    running: false,
    endAt: null
  };

  function loadTimer() {
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.presetSec === 'number') timerState.presetSec = parsed.presetSec;
      if (parsed.running && typeof parsed.endAt === 'number') {
        const diff = Math.ceil((parsed.endAt - Date.now()) / 1000);
        if (diff > 0) {
          timerState.running = true;
          timerState.endAt = parsed.endAt;
          timerState.remainingSec = diff;
          ensureInterval();
        } else {
          timerState.running = false;
          timerState.endAt = null;
          timerState.remainingSec = 0;
          saveTimer();
        }
      } else if (typeof parsed.remainingSec === 'number') {
        timerState.remainingSec = Math.max(0, parsed.remainingSec);
        timerState.running = false;
        timerState.endAt = null;
      }
    } catch {}
  }

  function saveTimer() {
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(timerState));
    } catch {}
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function updateUI() {
    const disp = document.getElementById('timer-display');
    const toggleBtn = document.getElementById('timer-toggle-btn');
    if (!disp || !toggleBtn) return;

    disp.textContent = formatTime(timerState.remainingSec);
    disp.classList.toggle('urgent', timerState.running && timerState.remainingSec > 0 && timerState.remainingSec <= 10);
    toggleBtn.textContent = timerState.running ? '⏸' : '▶';
    toggleBtn.title = timerState.running ? 'Pausar temporizador' : 'Iniciar temporizador';
  }

  function playBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.22, 0.44].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = idx === 2 ? 1046 : 880;
        gain.gain.setValueAtTime(0.2, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.18);
      });
    } catch {}
  }

  function sendNotification() {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      try {
        new Notification('BOXFIT TRACKER', {
          body: '⏱ ¡Descanso terminado! Siguiente serie.',
          tag: 'boxfit-rest-timer'
        });
      } catch {}
    }
  }

  function onComplete() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerState.running = false;
    timerState.endAt = null;
    timerState.remainingSec = 0;
    saveTimer();
    updateUI();
    playBeep();
    sendNotification();
    if (window.BoxfitApp?.showToast) {
      window.BoxfitApp.showToast('⏱ ¡Descanso terminado! Siguiente serie');
    }
  }

  function syncTick() {
    if (!timerState.running || !timerState.endAt) return;
    const diff = Math.ceil((timerState.endAt - Date.now()) / 1000);
    if (diff <= 0) {
      onComplete();
    } else if (diff !== timerState.remainingSec) {
      timerState.remainingSec = diff;
      updateUI();
    }
  }

  function ensureInterval() {
    clearInterval(timerInterval);
    timerInterval = setInterval(syncTick, 250);
  }

  function start(sec) {
    const duration = Math.max(5, parseInt(sec, 10) || 90);
    timerState.presetSec = duration;
    timerState.remainingSec = duration;
    timerState.endAt = Date.now() + duration * 1000;
    timerState.running = true;
    saveTimer();
    updateUI();
    ensureInterval();
  }

  function toggle() {
    if (timerState.running) {
      syncTick();
      clearInterval(timerInterval);
      timerInterval = null;
      timerState.running = false;
      timerState.endAt = null;
      saveTimer();
      updateUI();
    } else {
      const sec = timerState.remainingSec > 0 ? timerState.remainingSec : timerState.presetSec;
      timerState.remainingSec = sec;
      timerState.endAt = Date.now() + sec * 1000;
      timerState.running = true;
      saveTimer();
      updateUI();
      ensureInterval();
    }
  }

  function reset() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerState.running = false;
    timerState.endAt = null;
    timerState.remainingSec = timerState.presetSec || 90;
    saveTimer();
    updateUI();
  }

  function requestNotificationPermission() {
    if (typeof Notification === 'undefined') {
      window.BoxfitApp?.showToast('Notificaciones no soportadas en este navegador');
      return;
    }
    Notification.requestPermission().then(perm => {
      window.BoxfitApp?.showToast(
        perm === 'granted' ? '🔔 Notificaciones activadas' : 'Notificaciones bloqueadas'
      );
    });
  }

  function init() {
    loadTimer();
    updateUI();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncTick();
    });
    window.addEventListener('focus', syncTick);
  }

  return {
    init,
    start,
    toggle,
    reset,
    updateUI,
    requestNotificationPermission
  };
})();
