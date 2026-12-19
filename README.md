# Mapa de agentes para Claude Code

**Español** · [English](README.en.md)

<img src="docs/icono.svg" alt="Cangrejo en pixel art que sostiene un mapa" width="128">

Mod de Claude Code que añade un panel lateral con el trabajo agéntico **en vivo**: qué
hace el orquestador, qué herramientas usa, qué subagentes lanza, con qué modelo corre
cada uno, cuándo entregan y qué queda en el registro de la sesión. Existe para que la
orquestación deje de ser una caja negra: al delegar trabajo en subagentes se ve, sin
leer la transcripción, quién trabaja, en qué y si el reparto de modelos es el correcto.
Además aplica **reglas de modelo** al lanzar cada subagente: Opus planifica y revisa,
Sonnet programa y Haiku explora. El panel está en español y en inglés.

**Stack:** TypeScript · API de mods (function hooks) de Claude Code 2.1.330 · SVG con
animación SMIL · `claude plugin test` · GitHub Actions

> Proyecto personal, no oficial: no está afiliado a Anthropic ni respaldado por ella. Claude y
> Claude Code son marcas de Anthropic.

## Resultado visual

![Mapa de agentes durante una prueba con cuatro subagentes](docs/mapa_agentes.gif)

El mapa durante una prueba con tres `Explore` y un `general-purpose` en segundo plano:
cada tarjeta muestra su modelo y de dónde salió (`✎ pedido` al lanzarlo o `✓ regla` del
mod), el cangrejo se mueve mientras su agente trabaja y "de vuelta al orquestador" se
enciende con cada entrega.

## Arquitectura

```mermaid
flowchart LR
    M[Motor de Claude Code] -- eventos --> H[hooks<br/>register.tsx]
    H -- agent.spawn --> R[reglas.ts<br/>elige el modelo]
    R -- modelo --> M
    H -- update --> S[(estado de la sesión<br/>14 átomos)]
    H -- guarda por turno --> D[($.store<br/>historial por proyecto)]
    D -- totales --> S
    S -- read --> U[ui.render del panel]
    X[textos.ts<br/>es · en] -- frases --> U
    U -- escritorio --> V[mapa-svg.ts<br/>SVG animado]
    U -- terminal --> T[versión de texto]
```

El motor avisa de cada cosa que pasa (un turno, una herramienta, un subagente que
arranca o entrega). Los hooks solo anotan esos hechos en el estado de la sesión, y el
panel se vuelve a dibujar cada vez que cambia un valor que leyó. Las frases salen de
`textos.ts` al dibujar, en el idioma elegido.

```
.
├── .claude-plugin/marketplace.json  # hace del repo un marketplace: /plugin install
├── .github/workflows/ci.yml         # valida el mod y corre sus pruebas en cada push
├── CHANGELOG.md                     # cambios de cada versión
├── README.en.md                     # guía de uso en inglés, con las decisiones en resumen
├── docs/                            # GIF del panel en una sesión real, captura en inglés, ícono y portada
└── mapa-agentes/                    # el mod
    ├── README.md                    # descripción en inglés para el directorio de plugins
    ├── .claude-plugin/              # manifiesto (nombre, versión, opciones) e ícono
    ├── hooks/
    │   ├── hooks.json               # declara el módulo de hooks
    │   ├── register.tsx             # hooks de eventos, reglas al lanzar y dibujo del panel
    │   ├── reglas.ts                # tipo de agente → familia de modelo; nombres cortos
    │   ├── mapa-svg.ts              # construye el mapa SVG y el cangrejo en pixel art
    │   ├── historial.ts             # historial por proyecto: claves, validación, retención, totales
    │   ├── textos.ts                # todos los textos del panel (es, en) y la elección del idioma
    │   └── mapa.test.tsx            # pruebas con el motor real (claude plugin test)
    └── types/index.d.ts             # contrato del estado y del historial guardado
```

## Fuente de datos

