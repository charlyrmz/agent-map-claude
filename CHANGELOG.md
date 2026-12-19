# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); las versiones
siguen [SemVer](https://semver.org/lang/es/). Mientras el mod esté en 0.x, una versión menor
puede cambiar su comportamiento.

## [0.3.1] - 2026-12-19

### Corregido

- Los textos con un número concuerdan en singular y plural en los dos idiomas: "1 SUBAGENTE",
  "1 invocación", "1 falló", "1 tool", también en el texto alternativo del mapa y en la
  versión de terminal.
- La entrega en "de vuelta al orquestador" ya no se corta: dice qué agente entregó, cómo y en cuánto
  ("Explore entregó · 16s"), sin "→ Opus 5.5 revisa", que no cabía. Si el tipo de agente es
  muy largo, se recorta el tipo y no el estado ni la duración.

## [0.3.0] - 2026-12-15

### Agregado

- Interfaz en inglés. La opción `idioma` de `/config` admite `auto` (por defecto), `es` y
  `en`; con `auto`, el panel sigue el ajuste `language` de Claude Code y, si no está
  definido, el idioma del sistema.
- `/mapa-agentes es|en|auto` cambia el idioma y lo guarda en `/config`.
- Las filas del mod en `/config` se muestran en el idioma activo.
- README corto en inglés (`README.en.md`).

### Cambiado

- El estado de la sesión guarda qué pasó, no la frase ya escrita: los textos se arman al
  dibujar. Si el mod se actualiza con una sesión abierta, el orquestador, las tarjetas y el
  registro de esa sesión empiezan de cero; el historial del proyecto se conserva.

### Corregido

- En la terminal, "de vuelta al orquestador" ya no muestra el estado del agente en inglés
  ("Plan failed" ahora es "Plan falló").

## [0.2.4] - 2026-12-10

### Cambiado

- El contexto dice de cuánto es el porcentaje: "contexto 22% de 1M".

### Corregido

- La tarjeta de un teammate ya no se queda "en ejecución": marca la entrega al terminar cada
  turno y se reabre cuando recibe otro mensaje.

## [0.2.3] - 2026-12-10

### Agregado

- Los errores internos del mod aparecen en rojo en el registro de la sesión.
- El historial indica cuándo se guardó la sesión por última vez, o si no se pudo guardar.
- README del plugin, en inglés: qué ejecuta, qué guarda y qué cambia.

### Corregido

- Si falla la migración de un historial antiguo, la sesión actual se guarda igual.

## [0.2.2] - 2026-12-10

### Agregado

- Ícono del mod.

### Corregido

- El historial guarda las sesiones de la app de escritorio. Antes solo guardaba las de la
  terminal.
- Dos ventanas abiertas en el mismo proyecto ya no se pisan el historial.

### Cambiado

- El historial es por repositorio: las subcarpetas y los worktrees suman al mismo proyecto.
  Lo que ya tenías guardado se migra solo al abrir una sesión.

## [0.2.1] - 2026-12-09

### Cambiado

- Cada recuadro del mapa resalta su título con una franja tenue de su color.
- "De vuelta al orquestador" titila lento mientras el orquestador atiende una entrega.
- Las tarjetas de los agentes reservan dos renglones para describir su tarea.

### Corregido

- La tercera tarjeta de cada fila ya no se sale del recuadro "Agentes en ejecución", y el
  conteo de herramientas ya no se corta.
- El contador del advisor ya no incluye las llamadas que se quedaron sin respuesta.
- El mapa ya no dice "consulta al advisor…" cuando la consulta terminó: muestra lo que hace
  el orquestador y marca "consultado en este turno" en la sección del advisor.

## [0.2.0] - 2026-12-09

### Agregado

- **Reglas ajustables desde `/config`:** apagarlas, fijar la familia de un tipo de agente
  (`implementer=haiku, reviewer=opus`) y elegir la familia por defecto.
- **Familia Fable:** se puede pedir, asignar o elegir por defecto. Ninguna regla de fábrica
  la elige, porque cuesta el doble que Opus.
- **Historial por proyecto:** sesiones, llamadas del orquestador y subagentes más usados. Se
  guarda en tu equipo y solo incluye conteos.
- **Tiempo en vivo** en las tarjetas de los agentes en ejecución.
- **Marca "⛓ forzado"** cuando un agente corre con otra familia que la pedida.

### Cambiado

- Las reglas de modelo también se aplican a los agentes de workflow y a los teammates (estos
  últimos, sin prueba real todavía). Si quieres que conserven su modelo, apaga las reglas en
  `/config`.
- El manifiesto declara la versión mínima de Claude Code (`engines`: 2.1.330 o posterior).

### Corregido

- El panel ya no parpadea en negro ni cambia de alto con cada actualización.

## [0.1.0] - 2026-11-28

- Primera versión: panel lateral con el orquestador, sus herramientas, los subagentes, sus
  entregas y el registro de la sesión; reglas de modelo por tipo de agente (Opus planifica,
  Sonnet programa, Haiku explora).

[0.3.1]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.3.1
[0.3.0]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.3.0
[0.2.4]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.2.4
[0.2.3]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.2.3
[0.2.2]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.2.2
[0.2.1]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.2.1
[0.2.0]: https://github.com/charlyrmz/agent-map-claude/releases/tag/mapa-agentes--v0.2.0
[0.1.0]: https://github.com/charlyrmz/agent-map-claude/commit/04157b3
