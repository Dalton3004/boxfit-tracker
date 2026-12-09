'use strict';

window.BoxfitApp = (() => {
  const {
    WORKOUT_PLAN, todayISO, getWeekDatesISO, getDayIdFromISO, getDayObjFromISO, escapeHtml
  } = window.BoxfitData;
  const { ensureDailyLog } = window.BoxfitStorage;

  let state = window.BoxfitStorage.loadStateSync();

  function getState() {
    return state;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function switchView(viewId) {
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    const target = document.getElementById('view-' + viewId);
    if (target) target.classList.add('active');
    document.querySelectorAll('.nav-tab, .mobile-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewId);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectDate(isoDate) {
    state.selectedDate = isoDate;
    window.BoxfitStorage.saveState(state);
    renderAll();
  }

  function buildRingSVG(pct, color) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = 27;
    const c = 2 * Math.PI * r;
    const offset = c - (clamped / 100) * c;
    return `
      <div class="ring-wrap">
        <svg class="ring-svg" viewBox="0 0 68 68">
          <circle class="ring-bg" cx="34" cy="34" r="${r}" />
          <circle class="ring-fg" cx="34" cy="34" r="${r}" stroke="${color}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
        </svg>
        <span class="ring-label">${clamped}%</span>
      </div>
    `;
  }

  function renderDayStrips() {
    const selISO = state.selectedDate || todayISO();
    const today = todayISO();
    const weekDates = getWeekDatesISO(today);

    ['dash-day-strip', 'meal-day-strip'].forEach(containerId => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = weekDates.map(wd => {
        const log = state.dailyLogs[wd.iso];
        const doneCount = (log?.meals?.desayuno ? 1 : 0) + (log?.meals?.post_entreno ? 1 : 0);
        return `
          <button type="button" class="day-pill ${wd.iso === today ? 'today' : ''} ${selISO === wd.iso ? 'active' : ''}" onclick="BoxfitApp.selectDate('${wd.iso}')">
            <span class="d-name">${wd.short}</span>
            <span class="d-date">${wd.iso.slice(5)}</span>
            <span class="d-sub">${doneCount}/2 comidas</span>
          </button>
        `;
      }).join('');
    });
  }

  function renderDashboard() {
    const selISO = state.selectedDate || todayISO();
    const today = todayISO();
    const dayObj = getDayObjFromISO(selISO);
    const dayId = getDayIdFromISO(selISO);

    // 1. Workout status for today
    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId) || WORKOUT_PLAN[0];
    const wStats = window.BoxfitWorkout.getWorkoutDayStats(state, wDay, today);
    const pendingSets = Math.max(0, wStats.total - wStats.done);

    document.getElementById('dash-workout-sub').textContent = `${wDay.dayLabel}: ${wDay.title}`;
    document.getElementById('dash-workout-ring').innerHTML = buildRingSVG(wStats.pct, '#ff6b2c');
    document.getElementById('dash-workout-bar').style.width = `${wStats.pct}%`;
    document.getElementById('dash-workout-sets').textContent = `${wStats.done} / ${wStats.total} series (${pendingSets} pendientes)`;

    // 2. Nutrition adherence for selected date
    const log = state.dailyLogs[selISO] || { steps: 0, meals: { desayuno: false, post_entreno: false } };
    const dayDone = ['desayuno', 'post_entreno'].filter(k => log.meals?.[k]).length;
    const dayPct = Math.round((dayDone / 2) * 100);
    const weekMeals = window.BoxfitNutrition.getWeeklyMealStats(state, selISO);
    const macros = window.BoxfitNutrition.getDayMacrosSummary(state, selISO);

    document.getElementById('dash-meal-sub').textContent = `${dayDone} de 2 comidas (${dayObj.name}) · ${macros.doneP}g prot`;
    document.getElementById('dash-meal-ring').innerHTML = buildRingSVG(dayPct, '#a3e635');
    document.getElementById('dash-meal-bar').style.width = `${dayPct}%`;
    document.getElementById('dash-week-meal-sub').textContent = `Semana: ${weekMeals.pct}% (${weekMeals.done}/${weekMeals.total})`;

    // 3. Steps (NEAT)
    const steps = log.steps || 0;
    const goal = state.stepsGoal || 9000;
    const sPct = Math.min(100, Math.round((steps / goal) * 100));

    document.getElementById('steps-goal-label').textContent = goal.toLocaleString('es-ES');
    document.getElementById('steps-goal-select').value = String(goal);
    document.getElementById('dash-steps-val').textContent = steps.toLocaleString('es-ES');
    document.getElementById('dash-steps-dayname').textContent = `${dayObj.name} (${selISO.slice(5)})`;
    document.getElementById('dash-steps-ring').innerHTML = buildRingSVG(sPct, steps >= goal ? '#a3e635' : '#38bdf8');
    const sBar = document.getElementById('dash-steps-bar');
    sBar.style.width = `${sPct}%`;
    sBar.className = `progress-fill ${steps >= goal ? 'lime' : 'blue'}`;

    // 4. Cheat Meals (week-scoped) & Latest Bodyweight & Weekly Summary
    const weekCheats = window.BoxfitNutrition.getWeekCheatMeals(state, selISO);
    const limit = state.cheatLimit || 2;
    const remaining = Math.max(0, limit - weekCheats.length);
    document.getElementById('dash-cheat-count').textContent = `${weekCheats.length} / ${limit}`;
    const badge = document.getElementById('dash-cheat-badge');
    if (weekCheats.length >= limit) {
      badge.textContent = 'Completo';
      badge.className = 'badge badge-red';
      document.getElementById('dash-cheat-note').textContent = `Cupo semanal (${weekMeals.weekKey}) completo.`;
    } else {
      badge.textContent = `${remaining} disp.`;
      badge.className = 'badge badge-amber';
      document.getElementById('dash-cheat-note').textContent = `Disponible(s): ${remaining} en ${weekMeals.weekKey}.`;
    }

    const bwLogs = state.bodyweightLogs || [];
    const latestBW = bwLogs.length ? bwLogs[bwLogs.length - 1] : null;
    document.getElementById('dash-bw-val').textContent = latestBW ? `${latestBW.weight} kg` : '-- kg';
    document.getElementById('dash-bw-sub').textContent = latestBW ? `Último: ${latestBW.date}` : 'Sin registros aún';

    const weekDates = getWeekDatesISO(today);
    const weekSessionsCount = weekDates.filter(wd => (state.dailyLogs[wd.iso]?.workoutsCompleted || []).length > 0).length;
    const weekStepsTotal = weekDates.reduce((acc, wd) => acc + (state.dailyLogs[wd.iso]?.steps || 0), 0);
    document.getElementById('dash-weekly-summary').textContent =
      `${weekSessionsCount}/4 entrenos · ${weekMeals.pct}% comidas · ${weekStepsTotal.toLocaleString('es-ES')} pasos`;

    // Contextual coach message
    const coachEl = document.getElementById('dash-coach-msg');
    if (coachEl) {
      let msg = '🥊 Listo para entrenar. Mantén el agarre neutro en empujes y tirones.';
      if (wStats.pct === 100 && dayDone === 2 && steps >= goal) {
        msg = '🏆 ¡Día perfecto! Entreno, nutrición y meta de pasos cumplidos al 100%.';
      } else if (wStats.pct === 100) {
        msg = `🔥 Entrenamiento completado (${wStats.volume.toLocaleString('es-ES')} kg movidos). No olvides tus comidas y pasos.`;
      } else if (wStats.done > 0) {
        msg = `💪 Llevas ${wStats.done} de ${wStats.total} series en ${wDay.dayLabel}. ¡Sigue con el mismo foco!`;
      } else if (steps >= goal) {
        msg = '👟 Meta de pasos superada hoy. Excelente actividad NEAT.';
      }
      coachEl.textContent = msg;
    }

    // Quick meals checklist
    document.getElementById('dash-quick-day').textContent = `${dayObj.name} (${selISO.slice(5)})`;
    const quickEl = document.getElementById('dash-quick-meals');
    const labels = { desayuno: 'Desayuno', post_entreno: 'Merienda Post-Entreno' };
    quickEl.innerHTML = ['desayuno', 'post_entreno'].map(type => {
      const checked = !!(log.meals?.[type]);
      const mealObj = state.customMeals[dayId][type];
      return `
        <label class="meal-card ${checked ? 'done' : ''}" style="cursor:pointer;">
          <div class="meal-header">
            <span class="meal-type">${labels[type]}</span>
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="BoxfitNutrition.toggleMeal('${selISO}', '${type}')" style="width:20px;height:20px;accent-color:var(--accent-lime);" />
          </div>
          <div class="meal-dish" style="font-size:14px;">${escapeHtml(mealObj.dish)}</div>
          <div class="macro-chips">
            <span class="macro-chip">${mealObj.kcal || 0} kcal</span>
            <span class="macro-chip">${mealObj.protein || 0}g P</span>
          </div>
        </label>
      `;
    }).join('');
  }

  function addSteps(delta) {
    const selISO = state.selectedDate || todayISO();
    const log = ensureDailyLog(state, selISO);
    log.steps = Math.max(0, (log.steps || 0) + delta);
    window.BoxfitStorage.saveState(state);
    renderAll();
  }

  function setCustomSteps() {
    const inp = document.getElementById('custom-steps-input');
    const val = parseInt(inp.value, 10);
    if (!isNaN(val) && val >= 0) {
      const selISO = state.selectedDate || todayISO();
      const log = ensureDailyLog(state, selISO);
      log.steps = val;
      inp.value = '';
      window.BoxfitStorage.saveState(state);
      renderAll();
      showToast('Pasos actualizados');
    } else {
      showToast('Ingresa un número válido de pasos');
    }
  }

  function updateStepsGoal(val) {
    state.stepsGoal = Math.max(1000, parseInt(val, 10) || 9000);
    window.BoxfitStorage.saveState(state);
    renderAll();
  }

  function renderConfig() {
    const infoEl = document.getElementById('config-storage-info');
    if (!infoEl) return;
    const photosCount = window.BoxfitStorage.getPhotos().length;
    const sessionsCount = Object.keys(state.workoutSessions || {}).length;
    const daysCount = Object.keys(state.dailyLogs || {}).length;
    const migrated = state.meta?.migratedFrom ? `Sí (desde ${state.meta.migratedFrom})` : 'No necesaria';

    infoEl.innerHTML = `
      <div class="grid-4">
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">Esquema</div>
          <div style="font-size:18px; font-weight:800;">v${window.BoxfitStorage.SCHEMA_VERSION}</div>
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">Días registrados</div>
          <div style="font-size:18px; font-weight:800;">${daysCount}</div>
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">Sesiones</div>
          <div style="font-size:18px; font-weight:800;">${sessionsCount}</div>
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">Fotos (IndexedDB)</div>
          <div style="font-size:18px; font-weight:800;">${photosCount}</div>
        </div>
      </div>
      <div class="card-subtitle mt-12">Migración previa: <strong>${escapeHtml(migrated)}</strong></div>
    `;
  }

  async function exportJSONBackup() {
    try {
      const payload = await window.BoxfitStorage.exportAllData(state);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boxfit-tracker-backup-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      state.meta.lastBackupAt = Date.now();
      window.BoxfitStorage.saveState(state);
      showToast('📦 Copia de seguridad JSON descargada');
    } catch (e) {
      showToast('Error al exportar copia de seguridad');
    }
  }

  function triggerImportBackup() {
    const fileInput = document.getElementById('import-backup-file');
    const file = fileInput?.files?.[0];
    if (!file) {
      showToast('Selecciona un archivo .json primero');
      return;
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!confirm('¿Restaurar esta copia de seguridad? Se creará un respaldo automático de tus datos actuales antes de importar.')) {
          return;
        }
        state = await window.BoxfitStorage.importBackupObject(parsed);
        fileInput.value = '';
        renderAll();
        showToast('✅ Copia de seguridad restaurada correctamente');
      } catch (err) {
        showToast(`⚠️ Archivo inválido: ${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  function resetCurrentWeekOnly() {
    if (!confirm('¿Reiniciar las series de hoy y las comidas/pasos de esta semana? Tu historial de cargas, calendario antiguo y fotos se conservarán.')) {
      return;
    }
    const weekDates = getWeekDatesISO(todayISO());
    weekDates.forEach(wd => {
      const log = state.dailyLogs[wd.iso];
      if (log) {
        log.steps = 0;
        log.meals = { desayuno: false, post_entreno: false };
      }
    });
    const today = todayISO();
    WORKOUT_PLAN.forEach(w => {
      delete state.workoutSessions[`${today}__${w.id}`];
    });
    window.BoxfitStorage.saveState(state);
    renderAll();
    showToast('↺ Semana actual reiniciada');
  }

  async function wipeAllData() {
    if (!confirm('⚠️ ¿Borrar TODOS tus registros, historial, gráficas y fotos? Esta acción no se puede deshacer.')) {
      return;
    }
    state = await window.BoxfitStorage.wipeAllStorage();
    renderAll();
    showToast('🗑️ Datos restablecidos de fábrica');
  }

  function renderAll() {
    renderDayStrips();
    renderDashboard();
    window.BoxfitWorkout.render(state);
    window.BoxfitNutrition.render(state);
    window.BoxfitCalendar.render(state);
    window.BoxfitProgress.render(state);
    renderConfig();
  }

  function init() {
    window.BoxfitTimer.init();
    renderAll();
    window.BoxfitStorage.initPhotos().then(() => {
      renderAll();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    getState,
    showToast,
    switchView,
    selectDate,
    addSteps,
    setCustomSteps,
    updateStepsGoal,
    exportJSONBackup,
    triggerImportBackup,
    resetCurrentWeekOnly,
    wipeAllData,
    renderAll
  };
})();