No hay archivos ni API externa: los datos son los **eventos del motor** de Claude Code,
recibidos por hooks que observan sin alterar nada (salvo el modelo en `agent.spawn`).

| Evento | Cuándo ocurre | Qué alimenta en el mapa |
|---|---|---|
| `session.start` | al abrir la sesión | modelo, carpeta del proyecto, contexto inicial |
| `turn.start` / `turn.complete` | inicio y fin de cada turno | estado del orquestador (pensando / en espera), turnos |
| `turn.step` | cada petición al modelo | modelo y esfuerzo reales; consultas al advisor (`serverToolUses`) |
| `tool.call` | cada herramienta | conteo por herramienta del orquestador; última herramienta de cada subagente |
| `agent.offer` | el motor lista un tipo de agente | agentes disponibles y su origen (`built-in`, `plugin`, `userSettings`) |
| `agent.spawn` | un subagente va a arrancar | aplica la regla de modelo; tarjeta nueva e invocaciones |
| `agent.report` | un subagente entrega | estado final, duración, "de vuelta al orquestador" |
| `session.measure` | cuando una cifra de uso cambia | porcentaje de contexto usado |
| `$.session.usage()` (consulta, no evento) | al iniciar y tras cada turno | porcentaje de contexto, como respaldo |
| `$.settings.read({ key: 'language' })` (consulta) | al iniciar, con el idioma en `auto` | idioma del panel |

El estado (`types/index.d.ts`) vive en `$.state`, que es **por sesión**: cada proyecto
ve solo su propia actividad.

## Decisiones de diseño

### Las reglas de modelo las aplica el mod, no una instrucción en el prompt

Una instrucción del tipo "usa Haiku para explorar" depende de que el modelo la recuerde
en cada llamada. El hook `agent.spawn` corre **antes** de que arranque el subagente y
puede cambiar su modelo, así que la regla se cumple siempre y queda registrada. No se
aplica a los forks, que siempre heredan el modelo de la sesión, ni a las reanudaciones, que
el motor solo deja rechazar. Sí se aplica a los agentes de workflow y a los teammates:

| Tipo de agente | Familia | Ejemplos |
|---|---|---|
| Planificar, analizar, revisar | Opus | `Plan`, `architect`, `reviewer`, `*-reviewer` |
| Leer y explorar | Haiku | `Explore`, `explorer`, `web-fetch`, `claude-code-guide` |
| Todo lo demás (programar) | Sonnet | `general-purpose`, `implementer`, `*-build-resolver` |

Fable es una familia conocida (color propio, válida en `/config` y en la detección de
"forzado"), pero ninguna regla de fábrica la elige: cuesta el doble que Opus por token
(8 y 40 USD por millón de entrada y salida, contra 4 y 20, según la lista de precios de
la API de noviembre de 2026). Subir ese gasto debe ser una decisión explícita: pedirla al
lanzar, asignarla (`reviewer=fable`) o elegirla como familia por defecto.

La regla se aplica a los agentes **integrados** y a los **propios** (`~/.claude/agents`,
`.claude/agents`). Los agentes de **plugins de terceros** conservan el modelo con que los
definió su autor (la tarjeta los marca como `◆ definido`): instalar el mod no debe cambiar
en silencio cómo corren los agentes de otros. Si se pide un modelo explícito al lanzar un
agente, **se respeta** y la tarjeta lo marca como `✎ pedido`.

Prueba real con el motor (`mapa.test.tsx`): al lanzar `Explore` y `Plan` sin modelo,
`general-purpose` pidiendo Haiku y `ecc:code-reviewer` (de un plugin) sin modelo, el motor
recibió `['haiku', 'opus', 'haiku', undefined]`: el último queda en manos de su definición.

Prueba real con un workflow (`claude -p --model haiku`, con `CLAUDE_CODE_WORKFLOWS=1`): un
script con un solo `agent('Responde solo: hola', { subagentType: 'general-purpose' })`,
corrido con y sin el mod. El modelo se lee en `workflow_progress[].model` del
`--output-format stream-json`:

