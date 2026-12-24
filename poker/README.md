# Mesa de Entrenamiento (póker)

Abre `index.html` en el navegador. No necesita instalación ni conexión.

- **Mesa:** manos simuladas contra rivales virtuales, con consejo o en modo alumno.
- **Repaso de historial:** manos de Winamax ya terminadas, paso a paso.
- **Tablas:** manos de apertura según posición y pila.

No admite introducir cartas a mano: no está pensada como ayuda durante partidas reales,
algo que las salas de póker prohíben.

Los consejos son reglas de estrategia más equity por simulación; no es un solver.

## Estructuras

Expresso (500 fichas, 10/20, 90 s) y Nitro (300, 1 min) según guías publicadas; Turbo y
Deepstack son valores orientativos. Trident Space KO: 4 niveles copiados de la ficha del torneo; no calcula las recompensas KO.
Space KO (6 por mesa): 8 niveles copiados de la ficha del torneo.
Torneos Pro (20.000, 6 por mesa): 14 niveles copiados de la ficha.
De ahí en adelante, en los tres, cada nivel dobla al de 4 niveles antes.
Los niveles intermedios son una progresión genérica
salvo que se copien los reales en «Niveles exactos».

## Desarrollo

Editar `src/`, luego `node build.js` y `node --test test/*.test.js`.

## Dudas con IA

El botón «Preguntar» usa Claude cuando la página está publicada como artefacto con la
capacidad `sample`. Abierta como archivo, copia la pregunta para pegarla en Claude.
