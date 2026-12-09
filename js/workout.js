'use strict';

window.BoxfitWorkout = (() => {
  const { WORKOUT_PLAN, todayISO, escapeHtml, uid } = window.BoxfitData;
  const { ensureDailyLog, computeEpley1RM } = window.BoxfitStorage;

  let sessionClockInterval = null;

  function getSessionKey(isoDate, workoutId) {
    return `${isoDate}__${workoutId}`;
  }

  function getOrCreateSession(state, isoDate, wDay, createIfMissing = false) {
    const key = getSessionKey(isoDate, wDay.id);
    if (state.workoutSessions[key]) return state.workoutSessions[key];
    if (!createIfMissing) return null;

    const sets = {};
    let totalSets = 0;
    wDay.exercises.forEach(ex => {
      const defW = state.weights[ex.id] ?? ex.defaultWeight;
      const defR = state.maxReps[ex.id] ?? ex.defaultReps;
      sets[ex.id] = Array.from({ length: ex.sets }, () => {
        totalSets++;
        return { done: false, weight: defW, reps: defR };
      });
    });

    const sess = {
      id: uid('sess'),
      date: isoDate,
      workoutId: wDay.id,
      dayLabel: wDay.dayLabel,
      title: wDay.title,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      durationSec: 0,
      sets,
      notes: {},
      totalVolume: 0,
      completedSets: 0,
      totalSets
    };
    state.workoutSessions[key] = sess;
    return sess;
  }

  function recalcSession(state, sess, wDay) {
    let totalSets = 0;
    let completedSets = 0;
    let totalVolume = 0;

    wDay.exercises.forEach(ex => {
      const arr = sess.sets[ex.id] || [];
      totalSets += ex.sets;
      for (let i = 0; i < ex.sets; i++) {
        const st = arr[i];
        if (st && st.done) {
          completedSets++;
          totalVolume += (parseFloat(st.weight) || 0) * (parseInt(st.reps, 10) || 0);
        }
      }
    });

    sess.totalSets = totalSets;
    sess.completedSets = completedSets;
    sess.totalVolume = Math.round(totalVolume * 10) / 10;
    sess.updatedAt = Date.now();
    if (sess.startedAt && completedSets > 0) {
      sess.durationSec = Math.max(sess.durationSec || 0, Math.floor((Date.now() - sess.startedAt) / 1000));
    }

    const log = ensureDailyLog(state, sess.date);
    if (completedSets > 0 && !log.workoutsCompleted.includes(wDay.dayLabel)) {
      log.workoutsCompleted.push(wDay.dayLabel);
    } else if (completedSets === 0) {
      log.workoutsCompleted = log.workoutsCompleted.filter(lbl => lbl !== wDay.dayLabel);
    }
  }

  function getWorkoutDayStats(state, wDay, isoDate = todayISO()) {
    const sess = state.workoutSessions[getSessionKey(isoDate, wDay.id)];
    let total = 0;
    let done = 0;
    let volume = 0;
    wDay.exercises.forEach(ex => {
      total += ex.sets;
      const arr = sess?.sets?.[ex.id] || [];
      arr.forEach(s => {
        if (s && s.done) {
          done++;
          volume += (parseFloat(s.weight) || 0) * (parseInt(s.reps, 10) || 0);
        }
      });
    });
    return {
      total,
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      volume: Math.round(volume * 10) / 10,
      durationSec: sess?.durationSec || 0
    };
  }

  function getExerciseProgression(state, exId) {
    const hist = state.exerciseHistory[exId] || [];
    if (!hist.length) {
      return {
        last: null,
        prev: null,
        best1RM: 0,
        bestWeight: 0,
        trend: 'neutral',
        trendLabel: 'Sin historial'
      };
    }
    const last = hist[hist.length - 1];
    const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
    const best1RM = Math.max(...hist.map(h => h.estimated1RM || computeEpley1RM(h.weight, h.reps)));
    const bestWeight = Math.max(...hist.map(h => h.weight || 0));

    let trend = 'neutral';
    let trendLabel = 'Primera marca';
    if (prev) {
      const last1RM = last.estimated1RM || computeEpley1RM(last.weight, last.reps);
      const prev1RM = prev.estimated1RM || computeEpley1RM(prev.weight, prev.reps);
      if (last1RM > prev1RM + 0.5) {
        trend = 'up';
        trendLabel = 'Mejorando ▲';
      } else if (last1RM < prev1RM - 0.5) {
        trend = 'down';
        trendLabel = 'Descenso ▼';
      } else {
        trend = 'flat';
        trendLabel = 'Manteniendo ●';
      }
    }
    return { last, prev, best1RM, bestWeight, trend, trendLabel };
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${String(rem).padStart(2, '0')}s`;
  }

  function renderTFCCBanner(state) {
    const banner = document.getElementById('rutina-tfcc-banner');
    if (!banner) return;
    const cfg = state.tfccConfig || {};
    if (!cfg.showBanner) {
      banner.style.display = 'none';
      return;
    }
    banner.style.display = 'flex';
    banner.innerHTML = `
      <div style="flex:1; min-width:240px;">
        <h3>🛡️ Protocolo Personal de Cuidado Articular (TFCC)</h3>
        <ul>
          <li><strong>Prioritario:</strong> ${escapeHtml(cfg.allowedNote)}</li>
          <li><strong>Precaución:</strong> ${escapeHtml(cfg.avoidNote)}</li>
        </ul>
        <p style="margin-top:6px; font-size:11px; color:var(--text-muted);">
          Nota: recordatorio personal de entrenamiento, no sustituye valoración médica profesional.
        </p>
      </div>
      <button class="btn btn-sm" onclick="BoxfitWorkout.openTFCCModal()">⚙️ Configurar TFCC</button>
    `;
  }

  function render(state) {
    renderTFCCBanner(state);
    const iso = todayISO();

    const tabsEl = document.getElementById('workout-day-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = WORKOUT_PLAN.map(w => {
        const st = getWorkoutDayStats(state, w, iso);
        return `
          <button type="button" class="workout-tab ${state.selectedWorkoutId === w.id ? 'active' : ''}" onclick="BoxfitWorkout.selectDay('${w.id}')">
            <div class="wt-day">${escapeHtml(w.dayLabel)}</div>
            <div class="wt-title">${escapeHtml(w.title)}</div>
            <div class="wt-meta">${st.done} / ${st.total} series · ${st.pct}%</div>
          </button>
        `;
      }).join('');
    }

    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId) || WORKOUT_PLAN[0];
    const stats = getWorkoutDayStats(state, wDay, iso);
    const sess = state.workoutSessions[getSessionKey(iso, wDay.id)];

    const titleEl = document.getElementById('active-workout-title');
    const descEl = document.getElementById('active-workout-desc');
    const badgeEl = document.getElementById('workout-progress-badge');
    const volEl = document.getElementById('workout-volume-pill');
    const durEl = document.getElementById('workout-duration-pill');

    if (titleEl) titleEl.textContent = `${wDay.dayLabel}: ${wDay.title}`;
    if (descEl) descEl.textContent = wDay.desc;
    if (badgeEl) badgeEl.textContent = `${stats.done} / ${stats.total} series (${stats.pct}%)`;
    if (volEl) volEl.textContent = `🏋️ Volumen: ${stats.volume.toLocaleString('es-ES')} kg`;
    if (durEl) durEl.textContent = `⏱ Sesión: ${formatDuration(stats.durationSec)}`;

    const listEl = document.getElementById('exercise-list');
    if (!listEl) return;

    const showTFCC = state.tfccConfig?.enabled !== false;

    listEl.innerHTML = wDay.exercises.map(ex => {
      const setArr = sess?.sets?.[ex.id] || Array.from({ length: ex.sets }, () => ({
        done: false,
        weight: state.weights[ex.id] ?? ex.defaultWeight,
        reps: state.maxReps[ex.id] ?? ex.defaultReps
      }));

      const doneCount = setArr.filter(s => s && s.done).length;
      const allDone = doneCount === ex.sets;
      const prog = getExerciseProgression(state, ex.id);
      const histCount = (state.exerciseHistory[ex.id] || []).length;
      const noteVal = state.exerciseNotes?.[ex.id] || '';

      const exVolume = setArr.reduce((acc, s) => s && s.done ? acc + (s.weight * s.reps) : acc, 0);

      let trendBadgeClass = 'badge-blue';
      if (prog.trend === 'up') trendBadgeClass = 'badge-lime';
      else if (prog.trend === 'down') trendBadgeClass = 'badge-red';
      else if (prog.trend === 'flat') trendBadgeClass = 'badge-amber';

      const setRowsHtml = Array.from({ length: ex.sets }, (_, idx) => {
        const s = setArr[idx] || { done: false, weight: state.weights[ex.id] ?? ex.defaultWeight, reps: state.maxReps[ex.id] ?? ex.defaultReps };
        return `
          <div class="set-row ${s.done ? 'done' : ''}">
            <button type="button" class="set-check-btn ${s.done ? 'done' : ''}" onclick="BoxfitWorkout.toggleSet('${ex.id}', ${idx}, ${ex.rest})" title="Marcar serie ${idx + 1}">
              ${s.done ? '✓' : `S${idx + 1}`}
            </button>
            <label class="set-input-wrap">
              <span>kg</span>
              <input class="set-num-input" type="number" step="0.5" min="0" value="${s.weight}" oninput="BoxfitWorkout.updateSetField('${ex.id}', ${idx}, 'weight', this.value)" />
            </label>
            <label class="set-input-wrap">
              <span>reps</span>
              <input class="set-num-input" type="number" step="1" min="1" value="${s.reps}" oninput="BoxfitWorkout.updateSetField('${ex.id}', ${idx}, 'reps', this.value)" />
            </label>
            <span id="set-vol-${ex.id}-${idx}" style="font-size:11px; color:var(--text-muted); font-variant-numeric:tabular-nums;">
              ${Math.round((s.weight * s.reps) * 10) / 10} kg
            </span>
          </div>
        `;
      }).join('');

      return `
        <article class="exercise-card ${allDone ? 'completed' : ''} ${showTFCC && ex.tfcc ? 'tfcc-focus' : ''}">
          <div class="ex-top">
            <div style="min-width:0; flex:1 1 220px;">
              <div class="ex-name">${escapeHtml(ex.name)}</div>
              <div class="ex-tags">
                <span class="badge badge-orange">${ex.sets} series × ${escapeHtml(ex.reps)}</span>
                <span class="badge badge-blue">⏱ ${ex.rest}s descanso</span>
                ${showTFCC && ex.tfcc ? '<span class="badge badge-amber">🛡️ TFCC-Safe</span>' : ''}
                <span class="badge ${trendBadgeClass}">${escapeHtml(prog.trendLabel)}</span>
                ${allDone ? '<span class="badge badge-lime">✓ Completado</span>' : ''}
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" onclick="BoxfitTimer.start(${ex.rest})">⏱ ${ex.rest}s</button>
              <button type="button" class="btn btn-sm ${allDone ? 'btn-lime' : 'btn-primary'}" onclick="BoxfitWorkout.completeAllSets('${ex.id}')">
                ${allDone ? '✓ Todo Hecho' : '✓ Completar'}
              </button>
            </div>
          </div>

          <div class="ex-note">💡 <strong>Nota técnica:</strong> ${escapeHtml(ex.note)}</div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px; font-size:12px; color:var(--text-secondary);">
            <span>
              ${prog.last ? `Última marca: <strong>${prog.last.weight} kg × ${prog.last.reps}</strong> (1RM est: ${prog.last.estimated1RM || computeEpley1RM(prog.last.weight, prog.last.reps)} kg)` : 'Sin marca previa registrada'}
            </span>
            <span>Volumen hoy: <strong id="ex-vol-${ex.id}">${Math.round(exVolume * 10) / 10} kg</strong> · PR: <strong>${prog.bestWeight || '--'} kg</strong></span>
          </div>

          <div class="sets-table">${setRowsHtml}</div>

          <div class="ex-footer">
            <input type="text" class="input-inline" style="flex:1; min-width:200px;" value="${escapeHtml(noteVal)}" placeholder="Nota personal del ejercicio (sensaciones, agarre, ajuste...)" onchange="BoxfitWorkout.saveExerciseNote('${ex.id}', this.value)" />
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" onclick="BoxfitWorkout.goToExerciseChart('${ex.id}')">📈 Ver Gráfica</button>
              <button type="button" class="btn btn-lime btn-sm" onclick="BoxfitWorkout.logExerciseSession('${ex.id}')">
                💾 Guardar Marca (${histCount})
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    renderSessionHistory(state, wDay);
  }

  function renderSessionHistory(state, wDay) {
    const box = document.getElementById('workout-sessions-history');
    if (!box) return;
    const sessions = Object.values(state.workoutSessions || {})
      .filter(s => s && s.workoutId === wDay.id && s.completedSets > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    if (!sessions.length) {
      box.innerHTML = '<p class="card-subtitle">Aún no hay sesiones registradas para este día de rutina.</p>';
      return;
    }

    box.innerHTML = sessions.map(s => {
      const pct = s.totalSets ? Math.round((s.completedSets / s.totalSets) * 100) : 0;
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 10px; background:var(--bg-input); border:1px solid var(--border); border-radius:10px; font-size:12px;">
          <div>
            <strong>${escapeHtml(s.date)}</strong> · ${escapeHtml(s.dayLabel)}
            <span class="text-secondary">(${s.completedSets}/${s.totalSets} series · ${pct}%)</span>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <span class="badge badge-blue">${(s.totalVolume || 0).toLocaleString('es-ES')} kg</span>
            <span class="badge badge-lime">${formatDuration(s.durationSec)}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function selectDay(id) {
    const state = window.BoxfitApp.getState();
    state.selectedWorkoutId = id;
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function toggleSet(exId, setIdx, restSec) {
    const state = window.BoxfitApp.getState();
    const iso = todayISO();
    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId) || WORKOUT_PLAN[0];
    const sess = getOrCreateSession(state, iso, wDay, true);
    const ex = wDay.exercises.find(e => e.id === exId);
    if (!ex) return;

    if (!Array.isArray(sess.sets[exId]) || sess.sets[exId].length !== ex.sets) {
      const defW = state.weights[exId] ?? ex.defaultWeight;
      const defR = state.maxReps[exId] ?? ex.defaultReps;
      sess.sets[exId] = Array.from({ length: ex.sets }, () => ({ done: false, weight: defW, reps: defR }));
    }

    const nextDone = !sess.sets[exId][setIdx].done;
    sess.sets[exId][setIdx].done = nextDone;
    recalcSession(state, sess, wDay);

    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    if (nextDone && restSec) {
      window.BoxfitTimer.start(restSec);
    }
  }

  function updateSetField(exId, setIdx, field, rawVal) {
    const state = window.BoxfitApp.getState();
    const iso = todayISO();
    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId) || WORKOUT_PLAN[0];
    const sess = getOrCreateSession(state, iso, wDay, true);
    const ex = wDay.exercises.find(e => e.id === exId);
    if (!ex) return;

    if (!Array.isArray(sess.sets[exId])) {
      sess.sets[exId] = Array.from({ length: ex.sets }, () => ({
        done: false,
        weight: state.weights[exId] ?? ex.defaultWeight,
        reps: state.maxReps[exId] ?? ex.defaultReps
      }));
    }

    if (field === 'weight') {
      const num = Math.max(0, parseFloat(rawVal) || 0);
      sess.sets[exId][setIdx].weight = num;
      state.weights[exId] = num;
    } else if (field === 'reps') {
      const num = Math.max(1, parseInt(rawVal, 10) || 1);
      sess.sets[exId][setIdx].reps = num;
      state.maxReps[exId] = num;
    }

    recalcSession(state, sess, wDay);
    window.BoxfitStorage.saveState(state);

    // Update volume labels in-place without destroying DOM elements under the user's finger
    const s = sess.sets[exId][setIdx];
    const setVolEl = document.getElementById(`set-vol-${exId}-${setIdx}`);
    if (setVolEl) setVolEl.textContent = `${Math.round((s.weight * s.reps) * 10) / 10} kg`;
    const exVol = sess.sets[exId].reduce((acc, item) => item && item.done ? acc + (item.weight * item.reps) : acc, 0);
    const exVolEl = document.getElementById(`ex-vol-${exId}`);
    if (exVolEl) exVolEl.textContent = `${Math.round(exVol * 10) / 10} kg`;
    const volPill = document.getElementById('workout-volume-pill');
    if (volPill) volPill.textContent = `🏋️ Volumen: ${sess.totalVolume.toLocaleString('es-ES')} kg`;
  }

  function completeAllSets(exId) {
    const state = window.BoxfitApp.getState();
    const iso = todayISO();
    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId) || WORKOUT_PLAN[0];
    const sess = getOrCreateSession(state, iso, wDay, true);
    const ex = wDay.exercises.find(e => e.id === exId);
    if (!ex) return;

    if (!Array.isArray(sess.sets[exId]) || sess.sets[exId].length !== ex.sets) {
      const defW = state.weights[ex.id] ?? ex.defaultWeight;
      const defR = state.maxReps[ex.id] ?? ex.defaultReps;
      sess.sets[exId] = Array.from({ length: ex.sets }, () => ({ done: false, weight: defW, reps: defR }));
    }

    const allDone = sess.sets[exId].every(s => s && s.done);
    sess.sets[exId].forEach(s => { s.done = !allDone; });
    recalcSession(state, sess, wDay);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(!allDone ? `✓ ${ex.name} completado` : `Series desmarcadas`);
  }

  function saveExerciseNote(exId, val) {
    const state = window.BoxfitApp.getState();
    state.exerciseNotes[exId] = String(val || '').trim();
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.showToast('Nota del ejercicio guardada');
  }

  function logExerciseSession(exId) {
    const state = window.BoxfitApp.getState();
    const iso = todayISO();
    const wDay = WORKOUT_PLAN.find(w => w.exercises.some(e => e.id === exId)) || WORKOUT_PLAN[0];
    const sess = state.workoutSessions[getSessionKey(iso, wDay.id)];
    const ex = wDay.exercises.find(e => e.id === exId);

    // Pick best completed set today, or highest weight set, or fallback to current weights/maxReps
    let bestWeight = state.weights[exId] ?? ex.defaultWeight;
    let bestReps = state.maxReps[exId] ?? ex.defaultReps;
    let sessionVol = bestWeight * bestReps;

    if (sess && Array.isArray(sess.sets[exId])) {
      const doneSets = sess.sets[exId].filter(s => s && s.done);
      const pool = doneSets.length ? doneSets : sess.sets[exId];
      if (pool.length) {
        let top = pool[0];
        pool.forEach(s => {
          if (computeEpley1RM(s.weight, s.reps) >= computeEpley1RM(top.weight, top.reps)) {
            top = s;
          }
        });
        bestWeight = top.weight;
        bestReps = top.reps;
        sessionVol = doneSets.reduce((acc, s) => acc + s.weight * s.reps, 0) || (bestWeight * bestReps);
      }
    }

    const est1RM = computeEpley1RM(bestWeight, bestReps);
    if (!Array.isArray(state.exerciseHistory[exId])) state.exerciseHistory[exId] = [];
    const prevBest1RM = state.exerciseHistory[exId].length
      ? Math.max(...state.exerciseHistory[exId].map(h => h.estimated1RM || computeEpley1RM(h.weight, h.reps)))
      : 0;

    state.exerciseHistory[exId].push({
      id: uid('exlog'),
      date: iso,
      weight: bestWeight,
      reps: bestReps,
      volume: Math.round(sessionVol * 10) / 10,
      estimated1RM: est1RM
    });

    state.weights[exId] = bestWeight;
    state.maxReps[exId] = bestReps;

    const log = ensureDailyLog(state, iso);
    if (!log.workoutsCompleted.includes(wDay.dayLabel)) {
      log.workoutsCompleted.push(wDay.dayLabel);
    }

    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();

    if (prevBest1RM > 0 && est1RM > prevBest1RM) {
      window.BoxfitApp.showToast(`🏆 ¡Nuevo PR en ${ex.name}! ${bestWeight} kg × ${bestReps}`);
    } else {
      window.BoxfitApp.showToast(`📈 Marca guardada: ${bestWeight} kg × ${bestReps} reps`);
    }
  }

  function resetCurrentDay() {
    const state = window.BoxfitApp.getState();
    const iso = todayISO();
    const wDay = WORKOUT_PLAN.find(w => w.id === state.selectedWorkoutId);
    if (!wDay) return;
    delete state.workoutSessions[getSessionKey(iso, wDay.id)];
    const log = ensureDailyLog(state, iso);
    log.workoutsCompleted = log.workoutsCompleted.filter(lbl => lbl !== wDay.dayLabel);
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast(`${wDay.dayLabel} reiniciado para hoy`);
  }

  function goToExerciseChart(exId) {
    const state = window.BoxfitApp.getState();
    const foundDay = WORKOUT_PLAN.find(w => w.exercises.some(e => e.id === exId));
    if (foundDay) state.selectedProgDayId = foundDay.id;
    state.selectedProgExId = exId;
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.switchView('progreso');
  }

  function openTFCCModal() {
    const state = window.BoxfitApp.getState();
    const cfg = state.tfccConfig || {};
    document.getElementById('tfcc-cfg-enabled').checked = cfg.enabled !== false;
    document.getElementById('tfcc-cfg-banner').checked = cfg.showBanner !== false;
    document.getElementById('tfcc-cfg-allowed').value = cfg.allowedNote || '';
    document.getElementById('tfcc-cfg-avoid').value = cfg.avoidNote || '';
    document.getElementById('tfcc-modal').classList.add('open');
  }

  function closeTFCCModal() {
    document.getElementById('tfcc-modal').classList.remove('open');
  }

  function saveTFCCConfig() {
    const state = window.BoxfitApp.getState();
    state.tfccConfig = {
      enabled: document.getElementById('tfcc-cfg-enabled').checked,
      showBanner: document.getElementById('tfcc-cfg-banner').checked,
      useStrapsHint: true,
      allowedNote: document.getElementById('tfcc-cfg-allowed').value.trim() || window.BoxfitData.TFCC_DEFAULTS.allowedNote,
      avoidNote: document.getElementById('tfcc-cfg-avoid').value.trim() || window.BoxfitData.TFCC_DEFAULTS.avoidNote
    };
    window.BoxfitStorage.saveState(state);
    closeTFCCModal();
    window.BoxfitApp.renderAll();
    window.BoxfitApp.showToast('Preferencias TFCC actualizadas');
  }

  return {
    render,
    selectDay,
    toggleSet,
    updateSetField,
    completeAllSets,
    saveExerciseNote,
    logExerciseSession,
    resetCurrentDay,
    goToExerciseChart,
    getWorkoutDayStats,
    getExerciseProgression,
    openTFCCModal,
    closeTFCCModal,
    saveTFCCConfig
  };
})();
