# Bubbulú v3: diseño

Fecha: 2026-12-21 · Estado: aprobado

## Objetivo

Renovar la funcionalidad y el aspecto de Bubbulú sin cambiar de stack (React 18 + Vite, sin librerías nuevas).

## Decisiones

| Tema | Decisión |
|---|---|
| Categorías | Una sola selección que une color y mood: cada categoría tiene nombre, emoji y color. Editables, se pueden añadir y borrar. |
| Categorías por defecto | 🪴 Calmado (verde), 🌳 Mirando al futuro (azul), 🪨 Presente (ámbar), 🌤️ Algo preocupado (rojo). |
| Migración | Los datos de `bubbulu_v2` pasan a `bubbulu_v3`. Cada burbuja toma la categoría de su mood antiguo. |
| IA | Groq o Gemini. La clave la pone el usuario y se guarda solo en `localStorage`. No hay ninguna clave en el código. Sin clave, la acción de IA abre Ajustes. |
| Modelos | «Probar conexión» descarga la lista de modelos del proveedor. El modelo se puede elegir. |
| Descomponer | La IA divide la burbuja en pasos (máx. 6). Cada paso tiene «⚡ Trocear en 2 min»: la IA lo divide en subtareas de ≤2 min (máx. 10). Pasos y subtareas también se editan a mano. |
| Minutero | Esfera dividida en segmentos de 2 min, una subtarea por segmento, máximo 20 min (10 subtareas). Va de una en una: al terminar el tiempo o al marcarla hecha, la burbuja explota y empieza la siguiente. Se puede pausar y saltar. |
| Exportar | «Copiar lista» copia al portapapeles un texto agrupado por categoría. «Copia de seguridad» exporta e importa un archivo `.json`. |
| Papelera | Aviso con «Deshacer» al explotar o eliminar. Vista de papelera para restaurar burbujas cumplidas o eliminadas. |
| Estilo | Se mantiene el estilo de noche: burbujas iridiscentes, nebulosa de fondo, más contraste, respeto a `prefers-reduced-motion`. |

## Arquitectura

```
src/
  main.jsx, App.jsx          composición y estado global
  index.css                  tokens de diseño y estilos
  lib/storage.js             carga, migración y guardado
  lib/ai.js                  Groq y Gemini, listado de modelos, errores
  lib/export.js              texto plano y JSON
  lib/util.js                utilidades
  components/BubbleCanvas.jsx  física por refs (sin re-render a 60 fps)
  components/Composer.jsx      nueva burbuja
  components/Detail.jsx        detalle, pasos, subtareas
  components/Timer.jsx         minutero con reloj
  components/Settings.jsx      IA, categorías, datos
  components/Archive.jsx       papelera y cumplidas
  components/Stats.jsx         estadísticas
  components/Sheet.jsx, Toast.jsx
```

## Modelo de datos (v3)

```js
thought = { id, texto, fecha, categoria, estado: 'activo'|'cumplido'|'eliminado',
            cerradoEn?, nodos: [{ id, texto, completado, micro: [{ id, texto, completado }] }] }
category = { id, nombre, emoji, color }
settings = { provider: 'groq'|'gemini', keys: { groq, gemini }, models: { groq, gemini } }
timer = { thoughtId, nodoId, items: [microId], index, restante, corriendo }
```

## Errores

Sin clave, clave inválida (401/403), límite de uso (429), tiempo de espera agotado, JSON inválido, modelo no disponible. Cada uno con su mensaje y, si aplica, un botón a Ajustes.

## Comprobación

Build de Vite. Prueba en navegador con Playwright: crear burbuja, editar categorías, migración desde v2, trocear a mano, minutero, copiar lista, exportar/importar, deshacer y papelera. La IA se prueba con respuestas simuladas, porque no hay clave real.