| Corrida | Modelo del agente de workflow |
|---|---|
| Sin el mod (control) | `claude-haiku-5-5`: hereda el del orquestador |
| Con el mod | `claude-sonnet-5-5`: la regla de `general-purpose` |

Prueba real con un teammate (2.1.345, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`). Solo existen
en sesiones interactivas, así que no se pueden probar con `claude -p`. El líder corría en
Haiku y lanzó un `general-purpose` sin indicar modelo; el modelo es el que respondió, según
la transcripción del teammate:

| Corrida | Modelo del teammate |
|---|---|
| Sin el mod (control) | `claude-haiku-5-5`: hereda el del líder |
| Con el mod | `claude-sonnet-5-5`: la regla de `general-purpose` |

### Por qué un hook, y no una regla `deny` ni `CLAUDE_CODE_SUBAGENT_MODEL`

Hay otras dos formas de controlar el modelo de los subagentes. Las comparé leyendo cómo
resuelve el modelo el binario de Claude Code (2.1.330), a partir de un comentario que
recibí al publicar el mod. El motor sigue este orden:

| Prioridad | Fuente | Ejemplo |
|---|---|---|
| 1 | el modelo de la llamada | `Agent(..., model: "haiku")`; aquí escribe el hook del mod |
| 2 | el `model:` del frontmatter del agente | `model: opus` en `~/.claude/agents/reviewer.md` |
| 3 | `CLAUDE_CODE_SUBAGENT_MODEL` | `haiku` |
| 4 | el modelo de la sesión | se hereda |

Con `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` el motor descarta las fuentes 1 y 2 y gana la
variable de entorno; si la variable no está definida, todos heredan el modelo de la
sesión. Solo sobrevive un `inherit` pedido en la llamada. La activa la persona, o el
propio motor al usar una mezcla de modelos (un modelo que dirige y otro para los
subagentes).

| Opción | Qué logra | Límite |
|---|---|---|
| Regla `deny Agent(model:opus)` | bloquea la llamada que pide Opus | solo ve el parámetro de la llamada: un agente con `model: opus` en su definición corre en Opus igual (lo probó quien comentó; cuadra con el orden de arriba) |
| `CLAUDE_CODE_SUBAGENT_MODEL` + `_FORCE=1` | fija un único modelo para todos los subagentes | un solo modelo, sin reparto por tipo; los forks siguen en el modelo de la sesión |
| Hook `agent.spawn` (este mod) | una familia por tipo de agente, visible en el panel | lo anula `_FORCE=1` |

El mod escribe en la fuente 1, así que gana al frontmatter. Por eso tiene que respetar
de forma explícita a los agentes de plugins de terceros: si no, les cambiaría el modelo
que eligió su autor.

Si sale otra familia que la pedida, la tarjeta no se lo atribuye a la regla: la marca
como **⛓ forzado** (en ámbar, no en el rojo de un fallo) y el registro dice qué se pidió
y qué salió (`regla opus · salió Haiku 5.5`). Las causas posibles son `_FORCE`, una
lista `availableModels`, `CLAUDE_CODE_WORKFLOW_SUBAGENT_MODEL` o el hook de otro plugin
que cambie el modelo después del mod; por eso el registro dice "salió" y no culpa al
motor. El mod solo lo detecta y no intenta imponerse: fijar un modelo es una decisión
de la persona o del motor. Una prueba simula un motor que siempre da Haiku.

La comparación es por familia, con dos límites conocidos: si lo forzado es de la misma
familia con otra versión (`claude-opus-4-1` cuando la regla pide `opus`), la tarjeta dice
✓ regla; y si un alias se reasigna (`ANTHROPIC_DEFAULT_OPUS_MODEL`) a un id cuyo nombre
contiene otra familia, puede marcar forzado sin serlo.

### Las reglas se ajustan desde `/config`, sin editar patrones

El manifiesto declara cuatro campos de `userConfig`, que aparecen en el menú `/config` y
llegan al mod como `register(on, options)`; cambiar uno recarga el mod con los valores
nuevos. Tres son de las reglas; el cuarto, `idioma`, está en
[Cómo correrlo](#cómo-correrlo).

| Campo | Por defecto | Para qué |
|---|---|---|
| `reglas_activas` | sí | apagarlo deja al mod solo como observador: no cambia ningún modelo |
| `asignaciones` | vacía | `tipo=familia` separadas por comas (p. ej. `implementer=haiku, reviewer=opus`), con prioridad sobre los patrones; es texto porque `/config` no dibuja campos de lista |
| `familia_por_defecto` | sonnet | la familia de los tipos que no coinciden con nada |

Orden al lanzar un subagente: un modelo pedido se respeta; luego una asignación (también
para agentes de plugins, porque es una decisión explícita del usuario); luego los
patrones (solo agentes integrados y propios); luego la familia por defecto. Las tarjetas
marcan con **⚙ ajuste** lo que decidió una asignación.

Los patrones no se editan desde `/config`: una expresión regular escrita a mano puede ser
inválida o catastróficamente lenta (ReDoS), y una asignación cubre cualquier caso. Una
asignación mal escrita (`explorer=gpt`) no rompe la carga: se ignora y el panel lo avisa
en el encabezado del registro, calculado de las opciones y no escrito en el estado desde
el dibujo, lo que en las pruebas resultó poco fiable.

### SVG en escritorio, texto en la terminal

Cada superficie de Claude Code dibuja elementos distintos: la app de escritorio admite
`Svg` (con animación SMIL, también cuando lo dibuja como imagen), la terminal no. El
panel pregunta a la tabla de elementos de la superficie y elige: en escritorio, el mapa
con conexiones animadas y el cangrejo con tres poses (parpadea en espera, mueve patas y
pinzas al trabajar, salta al entregar); en la terminal, las mismas secciones en texto.
El mapa usa `<symbol>` para no repetir el pixel art. Medido en una sesión real (64 tipos
de agente listados, 6 herramientas, sin tarjetas), pesó 19 517 bytes; crece con cada
tarjeta, invocación o tipo mostrado, pero queda muy por debajo del límite de 131 072
caracteres del elemento, y una prueba lo comprueba.

### El mapa se dibuja como imagen y con alto fijo

El panel hacía un parpadeo negro con cada actualización. Con `isInteractive`, la app pone
el SVG en un marco aislado que se recarga cada vez que cambia el SVG; como imagen, cambia
sin quedar en blanco. El mapa no usa hover ni `<title>`, así que no pierde nada, y la
animación SMIL sigue corriendo. Se aisló cambiando una sola variable a la vez, con las
mismas llamadas a herramientas y un subagente de solo lectura:

| Modo | Alto | Herramientas | Subagente |
|---|---|---|---|
| marco (`isInteractive`) | variable | parpadea | parpadea |
| marco (`isInteractive`) | fijo | parpadea | parpadea |
| imagen | fijo | sin parpadeo | sin parpadeo |

Además, las secciones reservan sus filas (6 herramientas, 2 filas de tarjetas, 8 líneas de
registro; los tipos disponibles crecen de 4 en 4) para que el panel no salte de tamaño
durante la sesión: antes pasaba de 680 a 1042 px. Una prueba exige que el alto no cambie
con herramientas, agentes ni registro nuevos.

### El tiempo avanza con un reloj, y las animaciones retoman su fase

Las tarjetas de los agentes en ejecución muestran su tiempo (`Haiku 5.5 · 42s`). Un
`$.clock.every(1000, …)` vuelve a dibujar el panel cada segundo, solo si hay agentes en
ejecución. El reloj arranca en el primer dibujo y no en `session.start`: una recarga en
caliente detiene los `every` pero no repite `session.start`, así que el tiempo se
congelaría tras guardar un cambio.

Cada redibujo es una imagen nueva y el SVG reinicia sus animaciones desde 0: con un
redibujo por segundo, la barra de 1.6 s nunca completaría su recorrido y el parpadeo del
cangrejo (al 92 % de 3.2 s) nunca se vería. Cada animación lleva un `begin` negativo
calculado con la hora, de modo que continúa en el punto en que iba:

```ts
const fase = (ahora: number, dur: number) => ` begin="-${((ahora / 1000) % dur).toFixed(2)}s"`
```

El mod lee la hora con `$.clock.now()` en lugar de `Date.now()`, para que las pruebas la
controlen: con `mock.clock`, una prueba avanza 42 s y luego 33 s y la tarjeta muestra
`42s` y `1m 15s` sin ningún otro evento; con el reloj desactivado, la prueba falla.

### El historial guarda ejecuciones y agrega al leer

El panel muestra los totales del proyecto entre sesiones (sesiones, llamadas del
orquestador, subagentes más usados). Se guardan en `$.store`, un archivo JSON local del
plugin con un tope de 4 MiB, con estas decisiones:

| Decisión | Por qué |
|---|---|
| Grano: una **ejecución** del proceso (`sessionId:inicio`), no una sesión | `claude --resume` repite el `sessionId` con los contadores en cero: con la sesión como clave, la reanudación sobrescribiría lo anterior con números menores |
| **Una clave por ejecución:** `ejec:<proyecto>\|<sessionId>:<inicio>` | cada proceso escribe solo la suya, así que dos ventanas no se pisan |
| El proyecto es el **repositorio**, no la carpeta (`git rev-parse --git-common-dir`) | abrir una subcarpeta o un worktree suma al mismo historial; fuera de git, es la carpeta |
| Guardado idempotente al terminar cada turno, al entregar un agente y al cerrar | si el proceso muere se pierde a lo sumo el turno en curso; guardar dos veces no duplica |
| Guardados en fila dentro del proceso | un turno que termina y un agente que entrega podrían escribir a la vez, y el último llevar datos viejos |
| Se guarda el detalle y se agrega al leer | otra métrica sale de los mismos datos, sin migrar nada |
| Versión del esquema (`v: 2`) y validación por clave | un valor mal formado se ignora solo, sin bloquear el historial |
| Retención: 50 ejecuciones por proyecto y 30 proyectos | unos 1.5 MB en el peor caso, lejos del tope. La clave lleva el proyecto y la hora de inicio, así que se decide sin leer los valores ni mantener un índice |
| Solo conteos | ni prompts, ni descripciones, ni resultados en un archivo que no se borra |

**Por qué una clave por ejecución.** La primera versión guardaba todo el proyecto bajo una
clave: leer, agregar y escribir. Entre la lectura y la escritura, otra ventana puede guardar
lo suyo y se pierde (*lost update*). Lo medí con tres procesos reales de Claude Code que
escribieron 25 registros cada uno al mismo tiempo, una carga mucho mayor que la normal:

| Diseño | Registros escritos | Conservados |
|---|---|---|
| clave compartida, con lectura y escritura | 75 | 27 |
| clave propia | 75 | 75 |

Leer las 50 claves de un proyecto tomó entre 21 y 58 ms en esa prueba. La API tiene además
escrituras condicionales (`ifVersion`), que permitirían conservar la clave compartida, pero
no están en la 2.1.332 y obligarían a subir la versión mínima.

**Migración.** Al abrir una sesión, lo guardado por la v1 pasa a las claves nuevas: escribe
antes de borrar, conserva lo más reciente y se puede repetir, por si otra ventana sigue con
la versión anterior.

**Qué sesiones se guardan.** Las corridas con `claude -p` no. El primer filtro usaba
`isInteractive` de `session.start`, que también es falso en la app de escritorio porque usa
el SDK: ninguna de sus sesiones se guardaba. Ahora se pregunta si la sesión se dibuja en
alguna superficie (`$.session.surfaces()`), que con `-p` está vacío.

`/clear` y una reanudación dentro del proceso cambian el `sessionId` sin `session.start`:
el hook de `session.end` guarda, cierra la ejecución y pone los contadores en cero.

### El advisor se cuenta por respuestas, no por llamadas

El advisor es una herramienta que corre en la API: no pasa por `tool.call`, y el mod solo la
ve en `serverToolUses`, al terminar cada petición. Al probarlo en una sesión real (Sonnet
con Opus de advisor) aparecieron dos errores:

| Lo que pasó | Lo que decía el mapa | Corrección |
|---|---|---|
| Un subagente llamó al advisor, la petición terminó sin el resultado y lo llamó de nuevo | 3 consultas; hubo 2 | solo cuentan las llamadas con `endedAt` |
| La consulta terminó y el orquestador ya esperaba a un subagente | "consulta al advisor…" | el estado del orquestador no cambia; la sección dice "consultado en este turno" |

La consulta no se muestra en vivo: los trozos de la respuesta que la contienen llegan a los
mods sin identificar, así que el panel solo afirma lo que ya ocurrió.

### Un observador nunca debe romper la sesión

Los hooks de `tool.call`, `agent.spawn` y `agent.report` pueden bloquear lo que observan
si fallan. Toda la contabilidad pasa por `seguro()`, que atrapa cualquier error (y la
apertura del panel lleva su propio `.catch`): en el peor caso el panel queda
desactualizado, pero la herramienta o el subagente siguen su curso. El único cambio que
hace el mod es el modelo en `agent.spawn`.

Atrapar no es callar. Al principio `seguro()` descartaba el error, y el historial pasó dos
versiones sin guardar las sesiones de escritorio sin dar ninguna señal. Ahora hay dos:

| Señal | Qué detecta |
|---|---|
| El registro muestra en rojo `error · <qué> · <motivo>`, una vez por fallo | una excepción en cualquier hook |
| El historial dice `guardado 20:29:43`, `✗ no se guardó` o `sesión sin guardar aún` | también lo que **no** da error, como un filtro que descarta la sesión: pasa a ámbar si ya terminó un turno sin guardar |

### Un teammate entrega en cada turno

Un subagente termina y el motor lanza `agent.report`. Un teammate no: sigue vivo entre turnos,
esperando mensajes, y para él ese evento no existe. La prueba real lo destapó: su tarjeta se
habría quedado "en ejecución" toda la sesión. Por eso su tarjeta sigue a sus turnos
(`turn.start` y `turn.complete` con su `agentId`). En una sesión real con dos mensajes:

| Momento | Tarjeta |
|---|---|
| Responde al primer mensaje | `✓ entregó 5s` |
| Recibe el segundo, 4 s después | vuelve a "en ejecución", con el tiempo desde cero |
| Responde | `✓ entregó 3s` |

### El estado se versiona con `shape`

Una recarga en caliente conserva `$.state`, pero el código nuevo puede esperar otra forma
de datos. Cada átomo lleva una etiqueta (`agentes-2`, `adv-2`, …): al cambiar la forma se
sube la etiqueta y el valor viejo se descarta en lugar de romper el dibujo.

### El estado guarda qué pasó; los textos viven aparte

Hasta la 0.2 el estado guardaba frases ya escritas: el orquestador estaba `'en espera'` y
cada línea del registro llevaba su texto (`quien`, `que`, `detalle`). Traducir el panel así
habría obligado a traducir también lo guardado, y cambiar de idioma a mitad de sesión
dejaría el registro mezclado. En la 0.3.0 el estado guarda **códigos** y `textos.ts`
decide **cómo se dice** al dibujar:

| Dato | 0.2 | 0.3 |
|---|---|---|
| Estado del orquestador | `'en espera'` | `'espera'` |
| Estado de un agente | `'en ejecución'` | `'ejecutando'` |
| Línea del registro | `{ quien, que, detalle, tono }`, ya en español | `{ evento: 'lanzado', agente, modelo, … }`, dicha por `lineaRegistro(entrada, T)` |

Cada idioma es un objeto con la forma del español (`en: Textos`, con
`type Textos = typeof es`). Que falte una traducción no pasa en silencio: lo comprobé
quitando una sola clave del inglés en una copia del repo.

| Prueba | Resultado |
|---|---|
| `claude plugin validate --strict mapa-agentes` sin `comando.abierto` en `en` | `error TS2741: Property 'abierto' is missing…`, código de salida 1: el CI fallaría |
| Mapa en español de la 0.3.0 contra el de la 0.2.4 (SVG, texto alternativo y versión de terminal, en cinco momentos de una sesión) | idéntico byte a byte |

La segunda comparación se hizo con una prueba temporal, fuera del repo, que imprimía el
mapa con cada versión. Dentro del repo, una prueba dibuja la sesión en inglés y exige que
no quede ninguna palabra que solo exista en los textos en español. Como cambió la forma de
tres átomos, sus etiquetas `shape` subieron (`orq-3`, `agentes-3`, `reg-3`); el historial
en `$.store` solo guarda conteos y no cambió.

**Una trampa del CI.** Con `auto`, el idioma depende del locale de la máquina: aquí es
`es-MX`, pero en el runner de Ubuntu sería inglés y las pruebas viejas, escritas contra
textos en español, fallarían solo allí. Por eso esas pruebas fijan `idioma: 'es'` y las de
`auto` simulan el ajuste `language`.

### Requiere Claude Code 2.1.330 o posterior

`agent.report`, el evento con el que se sabe que un subagente entregó, no existe en
versiones anteriores: el validador de la 2.1.325 rechaza el módulo con `"agent.report"
is not an event`. Por eso el manifiesto la declara como mínima (`engines`) y
el CI la prueba además de la más reciente.

### El contexto se lee de dos fuentes

`session.measure` solo llega cuando una cifra cambia y, en las pruebas iniciales, el
porcentaje quedaba vacío. El mod también lo lee con `$.session.usage()` al iniciar y al
terminar cada turno, las mismas cifras de la línea de estado.

## Cómo correrlo

**Requisitos:** Claude Code 2.1.330 o posterior. El mapa SVG se ve en la app de
escritorio; en la terminal se ve la versión de texto.

**Instalarlo** desde una sesión de Claude Code en una terminal:

```
/plugin install mapa-agentes --marketplace charlyrmz/agent-map-claude
```

Responde `y` para agregar el marketplace y elige el alcance de usuario. Desde una shell:

```
claude plugin install mapa-agentes --marketplace charlyrmz/agent-map-claude
```

En la app de escritorio: **+** junto al cuadro del prompt → **Plugins** → **Add
marketplace** con `charlyrmz/agent-map-claude` → **Add plugin**.

El panel se abre solo al iniciar la sesión; `/mapa-agentes` lo vuelve a abrir.

**Elegir el idioma.** La opción `idioma` de `/config` admite `auto` (por defecto), `es` y
`en`. También se cambia con el comando, que la guarda en `/config` como si se eligiera allí
(el mod se recarga con el idioma nuevo):

```
/mapa-agentes es      # español
/mapa-agentes en      # inglés
/mapa-agentes auto    # automático
```

Con `auto`, el mod decide en este orden:

| Paso | Fuente | Ejemplo |
|---|---|---|
| 1 | el ajuste `language` de Claude Code, que es texto libre | `"Mexican Spanish"` o `"responde en español"` → español; `"english"` → inglés |
| 2 | si no está definido, el locale del sistema (`Intl`) | `es-MX` → español |
| 3 | si ninguno es español | inglés |

Cualquier idioma que no sea español cae en inglés, porque es el otro que hay (`estonian`,
aunque empiece con "es", también). Si `/config` no se puede escribir (con `claude -p` no
tiene filas de plugins, o una política lo bloquea), el comando cambia el idioma solo hasta
que el mod se recargue y dice por qué. Las filas del mod en `/config` también se muestran
en el idioma activo.

**Actualizarlo** desde una shell; los cambios de cada versión están en
[CHANGELOG.md](CHANGELOG.md):

```
claude plugin marketplace update agent-map-claude
claude plugin update mapa-agentes@agent-map-claude
```

Claude Code solo reemplaza la copia instalada si cambia el campo `version` del manifiesto:
un commit que no lo sube no llega a quien ya lo instaló.

**Desarrollarlo** cargando el mod directo desde tu copia del repo: agrega al bloque `env`
de `~/.claude/settings.json`

```json
"CLAUDE_CODE_PLUGIN_DIRS": "C:\\ruta\\al\\repo\\mapa-agentes",
"CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"
```

Cada archivo que guardes se recarga solo en las sesiones abiertas. Si hay un turno en curso,
la recarga espera a que termine: un cambio en `turn.complete` se nota hasta el turno siguiente.

**Pruebas:**

```
claude plugin validate .
claude plugin test mapa-agentes
```

## Integración continua

`.github/workflows/ci.yml` corre en cada push a `main`, en cada pull request y cada lunes,
con dos versiones de Claude Code en paralelo: la 2.1.330, la mínima que admite el mod, y la
más reciente (`latest`). La corrida semanal existe porque la API de mods cambia entre
versiones: una actualización puede romper el mod sin que haya un commit. En un runner de
Ubuntu, cada una valida el marketplace, el manifiesto y el
módulo (`claude plugin validate --strict .`), revisa los tipos del módulo (`claude plugin
validate --strict mapa-agentes`) y corre las pruebas con el motor real (`claude plugin
test mapa-agentes`). No usa secretos, y `actions/checkout` está fijada por SHA, porque un
tag se puede mover a otro código.

Dos trampas que encontré al agregar la revisión de tipos, comprobadas con un error de
tipos puesto a propósito en una copia del repo:

| Comando | ¿Ve el error de tipos? | Código de salida |
|---|---|---|
| `claude plugin validate .` | no | 0 |
| `claude plugin validate mapa-agentes` | sí, como aviso | 0: el CI no fallaría |
| `claude plugin validate --strict mapa-agentes` | sí | 1 |

## Próximos pasos

- Probar Opus con Fable como advisor y medir cuánto cuesta cada consulta.
- Distinguir las consultas al advisor que fallaron: hoy el motor no le pasa el resultado al
  hook (`serverToolUses` trae nombre, entrada y horas), así que una con error también cuenta.
- Concordar los plurales del español (hoy se lee "1 SUBAGENTES"); en la 0.3.0 no se tocaron
  para que el mapa en español quedara idéntico al de la 0.2.4.

## Cómo se construyó

El mod se construyó en una sesión con Claude Code (Opus 5.5) a partir de un video de
referencia de un panel parecido. Mi rol: definir qué debía mostrar, decidir las reglas
de reparto de modelos (Opus planifica, Sonnet programa, Haiku explora), elegir el nivel
de animación y validar cada versión en mi panel con subagentes reales. Claude leyó la
API de mods, escribió el código y las pruebas, y revisó el mapa dibujado en un navegador.

Hallazgos principales:

- El validador de la terminal (2.1.325) y la app (2.1.330) eran versiones distintas: la
  vieja no conocía `agent.report`. Validar con el binario de la app resolvió el falso error.
- Una variable llamada `h` tapaba la función global con la que se compila JSX y rompía el
  dibujo; la prueba con el motor real lo detectó antes de verlo en la app.
- Los nombres de herramientas MCP (`mcp__servidor__herramienta`) desbordaban las barras;
  ahora se muestra solo la herramienta.
