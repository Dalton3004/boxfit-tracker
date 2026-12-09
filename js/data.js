'use strict';

window.BoxfitData = (() => {
  const DAYS = [
    { id: 'lun', short: 'LUN', name: 'Lunes' },
    { id: 'mar', short: 'MAR', name: 'Martes' },
    { id: 'mie', short: 'MIÉ', name: 'Miércoles' },
    { id: 'jue', short: 'JUE', name: 'Jueves' },
    { id: 'vie', short: 'VIE', name: 'Viernes' },
    { id: 'sab', short: 'SÁB', name: 'Sábado' },
    { id: 'dom', short: 'DOM', name: 'Domingo' }
  ];

  const MONTH_NAMES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const WORKOUT_PLAN = [
    {
      id: 'd1',
      dayLabel: 'Día 1',
      title: 'Torso Empuje + Estabilidad',
      desc: 'Pecho, hombros, tríceps y manguito rotador. Agarre neutro para proteger TFCC.',
      exercises: [
        { id: 'd1_e1', name: 'Press de Banca Plano con Mancuernas (Agarre Neutro)', sets: 4, reps: '8-12', defaultReps: 10, rest: 90, defaultWeight: 22, tfcc: true, note: 'Palmas enfrentadas (agarre neutro). Mantén la muñeca vertical y alineada con el antebrazo para cero cizallamiento en el TFCC.' },
        { id: 'd1_e2', name: 'Press Inclinado en Máquina / Multipower', sets: 3, reps: '10-12', defaultReps: 10, rest: 90, defaultWeight: 40, tfcc: false, note: 'Bajada controlada de 2-3 segundos. Codos a 45° del torso para proteger hombros de boxeador.' },
        { id: 'd1_e3', name: 'Elevaciones Laterales con Mancuernas o Polea', sets: 4, reps: '12-15', defaultReps: 14, rest: 60, defaultWeight: 10, tfcc: false, note: 'Clave para sostener la guardia alta sin fatiga. Sube guiando con los codos, sin balancear la espalda.' },
        { id: 'd1_e4', name: 'Jalón de Tríceps en Polea con Cuerda', sets: 3, reps: '12-15', defaultReps: 12, rest: 60, defaultWeight: 25, tfcc: true, note: 'La cuerda permite agarre neutro natural y extiende el codo sin estrés cubital.' },
        { id: 'd1_e5', name: 'Face Pull en Polea con Cuerda', sets: 3, reps: '15', defaultReps: 15, rest: 60, defaultWeight: 20, tfcc: false, note: 'Lleva la cuerda hacia la frente rotando pulgares atrás. Salud escapular y postura.' }
      ]
    },
    {
      id: 'd2',
      dayLabel: 'Día 2',
      title: 'Pierna + Antebrazos TFCC',
      desc: 'Base de golpeo y desplazamiento sin carga axial riesgosa + bloque seguro de antebrazo.',
      exercises: [
        { id: 'd2_e1', name: 'Prensa de Piernas 45°', sets: 4, reps: '10-12', defaultReps: 12, rest: 120, defaultWeight: 120, tfcc: false, note: 'Cero estrés en muñecas y columna. Baja profundo sin despegar el lumbar del respaldo.' },
        { id: 'd2_e2', name: 'Zancadas Búlgaras con Mancuernas (Agarre Neutro)', sets: 3, reps: '10 / pierna', defaultReps: 10, rest: 90, defaultWeight: 14, tfcc: true, note: 'Estabilidad unilateral para pivotes y entradas. Usa straps si notas fatiga en la muñeca.' },
        { id: 'd2_e3', name: 'Curl Femoral Sentado o Tumbado', sets: 3, reps: '12-15', defaultReps: 12, rest: 75, defaultWeight: 45, tfcc: false, note: 'Excéntrica de 2 segundos. Protege rodilla y mejora el frenado en desplazamientos.' },
        { id: 'd2_e4', name: 'Elevación de Talones en Prensa / Máquina', sets: 4, reps: '15', defaultReps: 15, rest: 60, defaultWeight: 70, tfcc: false, note: 'Pausa de 1 segundo arriba para reactividad en puntas de pie.' },
        { id: 'd2_e5', name: 'Curl Martillo con Mancuernas (TFCC-Safe)', sets: 3, reps: '10-12', defaultReps: 12, rest: 60, defaultWeight: 14, tfcc: true, note: 'Agarre neutro estricto. Hipertrofia de braquiorradial y antebrazo sin supinación dolorosa.' },
        { id: 'd2_e6', name: 'Pronación / Supinación Controlada (Mancuerna Ligera)', sets: 3, reps: '12-15 / lado', defaultReps: 14, rest: 45, defaultWeight: 3, tfcc: true, note: 'Codo pegado al cuerpo a 90° o apoyado en el muslo. Gira lento 3s sin llegar a zona de dolor.' }
      ]
    },
    {
      id: 'd3',
      dayLabel: 'Día 3',
      title: 'Torso Tirón + Core Anti-Rotación',
      desc: 'Espalda densa, tracción en agarre neutro y core para absorber golpes.',
      exercises: [
        { id: 'd3_e1', name: 'Jalón al Pecho en Polea (Agarre Neutro / Triángulo)', sets: 4, reps: '8-12', defaultReps: 10, rest: 90, defaultWeight: 55, tfcc: true, note: 'El agarre neutro elimina la torsión cubital. Inicia deprimiendo los hombros.' },
        { id: 'd3_e2', name: 'Remo en Máquina Pecho Apoyado (Agarre Neutro)', sets: 4, reps: '10-12', defaultReps: 12, rest: 90, defaultWeight: 45, tfcc: true, note: 'Máxima hipertrofia de espalda media sin fatiga lumbar.' },
        { id: 'd3_e3', name: 'Remo Unilateral en Polea Baja (Agarre Neutro)', sets: 3, reps: '12 / lado', defaultReps: 12, rest: 60, defaultWeight: 22, tfcc: true, note: 'Tracción controlada que fortalece la cadena cruzada del boxeo.' },
        { id: 'd3_e4', name: 'Curl de Bíceps en Polea Baja con Cuerda', sets: 3, reps: '12-15', defaultReps: 14, rest: 60, defaultWeight: 22, tfcc: true, note: 'Tensión constante manteniendo muñecas neutras.' },
        { id: 'd3_e5', name: 'Pallof Press en Polea (Anti-Rotación)', sets: 3, reps: '12 / lado', defaultReps: 12, rest: 60, defaultWeight: 15, tfcc: false, note: 'Extiende los brazos al frente resistiendo el giro de la polea. Core sólido de guardia.' },
        { id: 'd3_e6', name: 'Crunch en Polea Alta con Cuerda', sets: 3, reps: '15', defaultReps: 15, rest: 45, defaultWeight: 30, tfcc: false, note: 'Flexiona la columna redondeando costillas hacia la pelvis, sin tirar del cuello.' }
      ]
    },
    {
      id: 'd4',
      dayLabel: 'Día 4',
      title: 'Hombros, Antebrazos TFCC + Core',
      desc: 'Resistencia de deltoides, estabilidad isométrica de agarre y rotación controlada.',
      exercises: [
        { id: 'd4_e1', name: 'Press Militar Sentado con Mancuernas (Agarre Neutro)', sets: 4, reps: '8-12', defaultReps: 10, rest: 90, defaultWeight: 16, tfcc: true, note: 'Palmas mirándose entre sí. Codos ligeramente adelantados, muñeca bloqueada y neutra.' },
        { id: 'd4_e2', name: 'Pájaros / Rear Delt Fly en Máquina', sets: 3, reps: '12-15', defaultReps: 14, rest: 60, defaultWeight: 30, tfcc: false, note: 'Equilibra el hombro posterior frente al alto volumen de jabs y rectos.' },
        { id: 'd4_e3', name: 'Extensión de Tríceps sobre Cabeza con Cuerda', sets: 3, reps: '12-15', defaultReps: 14, rest: 60, defaultWeight: 22, tfcc: true, note: 'Estiramiento completo de la cabeza larga del tríceps sin doblar la muñeca.' },
        { id: 'd4_e4', name: 'Paseo del Granjero (Farmer’s Carry) — Agarre Neutro', sets: 3, reps: '35-40 seg', defaultReps: 40, rest: 75, defaultWeight: 24, tfcc: true, note: 'Isometría pura de antebrazo y agarre. Cero movimiento articular en muñeca; hombros atrás.' },
        { id: 'd4_e5', name: 'Pinza de Disco Isométrica (Plate Pinch)', sets: 3, reps: '30 seg', defaultReps: 30, rest: 45, defaultWeight: 10, tfcc: true, note: 'Sostén 1 o 2 discos juntos con los dedos en neutro. Fortalece agarre sin hiperextensión.' },
        { id: 'd4_e6', name: 'Leñador en Polea (Woodchopper Controlado)', sets: 3, reps: '12 / lado', defaultReps: 12, rest: 60, defaultWeight: 18, tfcc: false, note: 'Rotación controlada de cadera y torso para ganchos y cruzados.' }
      ]
    }
  ];

  const DEFAULT_MEALS = {
    lun: {
      desayuno: { dish: '3 huevos revueltos + 2 tostadas integrales + 1 plátano', macros: '~32g P · 580 kcal', kcal: 580, protein: 32, carbs: 64, fats: 20 },
      post_entreno: { dish: 'Batido 1 scoop proteína + 1 plátano + 50g avena + leche/agua', macros: '~34g P · 460 kcal', kcal: 460, protein: 34, carbs: 62, fats: 7 }
    },
    mar: {
      desayuno: { dish: '80g avena cocida + 1 scoop proteína + 15g mantequilla de maní', macros: '~34g P · 560 kcal', kcal: 560, protein: 34, carbs: 60, fats: 16 },
      post_entreno: { dish: '250g yogur griego natural + 40g granola/avena + frutos rojos o miel', macros: '~28g P · 420 kcal', kcal: 420, protein: 28, carbs: 50, fats: 10 }
    },
    mie: {
      desayuno: { dish: 'Tortilla de 3 huevos + 1 rebanada queso fresco + pan integral + 1 manzana', macros: '~33g P · 570 kcal', kcal: 570, protein: 33, carbs: 54, fats: 22 },
      post_entreno: { dish: 'Sándwich de 120g atún al agua + 2 rebanadas pan integral + 1 plátano', macros: '~35g P · 450 kcal', kcal: 450, protein: 35, carbs: 60, fats: 6 }
    },
    jue: {
      desayuno: { dish: '250g yogur griego + 60g avena + 1 plátano + 15g nueces', macros: '~30g P · 550 kcal', kcal: 550, protein: 30, carbs: 62, fats: 18 },
      post_entreno: { dish: '150g pechuga de pollo desmenuzada + 2 tortillas de maíz/trigo + fruta', macros: '~38g P · 480 kcal', kcal: 480, protein: 38, carbs: 56, fats: 9 }
    },
    vie: {
      desayuno: { dish: '3 huevos a la plancha + 2 tostadas integrales + 1 naranja', macros: '~28g P · 520 kcal', kcal: 520, protein: 28, carbs: 52, fats: 20 },
      post_entreno: { dish: 'Batido 1 scoop proteína + 2 tostadas de arroz/pan con miel + 20g almendras', macros: '~30g P · 430 kcal', kcal: 430, protein: 30, carbs: 48, fats: 12 }
    },
    sab: {
      desayuno: { dish: 'Pancakes de 2 huevos + 70g avena + 1 plátano + mantequilla de maní', macros: '~28g P · 610 kcal', kcal: 610, protein: 28, carbs: 74, fats: 19 },
      post_entreno: { dish: '200g queso cottage/requesón + 1 plátano + 30g avena o miel', macros: '~28g P · 410 kcal', kcal: 410, protein: 28, carbs: 54, fats: 8 }
    },
    dom: {
      desayuno: { dish: '80g avena + 1 scoop proteína + frutos rojos o plátano + nueces', macros: '~34g P · 590 kcal', kcal: 590, protein: 34, carbs: 64, fats: 18 },
      post_entreno: { dish: 'Sándwich doble de 120g pollo/pavo en pan integral + yogur griego', macros: '~38g P · 490 kcal', kcal: 490, protein: 38, carbs: 52, fats: 12 }
    }
  };

  const MEAL_SWAPS = {
    desayuno: [
      { dish: '3 huevos revueltos + 2 tostadas integrales + 1 plátano', kcal: 580, protein: 32, carbs: 64, fats: 20 },
      { dish: '80g avena + 1 scoop proteína + 15g mantequilla de maní', kcal: 560, protein: 34, carbs: 60, fats: 16 },
      { dish: '250g yogur griego + 60g granola/avena + fruta', kcal: 510, protein: 29, carbs: 62, fats: 13 },
      { dish: 'Pancakes de 2 huevos + 70g avena + 1 plátano', kcal: 560, protein: 26, carbs: 72, fats: 15 }
    ],
    post_entreno: [
      { dish: 'Batido 1 scoop proteína + 1 plátano + 50g avena', kcal: 450, protein: 33, carbs: 60, fats: 7 },
      { dish: '250g yogur griego natural + 40g granola + miel', kcal: 420, protein: 28, carbs: 50, fats: 10 },
      { dish: 'Sándwich de 120g atún o pollo + 2 panes integrales + fruta', kcal: 460, protein: 36, carbs: 58, fats: 7 },
      { dish: '3 huevos duros/revueltos + 2 tostadas integrales + 1 plátano', kcal: 560, protein: 31, carbs: 60, fats: 20 },
      { dish: '200g queso cottage/requesón + fruta + 20g nueces', kcal: 430, protein: 29, carbs: 38, fats: 16 }
    ]
  };

  const TFCC_DEFAULTS = {
    enabled: true,
    showBanner: true,
    useStrapsHint: true,
    allowedNote: 'Agarre neutro (martillo, cuerda, triángulo), isométricos de agarre, pronación/supinación ligera con codo apoyado a 90°.',
    avoidNote: 'Curls de muñeca pesados en supinación, flexiones con palma plana en el suelo o barra recta si genera molestia cubital.'
  };

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function parseISO(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return new Date();
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function toISO(dateObj) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  function addDaysISO(iso, delta) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + delta);
    return toISO(d);
  }

  function getISOWeekKey(iso) {
    const d = parseISO(iso || todayISO());
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
    return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function getWeekDatesISO(refISO) {
    const d = parseISO(refISO || todayISO());
    const jsDay = d.getDay();
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
    return DAYS.map((dayObj, idx) => {
      const cur = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
      return {
        ...dayObj,
        iso: toISO(cur),
        dayNum: cur.getDate(),
        monthNum: cur.getMonth() + 1
      };
    });
  }

  function getDayIdFromISO(iso) {
    const d = parseISO(iso || todayISO());
    const map = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
    return map[d.getDay()] || 'lun';
  }

  function getDayObjFromISO(iso) {
    const id = getDayIdFromISO(iso);
    return DAYS.find(d => d.id === id) || DAYS[0];
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findExercise(exId) {
    for (const w of WORKOUT_PLAN) {
      const ex = w.exercises.find(e => e.id === exId);
      if (ex) return { day: w, ex };
    }
    return null;
  }

  return {
    DAYS,
    MONTH_NAMES,
    WORKOUT_PLAN,
    DEFAULT_MEALS,
    MEAL_SWAPS,
    TFCC_DEFAULTS,
    todayISO,
    parseISO,
    toISO,
    addDaysISO,
    getISOWeekKey,
    getWeekDatesISO,
    getDayIdFromISO,
    getDayObjFromISO,
    uid,
    escapeHtml,
    findExercise
  };
})();
