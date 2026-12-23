# Mesa de Entrenamiento (póker)

Abre `index.html` en el navegador. No necesita instalación ni conexión.

- **Mesa:** manos simuladas contra rivales virtuales, con consejo o en modo alumno.
- **Repaso de historial:** manos de Winamax ya terminadas, paso a paso.
- **Tablas:** manos de apertura según posición y pila.

No admite introducir cartas a mano: no está pensada como ayuda durante partidas reales,
algo que las salas de póker prohíben.

Los consejos son reglas de estrategia más equity por simulación; no es un solver.

## Desarrollo

Editar `src/`, luego `node build.js` y `node --test test/*.test.js`.
