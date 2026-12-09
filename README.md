# BOXFIT TRACKER 🥊

Aplicación web progresiva (sin servidor, 100% compatible con GitHub Pages) para seguimiento integral de entrenamiento de hipertrofia para boxeo, nutrición, actividad diaria (NEAT), calendario histórico y analíticas de progreso.

## Características Principales

- **Dashboard de Control ("Hoy")**: Indicadores circulares animados, resumen semanal, mensajes contextuales, checklist rápido de comidas, pasos diarios y accesos directos.
- **Sistema de Entrenamiento (4 Días + Protocolo Personal TFCC)**:
  - Registro individual de cada serie (`kg` y `reps`), volumen total de sesión, duración y porcentaje de cumplimiento.
  - Detección automática de récords personales (PR), estimación de 1RM (fórmula de Epley) e indicador de tendencia frente a la sesión anterior.
  - Notas personales por ejercicio y configuración editable del protocolo TFCC.
- **Temporizador Inteligente**: Basado en marcas de tiempo reales (`endAt`), persistente entre vistas y pestañas en segundo plano, con alerta sonora y notificaciones del navegador.
- **Nutrición y Cheat Meals**:
  - Desayuno y merienda post-entreno con calorías, proteínas, carbohidratos y grasas, edición/intercambio rápido y comparativa semanal/mensual.
  - Contador de **Cheat Meals aislado por semana ISO** (no mezcla semanas anteriores) conservando el historial completo.
- **Calendario Histórico Integral**: Registros reales por fecha `YYYY-MM-DD`, navegación por mes y año, filtros por tipo de actividad y notas diarias.
- **Analíticas y Galería de Progreso**: Gráficas SVG interactivas con selector de período (`7d`, `30d`, `90d`, `Todo`), comparativa de fotos y almacenamiento de imágenes en **IndexedDB**.
- **Almacenamiento, Migración y Backups**:
  - Esquema `v4` basado en fechas reales `YYYY-MM-DD`.
  - Migración automática con copia de seguridad previa desde `v1`, `v2` y `v3`.
  - Exportación e importación completa en JSON con validación previa.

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
