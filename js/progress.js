'use strict';

window.BoxfitProgress = (() => {
  const {
    WORKOUT_PLAN, POSTURE_EXERCISES, POSTURE_HABITS, todayISO, addDaysISO, getWeekDatesISO, escapeHtml, uid
  } = window.BoxfitData;
  const { computeEpley1RM } = window.BoxfitStorage;

  let activePeriod = '30d';
  let activeExMetric = 'weight';
  let compareSelection = [];

  function filterByPeriod(items, dateKey = 'date') {
    if (!Array.isArray(items)) return [];
    if (activePeriod === 'all') return items;
    const days = activePeriod === '7d' ? 7 : activePeriod === '30d' ? 30 : 90;
    const cutoff = addDaysISO(todayISO(), -days);
    return items.filter(it => it && it[dateKey] >= cutoff);
  }

  function setPeriod(p) {
    activePeriod = p;
    render(window.BoxfitApp.getState());
  }

  function setExMetric(m) {
    activeExMetric = m;
    renderExerciseChart(window.BoxfitApp.getState());
  }

  function buildSVGLineChart(points, color, unitLabel, emptyMsg) {
    if (!points.length) {
      return `
        <div style="height:175px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; color:var(--text-muted); font-size:13px; text-align:center; padding:12px;">
          <span style="font-size:22px;">📉</span>
          <span>${escapeHtml(emptyMsg || 'Aún no hay registros en este período.')}</span>
        </div>
      `;
    }

    const w = 480, h = 185, padL = 42, padR = 18, padT = 22, padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const vals = points.map(p => p.val);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (minV === maxV) { minV = Math.max(0, minV - 2); maxV += 2; }
    const range = maxV - minV || 1;

    const coords = points.map((p, i) => {
      const x = points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
      const y = padT + plotH - ((p.val - minV) / range) * plotH;
      return { x, y, ...p };
    });

    const polyPoints = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPoints = `${coords[0].x.toFixed(1)},${padT + plotH} ${polyPoints} ${coords[coords.length - 1].x.toFixed(1)},${padT + plotH}`;

    const gridLines = [0, 0.5, 1].map(frac => {
      const y = padT + plotH - frac * plotH;
      const valText = (minV + frac * range).toFixed(1).replace(/\.0$/, '');
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#263042" stroke-dasharray="3,3" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10">${valText}</text>
      `;
    }).join('');

    const gradId = `grad-${color.replace(/[^a-zA-Z0-9]/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
    const dots = coords.map((c, idx) => {
      const showLabel = coords.length <= 8 || idx === 0 || idx === coords.length - 1 || idx % Math.ceil(coords.length / 6) === 0;
      const tipText = `${c.fullDate || c.label}: ${c.val} ${unitLabel}${c.extra ? ' · ' + c.extra : ''}`;
      return `
        <g class="chart-pt" data-tip="${escapeHtml(tipText)}" style="cursor:pointer;">
          <circle cx="${c.x}" cy="${c.y}" r="9" fill="transparent" />
          <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="${color}" stroke="#070a0f" stroke-width="2" />
          ${coords.length <= 10 ? `<text x="${c.x}" y="${c.y - 9}" text-anchor="middle" fill="#f4f7fc" font-size="10" font-weight="700">${c.val}${unitLabel}</text>` : ''}
        </g>
        ${showLabel ? `<text x="${c.x}" y="${h - 6}" text-anchor="middle" fill="#9aa7bd" font-size="9">${escapeHtml(c.label)}</text>` : ''}
      `;
    }).join('');

    return `
      <div class="chart-tooltip"></div>
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.34" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${gridLines}
        ${coords.length > 1 ? `<polygon points="${areaPoints}" fill="url(#${gradId})" />` : ''}
        ${coords.length > 1 ? `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />` : ''}
        ${dots}
      </svg>
    `;
  }

  function attachChartTooltips(container) {
    if (!container) return;
    const tip = container.querySelector('.chart-tooltip');
    if (!tip) return;
    container.querySelectorAll('.chart-pt').forEach(pt => {
      pt.addEventListener('mouseenter', () => {
        tip.textContent = pt.getAttribute('data-tip') || '';
        tip.style.display = 'block';
        tip.style.top = '8px';
        tip.style.right = '10px';
      });
      pt.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
      pt.addEventListener('click', () => {
        tip.textContent = pt.getAttribute('data-tip') || '';
        tip.style.display = 'block';
        tip.style.top = '8px';
        tip.style.right = '10px';
      });
    });
  }

  function getSelectedProgDayId(state) {
    if (state.selectedProgDayId && WORKOUT_PLAN.some(w => w.id === state.selectedProgDayId)) {
      return state.selectedProgDayId;
    }
    const exId = state.selectedProgExId || WORKOUT_PLAN[0].exercises[0].id;
    const foundDay = WORKOUT_PLAN.find(w => w.exercises.some(e => e.id === exId));
    return foundDay ? foundDay.id : WORKOUT_PLAN[0].id;
  }

  function renderExerciseSelect(state) {
    const tabsEl = document.getElementById('prog-day-tabs');
    const picker = document.getElementById('prog-ex-picker');
    if (!picker || !tabsEl) return;

    const activeDayId = getSelectedProgDayId(state);
    state.selectedProgDayId = activeDayId;
    const w = WORKOUT_PLAN.find(d => d.id === activeDayId) || WORKOUT_PLAN[0];

    tabsEl.innerHTML = WORKOUT_PLAN.map(day => `
      <button type="button" class="prog-day-tab ${day.id === activeDayId ? 'active' : ''}" onclick="BoxfitProgress.selectProgDay('${day.id}')">
        <span class="pdt-day">${escapeHtml(day.dayLabel)}</span>
        <span class="pdt-title">${escapeHtml(day.title)}</span>
      </button>
    `).join('');

    const selectedId = state.selectedProgExId || w.exercises[0].id;
    picker.innerHTML = `
      <div class="prog-day-group">
        <div class="prog-day-header">
          <span class="prog-day-badge">${escapeHtml(w.dayLabel)} · Rutina completa</span>
          <span class="prog-day-title">${w.exercises.length} ejercicios</span>
        </div>
        <div class="prog-ex-list">
          ${w.exercises.map(ex => {
            const hist = state.exerciseHistory[ex.id] || [];
            const last = hist.length ? hist[hist.length - 1] : null;
            const curW = last ? last.weight : (state.weights[ex.id] ?? ex.defaultWeight);
            const curR = last ? last.reps : (state.maxReps[ex.id] ?? ex.defaultReps);
            const isActive = selectedId === ex.id;
            return `
              <button type="button" class="prog-ex-btn ${isActive ? 'active' : ''}" onclick="BoxfitProgress.selectProgExercise('${ex.id}')">
                <span>${escapeHtml(ex.name)}</span>
                <span class="prog-ex-meta">${curW} kg × ${curR}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function selectProgDay(dayId) {
    const state = window.BoxfitApp.getState();
    state.selectedProgDayId = dayId;
    const w = WORKOUT_PLAN.find(d => d.id === dayId) || WORKOUT_PLAN[0];
    if (!w.exercises.some(e => e.id === state.selectedProgExId)) {
      state.selectedProgExId = w.exercises[0].id;
    }
    window.BoxfitStorage.saveState(state);
    renderExerciseSelect(state);
    renderExerciseChart(state);
  }

  function selectProgExercise(exId) {
    const state = window.BoxfitApp.getState();
    state.selectedProgExId = exId;
    window.BoxfitStorage.saveState(state);
    renderExerciseSelect(state);
    renderExerciseChart(state);
  }

  function addBodyweightLog() {
    const state = window.BoxfitApp.getState();
    const inp = document.getElementById('bw-input');
    const dateInp = document.getElementById('bw-date');
    const val = parseFloat(inp.value);
    if (isNaN(val) || val < 25 || val > 250) {
      window.BoxfitApp.showToast('Ingresa un peso corporal válido (25–250 kg)');
      return;
    }
    const date = dateInp.value || todayISO();
    state.bodyweightLogs.push({ id: uid('bw'), date, weight: Math.round(val * 10) / 10 });
    state.bodyweightLogs.sort((a, b) => a.date.localeCompare(b.date));
    inp.value = '';
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(`⚖️ Peso registrado: ${val} kg`);
  }

  function deleteBodyweightLog(id) {
    const state = window.BoxfitApp.getState();
    state.bodyweightLogs = state.bodyweightLogs.filter(b => b.id !== id);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function addBodyMeasurement() {
    const state = window.BoxfitApp.getState();
    const date = document.getElementById('meas-date')?.value || todayISO();
    const waist = parseFloat(document.getElementById('meas-waist')?.value);
    const chest = parseFloat(document.getElementById('meas-chest')?.value);
    const arms = parseFloat(document.getElementById('meas-arms')?.value);

    if (isNaN(waist) && isNaN(chest) && isNaN(arms)) {
      window.BoxfitApp.showToast('Ingresa al menos una medida (cintura, pecho o brazos)');
      return;
    }

    if (!Array.isArray(state.bodyMeasurements)) state.bodyMeasurements = [];
    state.bodyMeasurements.push({
      id: uid('meas'),
      date,
      waist: !isNaN(waist) && waist > 0 ? Math.round(waist * 10) / 10 : null,
      chest: !isNaN(chest) && chest > 0 ? Math.round(chest * 10) / 10 : null,
      arms: !isNaN(arms) && arms > 0 ? Math.round(arms * 10) / 10 : null
    });
    state.bodyMeasurements.sort((a, b) => a.date.localeCompare(b.date));

    document.getElementById('meas-waist').value = '';
    document.getElementById('meas-chest').value = '';
    document.getElementById('meas-arms').value = '';
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('📏 Medidas corporales guardadas');
  }

  function deleteBodyMeasurement(id) {
    const state = window.BoxfitApp.getState();
    state.bodyMeasurements = (state.bodyMeasurements || []).filter(m => m.id !== id);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function quickLogExerciseFromProgress() {
    const state = window.BoxfitApp.getState();
    const exId = state.selectedProgExId || WORKOUT_PLAN[0].exercises[0].id;
    const w = parseFloat(document.getElementById('prog-ex-weight').value);
    const r = parseInt(document.getElementById('prog-ex-reps').value, 10);
    if (isNaN(w) || w < 0 || isNaN(r) || r <= 0) {
      window.BoxfitApp.showToast('Ingresa peso y repeticiones válidos');
      return;
    }
    state.weights[exId] = w;
    state.maxReps[exId] = r;
    if (!Array.isArray(state.exerciseHistory[exId])) state.exerciseHistory[exId] = [];

    const prevBest1RM = state.exerciseHistory[exId].length
      ? Math.max(...state.exerciseHistory[exId].map(h => h.estimated1RM || computeEpley1RM(h.weight, h.reps)))
      : 0;
    const est1RM = computeEpley1RM(w, r);

    state.exerciseHistory[exId].push({
      id: uid('exlog'),
      date: todayISO(),
      weight: w,
      reps: r,
      volume: Math.round(w * r * 10) / 10,
      estimated1RM: est1RM
    });

    document.getElementById('prog-ex-weight').value = '';
    document.getElementById('prog-ex-reps').value = '';
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(
      prevBest1RM > 0 && est1RM > prevBest1RM
        ? `🏆 ¡Nuevo PR! ${w} kg × ${r} reps`
        : `📈 Marca añadida: ${w} kg × ${r} reps`
    );
  }

  function deleteExerciseLog(exId, logId) {
    const state = window.BoxfitApp.getState();
    if (!Array.isArray(state.exerciseHistory[exId])) return;
    state.exerciseHistory[exId] = state.exerciseHistory[exId].filter(item => item.id !== logId);
    window.BoxfitStorage.saveState(state);
    renderExerciseSelect(state);
    renderExerciseChart(state);
  }

  function renderExerciseChart(state) {
    const exId = state.selectedProgExId || WORKOUT_PLAN[0].exercises[0].id;
    state.selectedProgExId = exId;

    const found = window.BoxfitData.findExercise(exId);
    const banner = document.getElementById('prog-selected-banner');
    const prog = window.BoxfitWorkout.getExerciseProgression(state, exId);

    if (banner && found) {
      const curW = state.weights[exId] ?? found.ex.defaultWeight;
      const curR = state.maxReps[exId] ?? found.ex.defaultReps;
      banner.innerHTML = `
        <div>
          <span style="color:var(--accent-orange); font-weight:800;">${escapeHtml(found.day.dayLabel)}</span> ·
          <strong>${escapeHtml(found.ex.name)}</strong>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span class="badge badge-lime">Actual: ${curW} kg × ${curR}</span>
          ${prog.bestWeight ? `<span class="badge badge-amber">🏆 PR: ${prog.bestWeight} kg</span>` : ''}
        </div>
      `;
    }

    const metricTabs = document.getElementById('prog-ex-metric-tabs');
    if (metricTabs) {
      metricTabs.innerHTML = [
        { id: 'weight', label: 'Peso (kg)' },
        { id: 'epley', label: '1RM Est. (kg)' },
        { id: 'reps', label: 'Repeticiones' }
      ].map(t => `
        <button type="button" class="filter-pill ${activeExMetric === t.id ? 'active' : ''}" onclick="BoxfitProgress.setExMetric('${t.id}')">
          ${t.label}
        </button>
      `).join('');
    }

    const fullList = state.exerciseHistory[exId] || [];
    const list = filterByPeriod(fullList, 'date');

    let points = [];
    let unit = 'kg';
    let color = '#a3e635';
    if (activeExMetric === 'weight') {
      points = list.map(it => ({ val: it.weight, label: it.date.slice(5), fullDate: it.date, extra: `${it.reps} reps` }));
    } else if (activeExMetric === 'epley') {
      color = '#ff6b2c';
      points = list.map(it => ({ val: it.estimated1RM || computeEpley1RM(it.weight, it.reps), label: it.date.slice(5), fullDate: it.date, extra: `${it.weight}×${it.reps}` }));
    } else {
      unit = 'r';
      color = '#38bdf8';
      points = list.map(it => ({ val: it.reps, label: it.date.slice(5), fullDate: it.date, extra: `${it.weight} kg` }));
    }

    const box = document.getElementById('ex-chart-box');
    if (box) {
      box.innerHTML = buildSVGLineChart(points, color, unit, 'Registra marcas en tu rutina o arriba para ver la gráfica.');
      attachChartTooltips(box);
    }

    const pillsEl = document.getElementById('ex-history-pills');
    if (pillsEl) {
      pillsEl.innerHTML = [...fullList].reverse().map(item => `
        <span class="history-pill">
          ${escapeHtml(item.date.slice(5))}: <strong>${item.weight}kg × ${item.reps}</strong>
          <button type="button" onclick="BoxfitProgress.deleteExerciseLog('${exId}', '${escapeHtml(item.id)}')" title="Eliminar">×</button>
        </span>
      `).join('');
    }
  }

  function uploadPhysiquePhoto() {
    const fileInput = document.getElementById('physique-file-input');
    const noteInput = document.getElementById('physique-note-input');
    const dateInput = document.getElementById('physique-date-input');
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      window.BoxfitApp.showToast('Selecciona una imagen primero');
      return;
    }

    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = async function () {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.76);

        await window.BoxfitStorage.addPhoto({
          id: uid('ph'),
          date: dateInput?.value || todayISO(),
          category: 'physique',
          angle: 'frontal',
          note: noteInput.value.trim() || 'Registro de cambio físico',
          dataUrl: compressedDataUrl
        });

        fileInput.value = '';
        noteInput.value = '';
        window.BoxfitApp.renderAll();
        window.BoxfitApp.showToast('📸 Foto guardada en IndexedDB');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  async function deletePhysiquePhoto(id) {
    if (!confirm('¿Eliminar esta fotografía de progreso?')) return;
    compareSelection = compareSelection.filter(cid => cid !== id);
    await window.BoxfitStorage.removePhoto(id);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('Foto eliminada');
  }

  function openPhotoModal(id) {
    const ph = window.BoxfitStorage.getPhotos().find(p => p.id === id);
    if (!ph) return;
    document.getElementById('photo-modal-img').src = ph.dataUrl;
    document.getElementById('photo-modal-caption').textContent = `${ph.date} — ${ph.note}`;
    document.getElementById('photo-modal').classList.add('open');
  }

  function closePhotoModal() {
    document.getElementById('photo-modal').classList.remove('open');
  }

  function toggleComparePhoto(id) {
    if (compareSelection.includes(id)) {
      compareSelection = compareSelection.filter(c => c !== id);
    } else {
      if (compareSelection.length >= 2) compareSelection.shift();
      compareSelection.push(id);
    }
    renderPhysiqueGallery();
  }

  function openCompareModal() {
    if (compareSelection.length < 2) {
      window.BoxfitApp.showToast('Selecciona 2 fotos para comparar');
      return;
    }
    const photos = window.BoxfitStorage.getPhotos('physique');
    const p1 = photos.find(p => p.id === compareSelection[0]);
    const p2 = photos.find(p => p.id === compareSelection[1]);
    if (!p1 || !p2) return;

    const ordered = [p1, p2].sort((a, b) => a.date.localeCompare(b.date));
    document.getElementById('compare-left-img').src = ordered[0].dataUrl;
    document.getElementById('compare-left-cap').textContent = `${ordered[0].date} — ${ordered[0].note}`;
    document.getElementById('compare-right-img').src = ordered[1].dataUrl;
    document.getElementById('compare-right-cap').textContent = `${ordered[1].date} — ${ordered[1].note}`;
    document.getElementById('compare-modal').classList.add('open');
  }

  function closeCompareModal() {
    document.getElementById('compare-modal').classList.remove('open');
  }

  function renderPhysiqueGallery() {
    const gallery = document.getElementById('physique-gallery');
    const compareBtn = document.getElementById('btn-compare-photos');
    if (!gallery) return;

    const photos = window.BoxfitStorage.getPhotos('physique');
    if (compareBtn) {
      compareBtn.style.display = photos.length >= 2 ? 'inline-flex' : 'none';
      compareBtn.textContent = `🔍 Comparar (${compareSelection.length}/2)`;
    }

    if (!photos.length) {
      gallery.innerHTML = '<div class="card-subtitle mt-12">Sin fotos aún. Sube tu primera foto para documentar tu cambio físico.</div>';
      return;
    }

    gallery.innerHTML = photos.map(ph => {
      const isCmp = compareSelection.includes(ph.id);
      return `
        <div class="photo-card" style="${isCmp ? 'border-color:var(--accent-orange);' : ''}">
          <img class="photo-thumb" src="${escapeHtml(ph.dataUrl)}" alt="${escapeHtml(ph.note)}" onclick="BoxfitProgress.openPhotoModal('${escapeHtml(ph.id)}')" />
          <div class="photo-meta">
            <strong style="color:var(--accent-orange);">${escapeHtml(ph.date)}</strong>
            <span style="color:var(--text-secondary);">${escapeHtml(ph.note)}</span>
            <div style="display:flex; gap:6px; margin-top:4px;">
              <button type="button" class="btn btn-sm ${isCmp ? 'btn-primary' : ''}" style="flex:1;" onclick="BoxfitProgress.toggleComparePhoto('${escapeHtml(ph.id)}')">
                ${isCmp ? '✓ Comparar' : 'Comparar'}
              </button>
              <button type="button" class="btn btn-danger btn-sm" onclick="BoxfitProgress.deletePhysiquePhoto('${escapeHtml(ph.id)}')">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function render(state) {
    const periodBar = document.getElementById('prog-period-pills');
    if (periodBar) {
      periodBar.innerHTML = [
        { id: '7d', label: '7 días' },
        { id: '30d', label: '30 días' },
        { id: '90d', label: '90 días' },
        { id: 'all', label: 'Todo' }
      ].map(p => `
        <button type="button" class="filter-pill ${activePeriod === p.id ? 'active' : ''}" onclick="BoxfitProgress.setPeriod('${p.id}')">
          ${p.label}
        </button>
      `).join('');
    }

    const weekMeals = window.BoxfitNutrition.getWeeklyMealStats(state);
    const prevWeekMeals = window.BoxfitNutrition.getPreviousWeekMealStats(state);
    const monthMeals = window.BoxfitNutrition.getMonthlyMealStats(state);
    const weekDates = getWeekDatesISO(todayISO());
    const weekSteps = weekDates.reduce((acc, wd) => acc + (state.dailyLogs[wd.iso]?.steps || 0), 0);

    const bwLogs = state.bodyweightLogs || [];
    const latestBW = bwLogs.length ? `${bwLogs[bwLogs.length - 1].weight} kg` : '-- kg';

    document.getElementById('prog-week-meals').textContent = `${weekMeals.pct}%`;
    document.getElementById('prog-week-steps').textContent = weekSteps.toLocaleString('es-ES');
    document.getElementById('prog-bw-latest').textContent = latestBW;
    document.getElementById('prog-month-consistency').textContent = `${monthMeals.pct}%`;

    const bwDateInp = document.getElementById('bw-date');
    if (bwDateInp && !bwDateInp.value) bwDateInp.value = todayISO();
    const measDateInp = document.getElementById('meas-date');
    if (measDateInp && !measDateInp.value) measDateInp.value = todayISO();
    const phDateInp = document.getElementById('physique-date-input');
    if (phDateInp && !phDateInp.value) phDateInp.value = todayISO();

    // Bodyweight chart
    const bwFiltered = filterByPeriod(bwLogs, 'date');
    const bwPoints = bwFiltered.map(b => ({ val: b.weight, label: b.date.slice(5), fullDate: b.date }));
    const bwBox = document.getElementById('bw-chart-box');
    if (bwBox) {
      bwBox.innerHTML = buildSVGLineChart(bwPoints, '#38bdf8', 'kg', 'Registra tu peso corporal para ver la tendencia.');
      attachChartTooltips(bwBox);
    }

    const bwPills = document.getElementById('bw-history-pills');
    if (bwPills) {
      bwPills.innerHTML = [...bwLogs].reverse().slice(0, 12).map(b => `
        <span class="history-pill">
          ${escapeHtml(b.date.slice(5))}: <strong>${b.weight} kg</strong>
          <button type="button" onclick="BoxfitProgress.deleteBodyweightLog('${escapeHtml(b.id)}')" title="Eliminar">×</button>
        </span>
      `).join('');
    }

    // Body measurements charts (waist, chest, arms)
    const measLogs = filterByPeriod(state.bodyMeasurements || [], 'date');
    const waistPts = measLogs.filter(m => m.waist).map(m => ({ val: m.waist, label: m.date.slice(5), fullDate: m.date }));
    const chestPts = measLogs.filter(m => m.chest).map(m => ({ val: m.chest, label: m.date.slice(5), fullDate: m.date }));
    const armsPts = measLogs.filter(m => m.arms).map(m => ({ val: m.arms, label: m.date.slice(5), fullDate: m.date }));

    const wBox = document.getElementById('waist-chart-box');
    if (wBox) { wBox.innerHTML = buildSVGLineChart(waistPts, '#f59e0b', 'cm', 'Registra tu cintura (cm) para ver la reducción.'); attachChartTooltips(wBox); }
    const cBox = document.getElementById('chest-chart-box');
    if (cBox) { cBox.innerHTML = buildSVGLineChart(chestPts, '#ff6b2c', 'cm', 'Registra tu pecho (cm) para ver el desarrollo.'); attachChartTooltips(cBox); }
    const aBox = document.getElementById('arms-chart-box');
    if (aBox) { aBox.innerHTML = buildSVGLineChart(armsPts, '#a78bfa', 'cm', 'Registra tus brazos (cm) para ver el crecimiento.'); attachChartTooltips(aBox); }

    const measPills = document.getElementById('meas-history-pills');
    if (measPills) {
      measPills.innerHTML = [...(state.bodyMeasurements || [])].reverse().slice(0, 10).map(m => `
        <span class="history-pill">
          ${escapeHtml(m.date.slice(5))}: <strong>C ${m.waist ?? '--'} · P ${m.chest ?? '--'} · B ${m.arms ?? '--'} cm</strong>
          <button type="button" onclick="BoxfitProgress.deleteBodyMeasurement('${escapeHtml(m.id)}')" title="Eliminar">×</button>
        </span>
      `).join('');
    }

    // Exercise picker & chart
    renderExerciseSelect(state);
    renderExerciseChart(state);

    // Training volume chart
    const sessions = Object.values(state.workoutSessions || {})
      .filter(s => s && s.completedSets > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    const volFiltered = filterByPeriod(sessions, 'date');
    const volPoints = volFiltered.map(s => ({
      val: Math.round(s.totalVolume || 0),
      label: s.date.slice(5),
      fullDate: `${s.date} (${s.dayLabel})`,
      extra: `${s.completedSets} series`
    }));
    const volBox = document.getElementById('vol-chart-box');
    if (volBox) {
      volBox.innerHTML = buildSVGLineChart(volPoints, '#ff6b2c', 'kg', 'Completa series en Rutina para medir tu volumen total.');
      attachChartTooltips(volBox);
    }

    // Posture evolution chart
    const totalPostureItems = POSTURE_EXERCISES.length + POSTURE_HABITS.length;
    const postureEntries = Object.entries(state.dailyLogs || {})
      .map(([date, log]) => {
        const exD = Object.values(log.postureDone || {}).filter(Boolean).length;
        const habD = Object.values(log.postureHabits || {}).filter(Boolean).length;
        return { date, val: Math.round(((exD + habD) / totalPostureItems) * 100), hasAny: (exD + habD) > 0 };
      })
      .filter(d => d.hasAny)
      .sort((a, b) => a.date.localeCompare(b.date));
    const posFiltered = filterByPeriod(postureEntries, 'date');
    const posPts = posFiltered.map(d => ({ val: d.val, label: d.date.slice(5), fullDate: d.date }));
    const posBox = document.getElementById('posture-chart-box');
    if (posBox) {
      posBox.innerHTML = buildSVGLineChart(posPts, '#38bdf8', '%', 'Marca ejercicios o hábitos en Postura para ver tu evolución.');
      attachChartTooltips(posBox);
    }

    // Nutrition adherence chart
    const dailyEntries = Object.entries(state.dailyLogs || {})
      .map(([date, log]) => ({
        date,
        pct: Math.round((((log.meals?.desayuno ? 1 : 0) + (log.meals?.post_entreno ? 1 : 0)) / 2) * 100)
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const nutrFiltered = filterByPeriod(dailyEntries, 'date');
    const nutrPoints = nutrFiltered.map(d => ({ val: d.pct, label: d.date.slice(5), fullDate: d.date }));
    const nutrBox = document.getElementById('nutr-chart-box');
    if (nutrBox) {
      nutrBox.innerHTML = buildSVGLineChart(nutrPoints, '#a3e635', '%', 'Marca tus comidas diarias para ver tu curva de adherencia.');
      attachChartTooltips(nutrBox);
    }

    // Comparison summary
    const compBox = document.getElementById('prog-comparison-box');
    if (compBox) {
      const diffM = weekMeals.pct - prevWeekMeals.pct;
      compBox.innerHTML = `
        <span class="badge ${diffM >= 0 ? 'badge-lime' : 'badge-amber'}">
          Comidas semana vs anterior: ${diffM >= 0 ? '+' : ''}${diffM}%
        </span>
        <span class="badge badge-blue">Sesiones registradas: ${sessions.length}</span>
        <span class="badge badge-purple">Adherencia mensual: ${monthMeals.pct}%</span>
      `;
    }

    // Current week steps bars
    const goal = state.stepsGoal || 9000;
    const stepsBarsEl = document.getElementById('prog-steps-bars');
    if (stepsBarsEl) {
      stepsBarsEl.innerHTML = weekDates.map(wd => {
        const val = state.dailyLogs[wd.iso]?.steps || 0;
        const hPct = Math.min(100, Math.round((val / goal) * 100));
        return `
          <div class="bar-col" title="${wd.name} (${wd.iso}): ${val.toLocaleString('es-ES')} pasos">
            <span style="font-size:10px; color:var(--text-muted);">${val > 0 ? (val / 1000).toFixed(1) + 'k' : '0'}</span>
            <div class="bar-track">
              <div class="bar-fill ${val >= goal ? 'goal-met' : ''}" style="height:${hPct}%"></div>
            </div>
            <span class="bar-label">${wd.short}</span>
          </div>
        `;
      }).join('');
    }

    // Current week meals matrix
    const matrixEl = document.getElementById('prog-meals-matrix');
    if (matrixEl) {
      matrixEl.innerHTML = weekDates.map(wd => {
        const m = state.dailyLogs[wd.iso]?.meals || {};
        const done = (m.desayuno ? 1 : 0) + (m.post_entreno ? 1 : 0);
        const color = done === 2 ? 'var(--accent-lime)' : done === 1 ? 'var(--accent-amber)' : 'var(--text-muted)';
        return `
          <div class="matrix-cell">
            <div style="font-size:11px; font-weight:800;">${wd.short}</div>
            <div style="font-size:18px; font-weight:800; color:${color}; margin:4px 0;">${done}/2</div>
            <div style="font-size:10px; color:var(--text-muted);">${wd.iso.slice(5)}</div>
          </div>
        `;
      }).join('');
    }

    renderPhysiqueGallery();
  }

  return {
    setPeriod,
    setExMetric,
    selectProgDay,
    selectProgExercise,
    addBodyweightLog,
    deleteBodyweightLog,
    addBodyMeasurement,
    deleteBodyMeasurement,
    quickLogExerciseFromProgress,
    deleteExerciseLog,
    uploadPhysiquePhoto,
    deletePhysiquePhoto,
    openPhotoModal,
    closePhotoModal,
    toggleComparePhoto,
    openCompareModal,
    closeCompareModal,
    render
  };
})();
