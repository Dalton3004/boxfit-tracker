# BOXFIT TRACKER 🥊

Aplicación web progresiva (sin servidor, 100% compatible con GitHub Pages) para seguimiento integral de transformación física: hipertrofia para boxeo, corrección postural, recomposición corporal, calendario histórico y analíticas de progreso.

## Características Principales

- **Dashboard "Hoy" + MI TRANSFORMACIÓN**: Centro de control con anillos SVG animados, progreso muscular, evolución corporal, estado postural, consistencia semanal y objetivos pendientes.
- **Rutina de Hipertrofia (4 Días + Protocolo Personal TFCC)**:
  - Registro individual por serie (`kg` y `reps`), volumen total, duración, detección de récords personales (PR), estimación de 1RM (Epley), tendencia de progresión y notas por ejercicio.
- **Módulo Postura (`🧍 Postura`)**:
  - **A. Rutina Postural** 100% TFCC-Safe con ilustraciones SVG, instrucciones paso a paso, series, repeticiones/duración, descanso y errores a evitar.
  - **B. Seguimiento Postural**: Registro de fotografías por ángulo (`Perfil`, `Espalda`, `Frontal`) en IndexedDB y comparativa visual Inicial vs Actual.
  - **C. Hábitos Diarios**: Checklist diario para postura natural y funcional sin rigidez.
- **Recomposición Corporal y Nutrición (`🥩 Comidas`)**:
  - Desayunos, meriendas post-entreno, alternativas rápidas, calorías, proteínas, carbohidratos, grasas, **fibra**, **hidratación** y calculadora personalizada de objetivos (edad, altura, peso, actividad y frecuencia).
  - **Cheat Meals** aislado por semana ISO conservando el historial completo.
- **Calendario Histórico (`📅 Calendario`)**: Registros reales por fecha `YYYY-MM-DD` incluyendo entrenamientos, postura, nutrición, pasos, medidas corporales, fotos y notas.
- **Progreso y Analíticas (`📈 Progreso`)**: Gráficas SVG interactivas de peso corporal, cargas/1RM/reps, volumen total, **cintura/pecho/brazos**, evolución postural, adherencia nutricional y galería en IndexedDB.
- **Almacenamiento, Migración v5 y Backups**: Migración automática con copia de seguridad previa desde `v1`/`v2`/`v3`/`v4` y exportación/importación JSON validada.

## Estructura del Proyecto

```text
boxfit-tracker/
├── index.html
├── .nojekyll
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── data.js
    ├── storage.js
    ├── timer.js
    ├── workout.js
    ├── posture.js
    ├── nutrition.js
    ├── calendar.js
    ├── progress.js
    └── app.js
```

## Cómo publicar en GitHub Pages

1. Sube todos los archivos del repositorio a la rama `main`.
2. En GitHub ve a **Settings → Pages → Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
3. Guarda los cambios y abre `https://<tu-usuario>.github.io/boxfit-tracker/`.
