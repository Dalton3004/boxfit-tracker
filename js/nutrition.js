'use strict';

window.BoxfitNutrition = (() => {
  const {
    MEAL_SWAPS, todayISO, getWeekDatesISO, getISOWeekKey,
    getDayIdFromISO, getDayObjFromISO, escapeHtml, uid
  } = window.BoxfitData;
  const { ensureDailyLog } = window.BoxfitStorage;

  let editingMealCtx = null;
  let lastCheatClickTs = 0;

  function getWeeklyMealStats(state, refISO = todayISO()) {
    const weekDates = getWeekDatesISO(refISO);
    let done = 0;
    const total = weekDates.length * 2;
    weekDates.forEach(wd => {
      const log = state.dailyLogs[wd.iso];
      if (log?.meals?.desayuno) done++;
      if (log?.meals?.post_entreno) done++;
    });
    return {
      done,
      total,
      pct: total ? Math.round((done / total) * 100) : 0,
      weekKey: getISOWeekKey(refISO)
    };
  }

  function getPreviousWeekMealStats(state, refISO = todayISO()) {
    const prevISO = window.BoxfitData.addDaysISO(refISO, -7);
    return getWeeklyMealStats(state, prevISO);
  }

  function getMonthlyMealStats(state, refISO = todayISO()) {
    const d = window.BoxfitData.parseISO(refISO);
    const y = d.getFullYear();
    const m = d.getMonth();
    const today = window.BoxfitData.parseISO(todayISO());
    const isCurrentMonth = today.getFullYear() === y && today.getMonth() === m;
    const daysCount = isCurrentMonth ? today.getDate() : new Date(y, m + 1, 0).getDate();

    let done = 0;
    const total = daysCount * 2;
    for (let day = 1; day <= daysCount; day++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const log = state.dailyLogs[iso];
      if (log?.meals?.desayuno) done++;
      if (log?.meals?.post_entreno) done++;
    }
    return {
      done,
      total,
      pct: total ? Math.round((done / total) * 100) : 0
    };
  }

  function getWeekCheatMeals(state, refISO = todayISO()) {
    const wk = getISOWeekKey(refISO);
    return (state.cheatMeals || []).filter(c => (c.weekKey || getISOWeekKey(c.date)) === wk);
  }

  function getDayMacrosSummary(state, isoDate) {
    const dayId = getDayIdFromISO(isoDate);
    const log = state.dailyLogs[isoDate] || {};
    const meals = state.customMeals[dayId];
    const types = ['desayuno', 'post_entreno'];

    let planKcal = 0, planP = 0, planC = 0, planF = 0, planFiber = 0;
    let doneKcal = 0, doneP = 0, doneC = 0, doneF = 0, doneFiber = 0;

    types.forEach(t => {
      const m = meals?.[t];
      if (!m) return;
      planKcal += Number(m.kcal) || 0;
      planP += Number(m.protein) || 0;
      planC += Number(m.carbs) || 0;
      planF += Number(m.fats) || 0;
      planFiber += Number(m.fiber) || 0;
      if (log?.meals?.[t]) {
        doneKcal += Number(m.kcal) || 0;
        doneP += Number(m.protein) || 0;
        doneC += Number(m.carbs) || 0;
        doneF += Number(m.fats) || 0;
        doneFiber += Number(m.fiber) || 0;
      }
    });

    doneFiber += Number(log.fiberBonus || 0);

    return {
      planKcal, planP, planC, planF, planFiber,
      doneKcal, doneP, doneC, doneF, doneFiber,
      waterMl: Number(log.waterMl || 0)
    };
  }

  function renderProfilePanel(state) {
    const np = state.nutritionProfile || {};
    const t = np.targets || { kcal: 2400, protein: 160, carbs: 260, fats: 70, fiber: 30, waterLiters: 2.5 };

    const ageInp = document.getElementById('nutr-age');
    const hInp = document.getElementById('nutr-height');
    const wInp = document.getElementById('nutr-weight');
    const actInp = document.getElementById('nutr-activity');
    const freqInp = document.getElementById('nutr-freq');
    if (ageInp && np.age) ageInp.value = np.age;
    if (hInp && np.heightCm) hInp.value = np.heightCm;
    if (wInp && np.weightKg) wInp.value = np.weightKg;
    if (actInp) actInp.value = np.activityLevel || 'moderate';
    if (freqInp) freqInp.value = String(np.trainFreq || 4);

    const targetsSummary = document.getElementById('nutr-targets-summary');
    if (targetsSummary) {
      targetsSummary.innerHTML = np.calculated
        ? `
          <span class="badge badge-orange">🎯 ${t.kcal} kcal/día (Recomposición suave)</span>
          <span class="badge badge-lime">🥩 ${t.protein}g Prot</span>
          <span class="badge badge-blue">🍚 ${t.carbs}g Carb · 🥑 ${t.fats}g Grasas</span>
          <span class="badge badge-amber">🥦 ${t.fiber}g Fibra · 💧 ${t.waterLiters}L agua</span>
        `
        : '<span class="card-subtitle">Ingresa tu edad, altura, peso, actividad y frecuencia arriba para calcular tus objetivos personalizados de recomposición (sin déficits agresivos).</span>';
    }
  }

  function calculateNutritionTargets() {
    const state = window.BoxfitApp.getState();
    const age = parseInt(document.getElementById('nutr-age').value, 10);
    const heightCm = parseFloat(document.getElementById('nutr-height').value);
    const weightKg = parseFloat(document.getElementById('nutr-weight').value);
    const activityLevel = document.getElementById('nutr-activity').value;
    const trainFreq = parseInt(document.getElementById('nutr-freq').value, 10) || 4;

    if (!age || age < 14 || age > 90 || !heightCm || heightCm < 120 || heightCm > 230 || !weightKg || weightKg < 40 || weightKg > 200) {
      window.BoxfitApp.showToast('Completa edad, altura (cm) y peso (kg) válidos antes de calcular');
      return;
    }

    // Mifflin-St Jeor + NEAT/training factor with gentle recomposition (-180 kcal max, never aggressive)
    const bmr = (10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5;
    const actMult = activityLevel === 'sedentary' ? 1.32 : activityLevel === 'light' ? 1.45 : activityLevel === 'moderate' ? 1.55 : 1.68;
    const freqBonus = trainFreq >= 5 ? 100 : trainFreq >= 3 ? 40 : 0;
    const tdee = Math.round(bmr * actMult + freqBonus);
    const targetKcal = Math.max(1750, tdee - 180); // Gentle recomp deficit

    const protein = Math.round(weightKg * 2.0);
    const fats = Math.round(weightKg * 0.8);
    const remainingKcal = Math.max(200, targetKcal - (protein * 4 + fats * 9));
    const carbs = Math.round(remainingKcal / 4);
    const fiber = Math.max(25, Math.round((targetKcal / 1000) * 14));
    const waterLiters = Math.round((weightKg * 0.038) * 10) / 10;

    state.nutritionProfile = {
      age,
      heightCm,
      weightKg,
      activityLevel,
      trainFreq,
      calculated: true,
      targets: { kcal: targetKcal, protein, carbs, fats, fiber, waterLiters }
    };

    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(`🎯 Objetivos calculados: ${targetKcal} kcal · ${protein}g proteína`);
  }

  function addWater(deltaMl) {
    const state = window.BoxfitApp.getState();
    const selISO = state.selectedDate || todayISO();
    const log = ensureDailyLog(state, selISO);
    log.waterMl = Math.max(0, (log.waterMl || 0) + deltaMl);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function addFiberBonus(deltaG) {
    const state = window.BoxfitApp.getState();
    const selISO = state.selectedDate || todayISO();
    const log = ensureDailyLog(state, selISO);
    log.fiberBonus = Math.max(0, (log.fiberBonus || 0) + deltaG);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function render(state) {
    const selISO = state.selectedDate || todayISO();
    const dayId = getDayIdFromISO(selISO);
    const dayObj = getDayObjFromISO(selISO);
    const log = state.dailyLogs[selISO] || { meals: { desayuno: false, post_entreno: false }, waterMl: 0, fiberBonus: 0 };

    const dayDone = ['desayuno', 'post_entreno'].filter(k => log.meals?.[k]).length;
    const dayPct = Math.round((dayDone / 2) * 100);
    const weekStats = getWeeklyMealStats(state, selISO);
    const prevWeekStats = getPreviousWeekMealStats(state, selISO);
    const monthStats = getMonthlyMealStats(state, selISO);
    const macros = getDayMacrosSummary(state, selISO);
    const targets = state.nutritionProfile?.targets || { kcal: 2400, protein: 160, carbs: 260, fats: 70, fiber: 30, waterLiters: 2.5 };

    document.getElementById('meals-day-pct').textContent = `${dayPct}%`;
    document.getElementById('meals-day-label').textContent = `${dayObj.name} (${selISO.slice(5)})`;
    document.getElementById('meals-day-bar').style.width = `${dayPct}%`;

    document.getElementById('meals-week-pct').textContent = `${weekStats.pct}%`;
    document.getElementById('meals-week-count').textContent = `${weekStats.done}/${weekStats.total}`;
    document.getElementById('meals-week-bar').style.width = `${weekStats.pct}%`;

    const diffWeek = weekStats.pct - prevWeekStats.pct;
    const diffStr = diffWeek === 0 ? 'igual que sem. anterior' : `${diffWeek > 0 ? '+' : ''}${diffWeek}% vs sem. anterior`;
    const compEl = document.getElementById('meals-week-comp');
    if (compEl) compEl.textContent = `Mes actual: ${monthStats.pct}% (${monthStats.done}/${monthStats.total}) · ${diffStr}`;

    const macrosBar = document.getElementById('meals-macros-summary');
    if (macrosBar) {
      macrosBar.innerHTML = `
        <span class="macro-chip">🔥 ${macros.doneKcal} / ${targets.kcal} kcal</span>
        <span class="macro-chip">🥩 ${macros.doneP} / ${targets.protein}g Prot</span>
        <span class="macro-chip">🍚 ${macros.doneC} / ${targets.carbs}g Carb</span>
        <span class="macro-chip">🥑 ${macros.doneF} / ${targets.fats}g Grasas</span>
        <span class="macro-chip">🥦 ${macros.doneFiber} / ${targets.fiber}g Fibra</span>
      `;
    }

    // Hydration & Fiber card
    const waterL = (macros.waterMl / 1000).toFixed(2).replace(/\.00$/, '');
    const waterTargetMl = Math.round((targets.waterLiters || 2.5) * 1000);
    const waterPct = Math.min(100, Math.round((macros.waterMl / waterTargetMl) * 100));
    const waterValEl = document.getElementById('meals-water-val');
    const waterBarEl = document.getElementById('meals-water-bar');
    const fiberValEl = document.getElementById('meals-fiber-val');
    if (waterValEl) waterValEl.textContent = `${waterL} L / ${targets.waterLiters} L (${waterPct}%)`;
    if (waterBarEl) waterBarEl.style.width = `${waterPct}%`;
    if (fiberValEl) fiberValEl.textContent = `${macros.doneFiber}g / ${targets.fiber}g`;

    renderProfilePanel(state);

    // Week-scoped Cheat Meals
    const weekCheats = getWeekCheatMeals(state, selISO);
    const limitSelect = document.getElementById('cheat-limit-select');
    if (limitSelect) limitSelect.value = String(state.cheatLimit);
    document.getElementById('meals-cheat-val').textContent = `${weekCheats.length} / ${state.cheatLimit}`;
    document.getElementById('meals-cheat-status').textContent =
      weekCheats.length >= state.cheatLimit
        ? `Límite alcanzado (${weekStats.weekKey})`
        : `Disponible (${state.cheatLimit - weekCheats.length} restante en ${weekStats.weekKey})`;

    const histEl = document.getElementById('cheat-history-list');
    if (histEl) {
      histEl.innerHTML = weekCheats.length
        ? `Esta semana: ${weekCheats.map(c => `<span class="badge badge-amber">${escapeHtml(c.date.slice(5))}</span>`).join(' ')}`
        : 'Sin cheat meals registrados esta semana.';
      if ((state.cheatMeals || []).length > weekCheats.length) {
        histEl.innerHTML += `<div style="margin-top:6px; font-size:11px; color:var(--text-muted);">Historial total: ${state.cheatMeals.length} registro(s).</div>`;
      }
    }

    const labels = { desayuno: 'Desayuno', post_entreno: 'Merienda Post-Entreno' };
    const gridEl = document.getElementById('meals-grid');
    if (!gridEl) return;

    gridEl.innerHTML = ['desayuno', 'post_entreno'].map(type => {
      const checked = !!(log.meals?.[type]);
      const mealObj = state.customMeals[dayId][type];
      return `
        <div class="meal-card ${checked ? 'done' : ''}">
          <div class="meal-header">
            <label class="meal-check">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="BoxfitNutrition.toggleMeal('${selISO}', '${type}')" />
              <span class="meal-type">${labels[type]}</span>
            </label>
            <button type="button" class="btn btn-sm" onclick="BoxfitNutrition.openMealModal('${dayId}', '${type}')">✏️ Cambiar</button>
          </div>
          <div class="meal-dish">${escapeHtml(mealObj.dish)}</div>
          <div class="macro-chips">
            <span class="macro-chip">🔥 ${mealObj.kcal || 0} kcal</span>
            <span class="macro-chip">🥩 ${mealObj.protein || 0}g P</span>
            <span class="macro-chip">🍚 ${mealObj.carbs || 0}g C</span>
            <span class="macro-chip">🥑 ${mealObj.fats || 0}g G</span>
            <span class="macro-chip">🥦 ${mealObj.fiber || 5}g Fib</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function toggleMeal(isoDate, type) {
    const state = window.BoxfitApp.getState();
    const log = ensureDailyLog(state, isoDate);
    log.meals[type] = !log.meals[type];
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function registerCheatMeal() {
    const now = Date.now();
    if (now - lastCheatClickTs < 2000) return;
    lastCheatClickTs = now;

    const state = window.BoxfitApp.getState();
    const selISO = state.selectedDate || todayISO();
    const weekCheats = getWeekCheatMeals(state, selISO);

    if (weekCheats.length >= state.cheatLimit) {
      window.BoxfitApp.showToast('Ya alcanzaste tu límite de Cheat Meal de esta semana');
      return;
    }

    const dayObj = getDayObjFromISO(selISO);
    state.cheatMeals.push({
      id: uid('cheat'),
      date: selISO,
      weekKey: getISOWeekKey(selISO),
      dayLabel: dayObj.short,
      note: '',
      ts: now
    });

    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(`🍔 Cheat Meal registrado (${selISO})`);
  }

  function undoCheatMeal() {
    const state = window.BoxfitApp.getState();
    const selISO = state.selectedDate || todayISO();
    const wk = getISOWeekKey(selISO);
    const idx = [...state.cheatMeals].reverse().findIndex(c => (c.weekKey || getISOWeekKey(c.date)) === wk);
    if (idx === -1) {
      window.BoxfitApp.showToast('No hay cheat meals esta semana para deshacer');
      return;
    }
    const realIdx = state.cheatMeals.length - 1 - idx;
    state.cheatMeals.splice(realIdx, 1);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('Último Cheat Meal de la semana eliminado');
  }

  function updateCheatLimit(val) {
    const state = window.BoxfitApp.getState();
    state.cheatLimit = Math.max(1, Math.min(7, parseInt(val, 10) || 2));
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function openMealModal(dayId, type) {
    const state = window.BoxfitApp.getState();
    editingMealCtx = { dayId, type };
    const labels = { desayuno: 'Desayuno', post_entreno: 'Merienda Post-Entreno' };
    const dayObj = window.BoxfitData.DAYS.find(d => d.id === dayId);
    const cur = state.customMeals[dayId][type];

    document.getElementById('meal-modal-title').textContent = `Editar ${labels[type]} (${dayObj.name})`;
    document.getElementById('custom-meal-input').value = cur.dish || '';
    document.getElementById('custom-meal-kcal').value = cur.kcal || 450;
    document.getElementById('custom-meal-p').value = cur.protein || 30;
    document.getElementById('custom-meal-c').value = cur.carbs || 50;
    document.getElementById('custom-meal-f').value = cur.fats || 12;

    const optsEl = document.getElementById('meal-swap-options');
    optsEl.innerHTML = '';
    MEAL_SWAPS[type].forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swap-option';
      btn.innerHTML = `<strong>${escapeHtml(opt.dish)}</strong><div class="text-muted" style="font-size:11px; margin-top:2px;">${opt.kcal} kcal · ${opt.protein}g P · ${opt.carbs}g C · ${opt.fats}g G · ${opt.fiber || 5}g Fib</div>`;
      btn.addEventListener('click', () => applyMealSwap(opt));
      optsEl.appendChild(btn);
    });

    document.getElementById('meal-modal').classList.add('open');
  }

  function applyMealSwap(opt) {
    if (!editingMealCtx) return;
    const state = window.BoxfitApp.getState();
    const { dayId, type } = editingMealCtx;
    state.customMeals[dayId][type] = {
      dish: opt.dish,
      macros: `~${opt.protein}g P · ${opt.kcal} kcal`,
      kcal: opt.kcal,
      protein: opt.protein,
      carbs: opt.carbs,
      fats: opt.fats,
      fiber: opt.fiber || 5
    };
    window.BoxfitStorage.saveState(state);
    closeMealModal();
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('Plato actualizado');
  }

  function saveCustomMeal() {
    const val = document.getElementById('custom-meal-input').value.trim();
    if (!val || !editingMealCtx) return;
    const kcal = Math.max(0, parseInt(document.getElementById('custom-meal-kcal').value, 10) || 0);
    const protein = Math.max(0, parseInt(document.getElementById('custom-meal-p').value, 10) || 0);
    const carbs = Math.max(0, parseInt(document.getElementById('custom-meal-c').value, 10) || 0);
    const fats = Math.max(0, parseInt(document.getElementById('custom-meal-f').value, 10) || 0);

    const state = window.BoxfitApp.getState();
    const { dayId, type } = editingMealCtx;
    state.customMeals[dayId][type] = {
      dish: val,
      macros: `~${protein}g P · ${kcal} kcal`,
      kcal,
      protein,
      carbs,
      fats,
      fiber: state.customMeals[dayId][type]?.fiber || 5
    };
    window.BoxfitStorage.saveState(state);
    closeMealModal();
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('Plato personalizado guardado');
  }

  function closeMealModal() {
    document.getElementById('meal-modal').classList.remove('open');
    editingMealCtx = null;
  }

  return {
    getWeeklyMealStats,
    getPreviousWeekMealStats,
    getMonthlyMealStats,
    getWeekCheatMeals,
    getDayMacrosSummary,
    calculateNutritionTargets,
    addWater,
    addFiberBonus,
    render,
    toggleMeal,
    registerCheatMeal,
    undoCheatMeal,
    updateCheatLimit,
    openMealModal,
    applyMealSwap,
    saveCustomMeal,
    closeMealModal
  };
})();
