'use strict';

window.BoxfitCalendar = (() => {
  const { MONTH_NAMES, WORKOUT_PLAN, todayISO, escapeHtml } = window.BoxfitData;
  const { ensureDailyLog } = window.BoxfitStorage;

  function getDaySummary(state, isoDate) {
    const log = state.dailyLogs[isoDate] || { steps: 0, meals: { desayuno: false, post_entreno: false }, postureDone: {}, postureHabits: {}, note: '', workoutsCompleted: [] };
    const mealsDone = (log.meals?.desayuno ? 1 : 0) + (log.meals?.post_entreno ? 1 : 0);

    const postureExCount = Object.values(log.postureDone || {}).filter(Boolean).length;
    const postureHabCount = Object.values(log.postureHabits || {}).filter(Boolean).length;

    const sessions = Object.values(state.workoutSessions || {}).filter(s => s && s.date === isoDate && s.completedSets > 0);
    const totalSetsDone = sessions.reduce((acc, s) => acc + (s.completedSets || 0), 0);
    const totalVolume = sessions.reduce((acc, s) => acc + (s.totalVolume || 0), 0);

    const bw = (state.bodyweightLogs || []).filter(b => b.date === isoDate);
    const meas = (state.bodyMeasurements || []).filter(m => m.date === isoDate);
    const cheats = (state.cheatMeals || []).filter(c => c.date === isoDate);
    const photos = (window.BoxfitStorage.getPhotos() || []).filter(p => p.date === isoDate);

    const exLogs = [];
    WORKOUT_PLAN.forEach(w => {
      w.exercises.forEach(ex => {
        (state.exerciseHistory[ex.id] || []).forEach(item => {
          if (item.date === isoDate) {
            exLogs.push({ name: ex.name, weight: item.weight, reps: item.reps });
          }
        });
      });
    });

    const workouts = new Set(log.workoutsCompleted || []);
    sessions.forEach(s => workouts.add(s.dayLabel));

    return {
      isoDate,
      steps: log.steps || 0,
      waterMl: log.waterMl || 0,
      mealsDone,
      postureExCount,
      postureHabCount,
      note: log.note || '',
      workouts: Array.from(workouts),
      sessions,
      totalSetsDone,
      totalVolume: Math.round(totalVolume * 10) / 10,
      bw,
      meas,
      cheats,
      photos,
      exLogs
    };
  }

  function matchesFilter(sum, filter) {
    if (filter === 'all') return true;
    if (filter === 'workout') return sum.workouts.length > 0 || sum.exLogs.length > 0;
    if (filter === 'meals') return sum.mealsDone > 0;
    if (filter === 'steps') return sum.steps > 0;
    if (filter === 'posture') return sum.postureExCount > 0 || sum.postureHabCount > 0;
    if (filter === 'bw') return sum.bw.length > 0 || sum.meas.length > 0;
    if (filter === 'photos') return sum.photos.length > 0;
    if (filter === 'cheat') return sum.cheats.length > 0;
    return true;
  }

  function changeMonth(delta) {
    const state = window.BoxfitApp.getState();
    let m = state.calMonth + delta;
    let y = state.calYear;
    while (m < 0) { m += 12; y--; }
    while (m > 11) { m -= 12; y++; }
    state.calMonth = m;
    state.calYear = y;
    window.BoxfitStorage.saveState(state);
    render(state);
  }

  function changeYear(delta) {
    const state = window.BoxfitApp.getState();
    state.calYear += delta;
    window.BoxfitStorage.saveState(state);
    render(state);
  }

  function goToday() {
    const state = window.BoxfitApp.getState();
    const now = new Date();
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    state.calSelectedDate = todayISO();
    window.BoxfitStorage.saveState(state);
    render(state);
  }

  function selectDate(isoDate) {
    const state = window.BoxfitApp.getState();
    state.calSelectedDate = isoDate;
    window.BoxfitStorage.saveState(state);
    render(state);
  }

  function setFilter(filter) {
    const state = window.BoxfitApp.getState();
    state.calFilter = filter;
    window.BoxfitStorage.saveState(state);
    render(state);
  }

  function saveDayNote(isoDate, val) {
    const state = window.BoxfitApp.getState();
    const log = ensureDailyLog(state, isoDate);
    log.note = String(val || '').trim();
    window.BoxfitStorage.saveState(state);
    render(state);
    window.BoxfitApp.showToast('Nota del día guardada');
  }

  function render(state) {
    const y = state.calYear;
    const m = state.calMonth;
    const filter = state.calFilter || 'all';

    const titleEl = document.getElementById('cal-month-title');
    if (titleEl) titleEl.textContent = `${MONTH_NAMES[m]} ${y}`;

    const filtersEl = document.getElementById('cal-filters');
    if (filtersEl) {
      const filterDefs = [
        { id: 'all', label: 'Todos' },
        { id: 'workout', label: '🥊 Entrenos' },
        { id: 'posture', label: '🧍 Postura' },
        { id: 'meals', label: '🍽️ Comidas' },
        { id: 'steps', label: '👟 Pasos' },
        { id: 'bw', label: '⚖️ Corporal' },
        { id: 'photos', label: '📸 Fotos' },
        { id: 'cheat', label: '🍔 Cheat' }
      ];
      filtersEl.innerHTML = filterDefs.map(f => `
        <button type="button" class="filter-pill ${filter === f.id ? 'active' : ''}" onclick="BoxfitCalendar.setFilter('${f.id}')">
          ${f.label}
        </button>
      `).join('');
    }

    const firstDay = new Date(y, m, 1);
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const todayStr = todayISO();

    let html = '';
    for (let i = 0; i < startOffset; i++) {
      html += `<div class="cal-cell empty"></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const sum = getDaySummary(state, iso);
      const visible = matchesFilter(sum, filter);

      const dots = [];
      if ((filter === 'all' || filter === 'workout') && (sum.workouts.length || sum.exLogs.length)) dots.push('🥊');
      if ((filter === 'all' || filter === 'posture') && (sum.postureExCount > 0 || sum.postureHabCount > 0)) dots.push('🧍');
      if ((filter === 'all' || filter === 'meals') && sum.mealsDone > 0) dots.push(`🍽️${sum.mealsDone}`);
      if ((filter === 'all' || filter === 'steps') && sum.steps > 0) dots.push('👟');
      if ((filter === 'all' || filter === 'bw') && (sum.bw.length || sum.meas.length)) dots.push('⚖️');
      if ((filter === 'all' || filter === 'photos') && sum.photos.length) dots.push('📸');
      if ((filter === 'all' || filter === 'cheat') && sum.cheats.length) dots.push('🍔');
      if (filter === 'all' && sum.note) dots.push('📝');

      const opacityStyle = (!visible && filter !== 'all') ? 'opacity:0.28;' : '';
      html += `
        <div class="cal-cell ${iso === todayStr ? 'today' : ''} ${iso === state.calSelectedDate ? 'selected' : ''}" style="${opacityStyle}" onclick="BoxfitCalendar.selectDate('${iso}')">
          <div class="cal-day-num">${d}</div>
          <div class="cal-dots">${dots.join(' ')}</div>
        </div>
      `;
    }

    const gridEl = document.getElementById('cal-grid');
    if (gridEl) gridEl.innerHTML = html;
    renderDetail(state);
  }

  function renderDetail(state) {
    const iso = state.calSelectedDate || todayISO();
    const sum = getDaySummary(state, iso);
    const detailEl = document.getElementById('cal-detail-card');
    if (!detailEl) return;

    const workoutText = sum.workouts.length
      ? sum.workouts.map(w => `<span class="badge badge-orange">${escapeHtml(w)}</span>`).join(' ')
      : '<span class="card-subtitle">Sin sesión marcada</span>';

    const sessionMeta = sum.totalSetsDone > 0
      ? `<div class="card-subtitle mt-12">${sum.totalSetsDone} series · ${sum.totalVolume.toLocaleString('es-ES')} kg movidos</div>`
      : '';

    const exLogsHtml = sum.exLogs.length
      ? sum.exLogs.map(l => `<div style="font-size:12px; padding:5px 0; border-bottom:1px solid rgba(255,255,255,0.06);">• ${escapeHtml(l.name)}: <strong>${l.weight} kg × ${l.reps} reps</strong></div>`).join('')
      : '<div class="card-subtitle">No registraste marcas de fuerza en esta fecha.</div>';

    const bwHtml = sum.bw.length
      ? sum.bw.map(b => `<span class="badge badge-blue">${b.weight} kg</span>`).join(' ')
      : '<span class="card-subtitle">Sin peso</span>';

    const measHtml = sum.meas.length
      ? sum.meas.map(m => `<div class="card-subtitle" style="margin-top:6px;">📏 Cintura: <strong>${m.waist ?? '--'}</strong> · Pecho: <strong>${m.chest ?? '--'}</strong> · Brazos: <strong>${m.arms ?? '--'}</strong> cm</div>`).join('')
      : '';

    const photosHtml = sum.photos.length
      ? `<div class="photo-grid">${sum.photos.map(ph => `
          <div class="photo-card">
            <img class="photo-thumb" style="height:140px;" src="${escapeHtml(ph.dataUrl)}" alt="${escapeHtml(ph.note)}" onclick="BoxfitProgress.openPhotoModal('${escapeHtml(ph.id)}')" />
            <div class="photo-meta">
              <span class="badge badge-blue" style="align-self:flex-start;">${ph.category === 'posture' ? 'Postura · ' + escapeHtml(ph.angle || '') : 'Físico'}</span>
              <span style="color:var(--text-secondary);">${escapeHtml(ph.note)}</span>
            </div>
          </div>`).join('')}</div>`
      : '<div class="card-subtitle">Sin fotos adjuntas en esta fecha.</div>';

    detailEl.innerHTML = `
      <div class="card-header">
        <div>
          <div class="card-title">📋 Resumen del ${escapeHtml(iso)}</div>
          <div class="card-subtitle">Registro histórico real de esta fecha</div>
        </div>
        ${sum.cheats.length ? `<span class="badge badge-amber">🍔 ${sum.cheats.length} Cheat Meal</span>` : ''}
      </div>

      <div class="grid-4 mb-16">
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">🥊 Rutina y Series</div>
          <div class="mt-12">${workoutText}</div>
          ${sessionMeta}
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">🧍 Rutina Postural</div>
          <div style="font-size:15px; font-weight:800; margin-top:8px;">${sum.postureExCount} ejercicios · ${sum.postureHabCount} hábitos</div>
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">🍽️ Comidas &amp; 👟 Pasos</div>
          <div style="font-size:15px; font-weight:800; margin-top:8px;">${sum.mealsDone}/2 comidas · ${sum.steps.toLocaleString('es-ES')} pasos</div>
          <div class="card-subtitle" style="margin-top:4px;">💧 ${(sum.waterMl / 1000).toFixed(1)} L agua</div>
        </div>
        <div style="background:var(--bg-surface); padding:12px; border-radius:12px; border:1px solid var(--border);">
          <div class="card-subtitle">⚖️ Registros Corporales</div>
          <div class="mt-12">${bwHtml}</div>
          ${measHtml}
        </div>
      </div>

      <div class="mb-16">
        <div style="font-size:13px; font-weight:700; margin-bottom:6px;">📝 Nota personal del día</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <input id="cal-day-note-input" type="text" class="input-inline" style="flex:1; min-width:220px;" value="${escapeHtml(sum.note)}" placeholder="Ej. Buen descanso, hombros más sueltos..." />
          <button type="button" class="btn btn-sm btn-primary" onclick="BoxfitCalendar.saveDayNote('${escapeHtml(iso)}', document.getElementById('cal-day-note-input').value)">Guardar Nota</button>
        </div>
      </div>

      <div class="mb-16">
        <div style="font-size:13px; font-weight:700; margin-bottom:6px;">🏋️ Marcas de Fuerza Registradas</div>
        ${exLogsHtml}
      </div>

      <div>
        <div style="font-size:13px; font-weight:700; margin-bottom:6px;">📸 Fotos de Progreso</div>
        ${photosHtml}
      </div>
    `;
  }

  return {
    getDaySummary,
    changeMonth,
    changeYear,
    goToday,
    selectDate,
    setFilter,
    saveDayNote,
    render
  };
})();
