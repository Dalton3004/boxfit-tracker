'use strict';

window.BoxfitPosture = (() => {
  const { POSTURE_EXERCISES, POSTURE_HABITS, todayISO, escapeHtml, uid } = window.BoxfitData;
  const { ensureDailyLog } = window.BoxfitStorage;

  let postureCompareIds = [];
  let postureAngleFilter = 'all';

  function buildPostureSVG(type) {
    const common = 'width="88" height="88" viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg" style="background:#0c111a;border:1px solid rgba(255,255,255,0.1);border-radius:12px;flex-shrink:0;"';
    switch (type) {
      case 'chintuck':
        return `<svg ${common}>
          <circle cx="44" cy="24" r="10" stroke="#f4f7fc" stroke-width="2.5"/>
          <path d="M44 34V68M30 48H58" stroke="#9aa7bd" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M58 24H46M46 24L50 20M46 24L50 28" stroke="#ff6b2c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="44" y="81" text-anchor="middle" fill="#a3e635" font-size="8" font-weight="700">3s PAUSA</text>
        </svg>`;
      case 'wallslide':
        return `<svg ${common}>
          <line x1="20" y1="12" x2="20" y2="76" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="3 3"/>
          <circle cx="34" cy="24" r="7" stroke="#f4f7fc" stroke-width="2.5"/>
          <path d="M34 31V62M34 38L52 24M52 24V14" stroke="#ff6b2c" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M58 32V16M58 16L54 20M58 16L62 20" stroke="#a3e635" stroke-width="2" stroke-linecap="round"/>
          <text x="46" y="81" text-anchor="middle" fill="#9aa7bd" font-size="8" font-weight="700">W → Y PARED</text>
        </svg>`;
      case 'thoracic':
        return `<svg ${common}>
          <circle cx="56" cy="52" r="7" fill="#38bdf8" fill-opacity="0.25" stroke="#38bdf8" stroke-width="2"/>
          <path d="M22 60H48L62 42" stroke="#f4f7fc" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="66" cy="34" r="6" stroke="#f4f7fc" stroke-width="2"/>
          <path d="M62 24C66 20 72 22 72 28" stroke="#ff6b2c" stroke-width="2" stroke-linecap="round"/>
          <text x="44" y="81" text-anchor="middle" fill="#a3e635" font-size="8" font-weight="700">EXTENSIÓN</text>
        </svg>`;
      case 'pecstretch':
        return `<svg ${common}>
          <line x1="56" y1="12" x2="56" y2="76" stroke="#64748b" stroke-width="3"/>
          <circle cx="34" cy="24" r="7" stroke="#f4f7fc" stroke-width="2.5"/>
          <path d="M34 31V64M34 40H54V24" stroke="#ff6b2c" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M38 50L48 50M48 50L44 46M48 50L44 54" stroke="#a3e635" stroke-width="2" stroke-linecap="round"/>
          <text x="44" y="81" text-anchor="middle" fill="#9aa7bd" font-size="8" font-weight="700">ANTEBRAZO 90°</text>
        </svg>`;
      case 'scapular':
        return `<svg ${common}>
          <circle cx="44" cy="22" r="7" stroke="#f4f7fc" stroke-width="2.5"/>
          <rect x="28" y="34" width="12" height="18" rx="3" stroke="#38bdf8" stroke-width="2"/>
          <rect x="48" y="34" width="12" height="18" rx="3" stroke="#38bdf8" stroke-width="2"/>
          <path d="M34 43H41M54 43H47" stroke="#ff6b2c" stroke-width="2.5" stroke-linecap="round"/>
          <text x="44" y="81" text-anchor="middle" fill="#a3e635" font-size="8" font-weight="700">RETRACCIÓN</text>
        </svg>`;
      default:
        return `<svg ${common}>
          <line x1="16" y1="62" x2="72" y2="62" stroke="#64748b" stroke-width="2"/>
          <circle cx="26" cy="52" r="6" stroke="#f4f7fc" stroke-width="2.5"/>
          <path d="M32 54H54M40 54V32M54 54L66 42" stroke="#ff6b2c" stroke-width="2.5" stroke-linecap="round"/>
          <text x="44" y="81" text-anchor="middle" fill="#a3e635" font-size="8" font-weight="700">CORE NEUTRO</text>
        </svg>`;
    }
  }

  function getDayPostureStats(state, isoDate = todayISO()) {
    const log = state.dailyLogs[isoDate] || {};
    const exDone = POSTURE_EXERCISES.filter(e => !!(log.postureDone?.[e.id])).length;
    const habDone = POSTURE_HABITS.filter(h => !!(log.postureHabits?.[h.id])).length;
    const total = POSTURE_EXERCISES.length + POSTURE_HABITS.length;
    const done = exDone + habDone;
    return {
      exDone,
      exTotal: POSTURE_EXERCISES.length,
      habDone,
      habTotal: POSTURE_HABITS.length,
      done,
      total,
      pct: total ? Math.round((done / total) * 100) : 0
    };
  }

  function getMonthlyPostureDays(state, refISO = todayISO()) {
    const prefix = refISO.slice(0, 7);
    let activeDays = 0;
    Object.entries(state.dailyLogs || {}).forEach(([iso, log]) => {
      if (!iso.startsWith(prefix)) return;
      const exCount = Object.values(log.postureDone || {}).filter(Boolean).length;
      if (exCount > 0) activeDays++;
    });
    return activeDays;
  }

  function toggleExercise(exId) {
    const state = window.BoxfitApp.getState();
    const iso = state.selectedDate || todayISO();
    const log = ensureDailyLog(state, iso);
    log.postureDone[exId] = !log.postureDone[exId];
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function toggleHabit(habitId) {
    const state = window.BoxfitApp.getState();
    const iso = state.selectedDate || todayISO();
    const log = ensureDailyLog(state, iso);
    log.postureHabits[habitId] = !log.postureHabits[habitId];
    window.BoxfitStorage.saveState(state);
    window.BoxfitApp.renderAll();
  }

  function setAngleFilter(angle) {
    postureAngleFilter = angle;
    renderGallery();
  }

  function uploadPosturePhoto() {
    const fileInput = document.getElementById('posture-file-input');
    const angleInput = document.getElementById('posture-angle-input');
    const dateInput = document.getElementById('posture-date-input');
    const noteInput = document.getElementById('posture-note-input');
    const file = fileInput?.files?.[0];
    if (!file) {
      window.BoxfitApp.showToast('Selecciona una fotografía primero');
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

        const angle = angleInput?.value || 'perfil';
        await window.BoxfitStorage.addPhoto({
          id: uid('posph'),
          date: dateInput?.value || todayISO(),
          category: 'posture',
          angle,
          note: noteInput.value.trim() || `Postura (${angle})`,
          dataUrl: compressedDataUrl
        });

        fileInput.value = '';
        noteInput.value = '';
        window.BoxfitApp.renderAll();
        window.BoxfitApp.showToast(`🧍 Foto postural (${angle}) guardada`);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function toggleCompare(id) {
    if (postureCompareIds.includes(id)) {
      postureCompareIds = postureCompareIds.filter(x => x !== id);
    } else {
      if (postureCompareIds.length >= 2) postureCompareIds.shift();
      postureCompareIds.push(id);
    }
    renderGallery();
  }

  function openPostureCompareModal() {
    const photos = window.BoxfitStorage.getPhotos('posture');
    let p1, p2;
    if (postureCompareIds.length === 2) {
      p1 = photos.find(p => p.id === postureCompareIds[0]);
      p2 = photos.find(p => p.id === postureCompareIds[1]);
    } else if (photos.length >= 2) {
      const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
      p1 = sorted[0];
      p2 = sorted[sorted.length - 1];
    }
    if (!p1 || !p2) {
      window.BoxfitApp.showToast('Necesitas al menos 2 fotos posturales para comparar');
      return;
    }
    const ordered = [p1, p2].sort((a, b) => a.date.localeCompare(b.date));
    document.getElementById('compare-left-img').src = ordered[0].dataUrl;
    document.getElementById('compare-left-cap').textContent = `Inicial · ${ordered[0].date} (${ordered[0].angle}) — ${ordered[0].note}`;
    document.getElementById('compare-right-img').src = ordered[1].dataUrl;
    document.getElementById('compare-right-cap').textContent = `Actual · ${ordered[1].date} (${ordered[1].angle}) — ${ordered[1].note}`;
    document.getElementById('compare-modal').classList.add('open');
  }

  function renderGallery() {
    const gallery = document.getElementById('posture-gallery');
    const cmpBtn = document.getElementById('btn-compare-posture');
    const angleTabs = document.getElementById('posture-angle-tabs');
    if (!gallery) return;

    if (angleTabs) {
      angleTabs.innerHTML = [
        { id: 'all', label: 'Todas' },
        { id: 'perfil', label: 'Perfil' },
        { id: 'espalda', label: 'Espalda' },
        { id: 'frontal', label: 'Frontal' }
      ].map(t => `
        <button type="button" class="filter-pill ${postureAngleFilter === t.id ? 'active' : ''}" onclick="BoxfitPosture.setAngleFilter('${t.id}')">
          ${t.label}
        </button>
      `).join('');
    }

    const allPosture = window.BoxfitStorage.getPhotos('posture');
    if (cmpBtn) {
      cmpBtn.style.display = allPosture.length >= 2 ? 'inline-flex' : 'none';
      cmpBtn.textContent = postureCompareIds.length === 2
        ? '🔍 Comparar Seleccionadas (2/2)'
        : '🔍 Comparar Inicial vs Actual';
    }

    const filtered = postureAngleFilter === 'all'
      ? allPosture
      : allPosture.filter(p => p.angle === postureAngleFilter);

    if (!filtered.length) {
      gallery.innerHTML = '<div class="card-subtitle mt-12">Sin fotografías posturales en esta categoría. Sube fotos de perfil y espalda en postura relajada para medir tu evolución.</div>';
      return;
    }

    gallery.innerHTML = filtered.map(ph => {
      const isCmp = postureCompareIds.includes(ph.id);
      return `
        <div class="photo-card" style="${isCmp ? 'border-color:var(--accent-orange);' : ''}">
          <img class="photo-thumb" src="${escapeHtml(ph.dataUrl)}" alt="${escapeHtml(ph.note)}" onclick="BoxfitProgress.openPhotoModal('${escapeHtml(ph.id)}')" />
          <div class="photo-meta">
            <div class="flex-between">
              <strong style="color:var(--accent-orange);">${escapeHtml(ph.date)}</strong>
              <span class="badge badge-blue">${escapeHtml(ph.angle || 'perfil')}</span>
            </div>
            <span style="color:var(--text-secondary);">${escapeHtml(ph.note)}</span>
            <div style="display:flex; gap:6px; margin-top:4px;">
              <button type="button" class="btn btn-sm ${isCmp ? 'btn-primary' : ''}" style="flex:1;" onclick="BoxfitPosture.toggleCompare('${escapeHtml(ph.id)}')">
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
    const selISO = state.selectedDate || todayISO();
    const log = state.dailyLogs[selISO] || {};
    const stats = getDayPostureStats(state, selISO);
    const monthDays = getMonthlyPostureDays(state, selISO);

    const badgeEl = document.getElementById('posture-progress-badge');
    const barEl = document.getElementById('posture-progress-bar');
    const monthEl = document.getElementById('posture-month-days');
    if (badgeEl) badgeEl.textContent = `${stats.done} / ${stats.total} (${stats.pct}%)`;
    if (barEl) barEl.style.width = `${stats.pct}%`;
    if (monthEl) monthEl.textContent = `${monthDays} día(s) este mes`;

    const exListEl = document.getElementById('posture-exercise-list');
    if (exListEl) {
      exListEl.innerHTML = POSTURE_EXERCISES.map(ex => {
        const done = !!(log.postureDone?.[ex.id]);
        return `
          <article class="exercise-card ${done ? 'completed' : ''}">
            <div class="ex-top">
              <div style="display:flex; gap:12px; align-items:flex-start; min-width:0; flex:1 1 240px;">
                ${buildPostureSVG(ex.svgType)}
                <div style="min-width:0; flex:1;">
                  <div class="ex-name">${escapeHtml(ex.name)}</div>
                  <div class="ex-tags">
                    <span class="badge badge-orange">${escapeHtml(ex.sets)} × ${escapeHtml(ex.reps)}</span>
                    <span class="badge badge-blue">📅 ${escapeHtml(ex.freq)}</span>
                    <span class="badge badge-amber">🎯 ${escapeHtml(ex.target)}</span>
                    ${ex.tfccSafe ? '<span class="badge badge-lime">🛡️ TFCC-Safe</span>' : ''}
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" onclick="BoxfitTimer.start(${ex.rest})">⏱ ${ex.rest}s</button>
                <button type="button" class="btn btn-sm ${done ? 'btn-lime' : 'btn-primary'}" onclick="BoxfitPosture.toggleExercise('${ex.id}')">
                  ${done ? '✓ Hecho' : 'Marcar'}
                </button>
              </div>
            </div>
            <div class="ex-note" style="margin-bottom:8px;">
              <strong>Ejecución:</strong>
              <ol style="margin:4px 0 0 18px; display:grid; gap:2px;">
                ${ex.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
              </ol>
            </div>
            <div style="font-size:12px; color:#fca5a5;">
              ⚠️ <strong>Evitar:</strong> ${escapeHtml(ex.avoid)}
            </div>
          </article>
        `;
      }).join('');
    }

    const habEl = document.getElementById('posture-habits-list');
    if (habEl) {
      habEl.innerHTML = POSTURE_HABITS.map(h => {
        const checked = !!(log.postureHabits?.[h.id]);
        return `
          <label class="meal-card ${checked ? 'done' : ''}" style="cursor:pointer;">
            <div class="meal-header">
              <span class="meal-type">${escapeHtml(h.title)}</span>
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="BoxfitPosture.toggleHabit('${h.id}')" style="width:20px;height:20px;accent-color:var(--accent-lime);" />
            </div>
            <div class="card-subtitle">${escapeHtml(h.desc)}</div>
          </label>
        `;
      }).join('');
    }

    const phDateInp = document.getElementById('posture-date-input');
    if (phDateInp && !phDateInp.value) phDateInp.value = todayISO();

    renderGallery();
  }

  return {
    getDayPostureStats,
    getMonthlyPostureDays,
    toggleExercise,
    toggleHabit,
    setAngleFilter,
    uploadPosturePhoto,
    toggleCompare,
    openPostureCompareModal,
    render
  };
})();
