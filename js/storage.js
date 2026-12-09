'use strict';

window.BoxfitStorage = (() => {
  const {
    DAYS, WORKOUT_PLAN, DEFAULT_MEALS, TFCC_DEFAULTS,
    todayISO, getWeekDatesISO, getISOWeekKey, uid
  } = window.BoxfitData;

  const SCHEMA_VERSION = 5;
  const STORAGE_KEY = 'boxfit_tfcc_tracker_v5';
  const LEGACY_KEYS = ['boxfit_tfcc_tracker_v4', 'boxfit_tfcc_tracker_v3', 'boxfit_tfcc_tracker_v2', 'boxfit_tfcc_tracker_v1'];
  const IDB_NAME = 'boxfit_tracker_db';
  const IDB_VERSION = 1;
  const PHOTO_STORE = 'physique_photos';

  let photoCache = [];
  let idbAvailable = typeof indexedDB !== 'undefined';

  function openIDB() {
    return new Promise((resolve, reject) => {
      if (!idbAvailable) return reject(new Error('IndexedDB no disponible'));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(PHOTO_STORE)) {
          const store = db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
    });
  }

  async function idbGetAllPhotos() {
    try {
      const db = await openIDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(PHOTO_STORE, 'readonly');
        const store = tx.objectStore(PHOTO_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
          resolve(list);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbPutPhoto(photoObj) {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        tx.objectStore(PHOTO_STORE).put(photoObj);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {
      return false;
    }
  }

  async function idbDeletePhoto(id) {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        tx.objectStore(PHOTO_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {
      return false;
    }
  }

  async function idbClearPhotos() {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        tx.objectStore(PHOTO_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {
      return false;
    }
  }

  function createDefaultState() {
    const weights = {};
    const maxReps = {};
    const exerciseHistory = {};
    const exerciseNotes = {};

    WORKOUT_PLAN.forEach(day => {
      day.exercises.forEach(ex => {
        weights[ex.id] = ex.defaultWeight;
        maxReps[ex.id] = ex.defaultReps;
        exerciseHistory[ex.id] = [];
        exerciseNotes[ex.id] = '';
      });
    });

    const customMeals = {};
    DAYS.forEach(d => {
      customMeals[d.id] = {
        desayuno: { ...DEFAULT_MEALS[d.id].desayuno },
        post_entreno: { ...DEFAULT_MEALS[d.id].post_entreno }
      };
    });

    const now = new Date();
    const today = todayISO();

    return {
      schemaVersion: SCHEMA_VERSION,
      selectedDate: today,
      selectedWorkoutId: 'd1',
      selectedProgDayId: 'd1',
      selectedProgExId: 'd1_e1',
      calYear: now.getFullYear(),
      calMonth: now.getMonth(),
      calSelectedDate: today,
      calFilter: 'all',
      stepsGoal: 9000,
      dailyLogs: {},
      workoutSessions: {},
      weights,
      maxReps,
      exerciseHistory,
      exerciseNotes,
      bodyweightLogs: [],
      bodyMeasurements: [],
      customMeals,
      cheatLimit: 2,
      cheatMeals: [],
      nutritionProfile: {
        age: null,
        heightCm: null,
        weightKg: null,
        activityLevel: 'moderate',
        trainFreq: 4,
        calculated: false,
        targets: {
          kcal: 2400,
          protein: 160,
          carbs: 260,
          fats: 70,
          fiber: 30,
          waterLiters: 2.5
        }
      },
      tfccConfig: { ...TFCC_DEFAULTS },
      meta: {
        createdAt: Date.now(),
        migratedFrom: null,
        lastBackupAt: null
      }
    };
  }

  function ensureDailyLog(state, isoDate) {
    if (!state.dailyLogs[isoDate]) {
      state.dailyLogs[isoDate] = {
        steps: 0,
        meals: { desayuno: false, post_entreno: false },
        waterMl: 0,
        fiberBonus: 0,
        postureDone: {},
        postureHabits: {},
        note: '',
        workoutsCompleted: []
      };
    }
    const log = state.dailyLogs[isoDate];
    if (!log.meals) log.meals = { desayuno: false, post_entreno: false };
    if (!Array.isArray(log.workoutsCompleted)) log.workoutsCompleted = [];
    if (typeof log.steps !== 'number' || isNaN(log.steps)) log.steps = 0;
    if (typeof log.waterMl !== 'number' || isNaN(log.waterMl)) log.waterMl = 0;
    if (typeof log.fiberBonus !== 'number' || isNaN(log.fiberBonus)) log.fiberBonus = 0;
    if (!log.postureDone || typeof log.postureDone !== 'object') log.postureDone = {};
    if (!log.postureHabits || typeof log.postureHabits !== 'object') log.postureHabits = {};
    if (typeof log.note !== 'string') log.note = '';
    return log;
  }

  function computeEpley1RM(weight, reps) {
    if (!weight || weight <= 0 || !reps || reps <= 0) return 0;
    if (reps === 1) return Math.round(weight * 10) / 10;
    return Math.round(weight * (1 + reps / 30) * 10) / 10;
  }

  function sanitizeMealObj(obj, fallback) {
    const base = fallback || { dish: 'Plato personalizado', macros: '', kcal: 450, protein: 30, carbs: 50, fats: 12, fiber: 5 };
    if (!obj || typeof obj !== 'object') return { ...base };
    const kcal = Number.isFinite(Number(obj.kcal)) ? Number(obj.kcal) : base.kcal;
    const protein = Number.isFinite(Number(obj.protein)) ? Number(obj.protein) : base.protein;
    const carbs = Number.isFinite(Number(obj.carbs)) ? Number(obj.carbs) : base.carbs;
    const fats = Number.isFinite(Number(obj.fats)) ? Number(obj.fats) : base.fats;
    const fiber = Number.isFinite(Number(obj.fiber)) ? Number(obj.fiber) : (base.fiber || 5);
    return {
      dish: typeof obj.dish === 'string' && obj.dish.trim() ? obj.dish.trim() : base.dish,
      macros: typeof obj.macros === 'string' && obj.macros.trim() ? obj.macros.trim() : `~${protein}g P · ${kcal} kcal`,
      kcal,
      protein,
      carbs,
      fats,
      fiber
    };
  }

  function validateAndNormalizeState(rawObj) {
    const def = createDefaultState();
    if (!rawObj || typeof rawObj !== 'object') return def;

    const state = {
      ...def,
      selectedDate: /^\d{4}-\d{2}-\d{2}$/.test(rawObj.selectedDate) ? rawObj.selectedDate : todayISO(),
      selectedWorkoutId: WORKOUT_PLAN.some(w => w.id === rawObj.selectedWorkoutId) ? rawObj.selectedWorkoutId : 'd1',
      selectedProgDayId: WORKOUT_PLAN.some(w => w.id === rawObj.selectedProgDayId) ? rawObj.selectedProgDayId : 'd1',
      selectedProgExId: typeof rawObj.selectedProgExId === 'string' ? rawObj.selectedProgExId : 'd1_e1',
      calYear: Number.isInteger(rawObj.calYear) ? rawObj.calYear : def.calYear,
      calMonth: Number.isInteger(rawObj.calMonth) && rawObj.calMonth >= 0 && rawObj.calMonth <= 11 ? rawObj.calMonth : def.calMonth,
      calSelectedDate: /^\d{4}-\d{2}-\d{2}$/.test(rawObj.calSelectedDate) ? rawObj.calSelectedDate : todayISO(),
      calFilter: typeof rawObj.calFilter === 'string' ? rawObj.calFilter : 'all',
      stepsGoal: Math.max(1000, parseInt(rawObj.stepsGoal, 10) || 9000),
      cheatLimit: Math.max(1, Math.min(7, parseInt(rawObj.cheatLimit, 10) || 2)),
      tfccConfig: { ...TFCC_DEFAULTS, ...(rawObj.tfccConfig || {}) },
      meta: { ...def.meta, ...(rawObj.meta || {}) }
    };

    if (rawObj.nutritionProfile && typeof rawObj.nutritionProfile === 'object') {
      const np = rawObj.nutritionProfile;
      state.nutritionProfile = {
        age: np.age ? parseInt(np.age, 10) : null,
        heightCm: np.heightCm ? parseFloat(np.heightCm) : null,
        weightKg: np.weightKg ? parseFloat(np.weightKg) : null,
        activityLevel: np.activityLevel || 'moderate',
        trainFreq: parseInt(np.trainFreq, 10) || 4,
        calculated: !!np.calculated,
        targets: {
          ...def.nutritionProfile.targets,
          ...(np.targets || {})
        }
      };
    }

    if (rawObj.weights && typeof rawObj.weights === 'object') {
      Object.keys(def.weights).forEach(exId => {
        const v = parseFloat(rawObj.weights[exId]);
        if (!isNaN(v) && v >= 0) state.weights[exId] = v;
      });
    }

    if (rawObj.maxReps && typeof rawObj.maxReps === 'object') {
      Object.keys(def.maxReps).forEach(exId => {
        const v = parseInt(rawObj.maxReps[exId], 10);
        if (!isNaN(v) && v >= 1) state.maxReps[exId] = v;
      });
    }

    if (rawObj.exerciseNotes && typeof rawObj.exerciseNotes === 'object') {
      Object.keys(def.exerciseNotes).forEach(exId => {
        if (typeof rawObj.exerciseNotes[exId] === 'string') {
          state.exerciseNotes[exId] = rawObj.exerciseNotes[exId];
        }
      });
    }

    if (rawObj.exerciseHistory && typeof rawObj.exerciseHistory === 'object') {
      Object.keys(def.exerciseHistory).forEach(exId => {
        const list = rawObj.exerciseHistory[exId];
        if (Array.isArray(list)) {
          state.exerciseHistory[exId] = list
            .filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date))
            .map(item => {
              const weight = Math.max(0, parseFloat(item.weight) || 0);
              const reps = Math.max(1, parseInt(item.reps, 10) || 1);
              return {
                id: item.id || uid('exlog'),
                date: item.date,
                weight,
                reps,
                volume: typeof item.volume === 'number' ? item.volume : weight * reps,
                estimated1RM: computeEpley1RM(weight, reps)
              };
            })
            .sort((a, b) => a.date.localeCompare(b.date));
        }
      });
    }

    if (Array.isArray(rawObj.bodyweightLogs)) {
      state.bodyweightLogs = rawObj.bodyweightLogs
        .filter(b => b && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && parseFloat(b.weight) > 0)
        .map(b => ({
          id: b.id || uid('bw'),
          date: b.date,
          weight: Math.round(parseFloat(b.weight) * 10) / 10
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    if (Array.isArray(rawObj.bodyMeasurements)) {
      state.bodyMeasurements = rawObj.bodyMeasurements
        .filter(m => m && /^\d{4}-\d{2}-\d{2}$/.test(m.date))
        .map(m => ({
          id: m.id || uid('meas'),
          date: m.date,
          waist: m.waist ? Math.round(parseFloat(m.waist) * 10) / 10 : null,
          chest: m.chest ? Math.round(parseFloat(m.chest) * 10) / 10 : null,
          arms: m.arms ? Math.round(parseFloat(m.arms) * 10) / 10 : null
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    if (Array.isArray(rawObj.cheatMeals)) {
      state.cheatMeals = rawObj.cheatMeals
        .filter(c => c && /^\d{4}-\d{2}-\d{2}$/.test(c.date))
        .map(c => ({
          id: c.id || uid('cheat'),
          date: c.date,
          weekKey: c.weekKey || getISOWeekKey(c.date),
          dayLabel: c.dayLabel || c.day || '',
          note: typeof c.note === 'string' ? c.note : '',
          ts: c.ts || Date.now()
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
    }

    DAYS.forEach(d => {
      state.customMeals[d.id] = {
        desayuno: sanitizeMealObj(rawObj.customMeals?.[d.id]?.desayuno, DEFAULT_MEALS[d.id].desayuno),
        post_entreno: sanitizeMealObj(rawObj.customMeals?.[d.id]?.post_entreno, DEFAULT_MEALS[d.id].post_entreno)
      };
    });

    if (rawObj.dailyLogs && typeof rawObj.dailyLogs === 'object') {
      Object.entries(rawObj.dailyLogs).forEach(([iso, log]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !log || typeof log !== 'object') return;
        state.dailyLogs[iso] = {
          steps: Math.max(0, parseInt(log.steps, 10) || 0),
          meals: {
            desayuno: !!(log.meals?.desayuno),
            post_entreno: !!(log.meals?.post_entreno)
          },
          waterMl: Math.max(0, parseInt(log.waterMl, 10) || 0),
          fiberBonus: Math.max(0, parseInt(log.fiberBonus, 10) || 0),
          postureDone: log.postureDone && typeof log.postureDone === 'object' ? log.postureDone : {},
          postureHabits: log.postureHabits && typeof log.postureHabits === 'object' ? log.postureHabits : {},
          note: typeof log.note === 'string' ? log.note : '',
          workoutsCompleted: Array.isArray(log.workoutsCompleted) ? log.workoutsCompleted : []
        };
      });
    }

    if (rawObj.workoutSessions && typeof rawObj.workoutSessions === 'object') {
      Object.entries(rawObj.workoutSessions).forEach(([key, sess]) => {
        if (!sess || typeof sess !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(sess.date)) return;
        state.workoutSessions[key] = sess;
      });
    }

    return state;
  }

  function migrateFromLegacy(legacyRaw, legacyKey) {
    try {
      const backupKey = `boxfit_tfcc_backup_pre_v5_${Date.now()}`;
      localStorage.setItem(backupKey, legacyRaw);
      localStorage.setItem('boxfit_tfcc_backup_done', backupKey);
    } catch {}

    const parsed = JSON.parse(legacyRaw);

    // If upgrading from v4 directly, normalize and preserve everything
    if (legacyKey === 'boxfit_tfcc_tracker_v4' && parsed.schemaVersion === 4) {
      const upgraded = validateAndNormalizeState(parsed);
      upgraded.meta.migratedFrom = legacyKey;
      return upgraded;
    }

    const state = createDefaultState();
    state.meta.migratedFrom = legacyKey;

    if (parsed.selectedWorkoutId && WORKOUT_PLAN.some(w => w.id === parsed.selectedWorkoutId)) {
      state.selectedWorkoutId = parsed.selectedWorkoutId;
    }
    if (parsed.selectedProgExId) state.selectedProgExId = parsed.selectedProgExId;
    if (parsed.stepsGoal) state.stepsGoal = parseInt(parsed.stepsGoal, 10) || 9000;
    if (parsed.cheatLimit) state.cheatLimit = parseInt(parsed.cheatLimit, 10) || 2;
    if (parsed.weights) Object.assign(state.weights, parsed.weights);
    if (parsed.maxReps) Object.assign(state.maxReps, parsed.maxReps);

    if (parsed.exerciseHistory && typeof parsed.exerciseHistory === 'object') {
      Object.entries(parsed.exerciseHistory).forEach(([exId, arr]) => {
        if (!Array.isArray(arr)) return;
        state.exerciseHistory[exId] = arr
          .filter(it => it && /^\d{4}-\d{2}-\d{2}$/.test(it.date))
          .map(it => ({
            id: uid('exlog'),
            date: it.date,
            weight: parseFloat(it.weight) || 0,
            reps: parseInt(it.reps, 10) || 1,
            volume: (parseFloat(it.weight) || 0) * (parseInt(it.reps, 10) || 1),
            estimated1RM: computeEpley1RM(parseFloat(it.weight) || 0, parseInt(it.reps, 10) || 1)
          }));
      });
    }

    if (Array.isArray(parsed.bodyweightLogs)) {
      state.bodyweightLogs = parsed.bodyweightLogs
        .filter(b => b && /^\d{4}-\d{2}-\d{2}$/.test(b.date))
        .map(b => ({ id: uid('bw'), date: b.date, weight: parseFloat(b.weight) }));
    }

    if (Array.isArray(parsed.cheatMeals)) {
      state.cheatMeals = parsed.cheatMeals
        .filter(c => c && /^\d{4}-\d{2}-\d{2}$/.test(c.date))
        .map(c => ({
          id: uid('cheat'),
          date: c.date,
          weekKey: getISOWeekKey(c.date),
          dayLabel: c.day || '',
          note: '',
          ts: c.ts || Date.now()
        }));
    }

    DAYS.forEach(d => {
      if (parsed.customMeals?.[d.id]) {
        state.customMeals[d.id] = {
          desayuno: sanitizeMealObj(parsed.customMeals[d.id].desayuno, DEFAULT_MEALS[d.id].desayuno),
          post_entreno: sanitizeMealObj(parsed.customMeals[d.id].post_entreno, DEFAULT_MEALS[d.id].post_entreno)
        };
      }
    });

    const weekDates = getWeekDatesISO(todayISO());
    weekDates.forEach(wd => {
      const stepsVal = parsed.steps?.[wd.id] || 0;
      const mDone = parsed.mealsDone?.[wd.id] || { desayuno: false, post_entreno: false };
      if (stepsVal > 0 || mDone.desayuno || mDone.post_entreno) {
        const log = ensureDailyLog(state, wd.iso);
        log.steps = Math.max(log.steps, stepsVal);
        log.meals.desayuno = !!mDone.desayuno;
        log.meals.post_entreno = !!mDone.post_entreno;
      }
    });

    if (parsed.calendarLog && typeof parsed.calendarLog === 'object') {
      Object.entries(parsed.calendarLog).forEach(([iso, cal]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !cal) return;
        const log = ensureDailyLog(state, iso);
        if (typeof cal.steps === 'number' && cal.steps > log.steps) log.steps = cal.steps;
        if (typeof cal.mealsDone === 'number' && cal.mealsDone > 0 && !log.meals.desayuno && !log.meals.post_entreno) {
          if (cal.mealsDone >= 1) log.meals.desayuno = true;
          if (cal.mealsDone >= 2) log.meals.post_entreno = true;
        }
        if (Array.isArray(cal.workouts)) {
          cal.workouts.forEach(lbl => {
            if (!log.workoutsCompleted.includes(lbl)) log.workoutsCompleted.push(lbl);
          });
        }
      });
    }

    if (Array.isArray(parsed.physiquePhotos) && parsed.physiquePhotos.length) {
      photoCache = parsed.physiquePhotos
        .filter(p => p && p.dataUrl)
        .map(p => ({
          id: p.id || uid('ph'),
          date: p.date || todayISO(),
          note: p.note || 'Registro de cambio físico',
          category: 'physique',
          angle: 'frontal',
          dataUrl: p.dataUrl,
          createdAt: p.createdAt || Date.now()
        }));
    }

    return validateAndNormalizeState(state);
  }

  function loadStateSync() {
    try {
      const rawV5 = localStorage.getItem(STORAGE_KEY);
      if (rawV5) {
        return validateAndNormalizeState(JSON.parse(rawV5));
      }
      for (const k of LEGACY_KEYS) {
        const legacyRaw = localStorage.getItem(k);
        if (legacyRaw) {
          const migrated = migrateFromLegacy(legacyRaw, k);
          saveState(migrated);
          return migrated;
        }
      }
      return createDefaultState();
    } catch (e) {
      console.error('Error cargando estado:', e);
      return createDefaultState();
    }
  }

  async function initPhotos() {
    const idbPhotos = await idbGetAllPhotos();
    if (idbPhotos !== null) {
      if (photoCache.length > 0) {
        const existingIds = new Set(idbPhotos.map(p => p.id));
        for (const p of photoCache) {
          if (!existingIds.has(p.id)) await idbPutPhoto(p);
        }
        const refreshed = await idbGetAllPhotos();
        photoCache = refreshed || photoCache;
      } else {
        photoCache = idbPhotos;
      }
    }
    return photoCache;
  }

  function getPhotos(category = null) {
    if (!category) return photoCache;
    return photoCache.filter(p => (p.category || 'physique') === category);
  }

  async function addPhoto(photoObj) {
    const item = {
      id: photoObj.id || uid('ph'),
      date: photoObj.date || todayISO(),
      note: photoObj.note || 'Registro de progreso',
      category: photoObj.category || 'physique',
      angle: photoObj.angle || 'frontal',
      dataUrl: photoObj.dataUrl,
      createdAt: photoObj.createdAt || Date.now()
    };
    photoCache.unshift(item);
    await idbPutPhoto(item);
    return item;
  }

  async function removePhoto(id) {
    photoCache = photoCache.filter(p => p.id !== id);
    await idbDeletePhoto(id);
  }

  function pruneOldBackups() {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('boxfit_tfcc_backup_pre_')) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(k => localStorage.removeItem(k));
    } catch {}
  }

  function saveState(state) {
    state.schemaVersion = SCHEMA_VERSION;
    const payload = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, payload);
      return true;
    } catch (e) {
      pruneOldBackups();
      try {
        localStorage.setItem(STORAGE_KEY, payload);
        return true;
      } catch (e2) {
        console.error('Error guardando estado:', e2);
        if (window.BoxfitApp?.showToast) {
          window.BoxfitApp.showToast('⚠️ Error al guardar: almacenamiento del navegador lleno');
        }
        return false;
      }
    }
  }

  async function exportAllData(state) {
    const photos = await initPhotos();
    return {
      app: 'BOXFIT TRACKER',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state,
      photos
    };
  }

  async function importBackupObject(obj) {
    if (!obj || typeof obj !== 'object') {
      throw new Error('El archivo no es un JSON válido.');
    }
    if (!obj.state || typeof obj.state !== 'object') {
      throw new Error('Estructura inválida: falta el objeto "state".');
    }
    const normalized = validateAndNormalizeState(obj.state);
    const cur = localStorage.getItem(STORAGE_KEY);
    if (cur) {
      try {
        localStorage.setItem(`boxfit_tfcc_backup_import_${Date.now()}`, cur);
      } catch {}
    }
    saveState(normalized);

    if (Array.isArray(obj.photos)) {
      await idbClearPhotos();
      photoCache = [];
      for (const p of obj.photos) {
        if (p && p.dataUrl) await addPhoto(p);
      }
    }
    return normalized;
  }

  async function wipeAllStorage() {
    localStorage.removeItem(STORAGE_KEY);
    await idbClearPhotos();
    photoCache = [];
    const fresh = createDefaultState();
    saveState(fresh);
    return fresh;
  }

  return {
    SCHEMA_VERSION,
    STORAGE_KEY,
    createDefaultState,
    ensureDailyLog,
    computeEpley1RM,
    loadStateSync,
    saveState,
    initPhotos,
    getPhotos,
    addPhoto,
    removePhoto,
    exportAllData,
    importBackupObject,
    wipeAllStorage
  };
})();
