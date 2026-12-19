// Todos los textos que el mod muestra. El estado guarda códigos (qué pasó) y aquí se
// decide cómo se dice. Cada idioma es un objeto con la forma de `es`: si a otro le falta
// una clave o una función cambia de firma, TypeScript no compila.
import type { Agente, Donde, OrigenModelo, Orquestador } from '../types'

const dos = (n: number) => String(n).padStart(2, '0')
/** "n palabra" concordada: singular solo con 1; con 0 o más de 1, plural. */
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export const es = {
  titulo: 'Mapa de agentes',
  comando: {
    descripcion: 'Abre el panel del mapa de agentes; con es, en o auto cambia su idioma',
    argumento: '[es|en|auto]',
    abierto: 'Mapa de agentes abierto.',
    uso: 'Uso: /mapa-agentes para abrir el panel, o /mapa-agentes es|en|auto para cambiar su idioma.',
    cambiado: (idioma: string) => `Idioma del mapa: ${idioma}.`,
    /** no se pudo guardar en /config: el cambio dura hasta que el mod se recargue */
    sinGuardar: (idioma: string, motivo: string) => `Idioma del mapa: ${idioma}, sin guardar: vuelve al de /config cuando el mod se recargue (${motivo}).`,
  },
  nombreIdioma: { auto: 'automático', es: 'español', en: 'inglés' },
  /** las filas del mod en /config (en plugin.json quedan en español) */
  config: {
    idioma: { label: 'Idioma', description: 'Idioma del panel: auto (según el ajuste language de Claude Code o el del sistema), es o en.' },
    reglas_activas: { label: 'Reglas de modelo activas', description: 'Si está apagado, el mod solo observa: no cambia el modelo de ningún subagente.' },
    asignaciones: {
      label: 'Asignaciones tipo=familia',
      description: 'Modelo fijo por tipo de agente, separado por comas, con prioridad sobre los patrones. Ej.: implementer=haiku, ecc:code-reviewer=sonnet. Familias: fable, opus, sonnet, haiku.',
    },
    familia_por_defecto: { label: 'Familia por defecto', description: 'Familia para los tipos que no coinciden con ningún patrón ni asignación.' },
  },
  boton: {
    verGenericos: 'ver solo genéricos e invocados',
    verTodos: (n: number) => (n === 1 ? 'ver el único tipo de agente' : `ver los ${n} tipos de agente`),
  },
  /** el estado del orquestador tal como lo dice la versión de terminal */
  orqEstado: { espera: 'en espera', pensando: 'pensando', herramienta: 'herramienta' } satisfies Record<Orquestador['estado'], string>,
  origen: {
    regla: 'regla',
    ajuste: 'ajuste',
    pedido: 'pedido',
    definido: 'definido',
    heredado: 'heredado',
    forzado: 'forzado',
  } satisfies Record<OrigenModelo, string>,
  /** la insignia de origen en la esquina de cada tarjeta del mapa */
  insignia: {
    regla: '✓ regla',
    ajuste: '⚙ ajuste',
    pedido: '✎ pedido',
    definido: '◆ definido',
    heredado: 'heredado',
    forzado: '⛓ forzado',
  } satisfies Record<OrigenModelo, string>,
  /** cómo terminó un agente, en su tarjeta */
  fin: { completed: '✓ entregó', failed: '✗ falló', stopped: '■ detenido' } satisfies Record<Exclude<Agente['estado'], 'ejecutando'>, string>,
  pedidaPor: { principal: 'principal', subagente: 'subagente' },
  /** dónde falló la contabilidad interna; aparece en el registro como "error · …" */
  donde: {
    abrirSesion: 'abrir sesión',
    medirContexto: 'medir contexto',
    cargarHistorial: 'cargar historial',
    migrarHistorial: 'migrar historial',
    guardarHistorial: 'guardar historial',
    agenteDisponible: 'agente disponible',
    inicioTurno: 'inicio de turno',
    finTurno: 'fin de turno',
    turnoTeammate: 'turno de teammate',
    pasoModelo: 'paso del modelo',
    contarAdvisor: 'contar advisor',
    contarHerramienta: 'contar herramienta',
    finHerramienta: 'fin de herramienta',
    tipoAgente: 'tipo de agente',
    reanudarAgente: 'reanudar agente',
    anotarAgente: 'anotar agente',
    anotarEntrega: 'anotar entrega',
    contarFallo: 'contar fallo',
    cerrarSesion: 'cerrar sesión',
    reloj: 'reloj',
  } satisfies Record<Donde, string>,
  registro: {
    titulo: 'registro de sesión',
    tituloTerminal: 'REGISTRO DE SESIÓN',
    vacio: 'vacío',
    error: (donde: string) => `error · ${donde}`,
    lanzado: (descripcion: string) => `lanzado · ${descripcion}`,
    /** se pidió una familia y el motor dio otra */
    forzado: (origen: string, familia: string, modelo: string) => `${origen} ${familia} · salió ${modelo}`,
    conOrigen: (origen: string, modelo: string) => `${origen} → ${modelo}`,
    reanudado: 'reanudado',
    /** `handback`: un subagente entregó; `turno`: un teammate terminó su turno */
    entregaVia: { handback: 'SubagentHandback', turno: 'turno terminado' },
    fallo: 'falló',
    detenido: 'detenido',
    entrega: (s: number) => `entrega · ${s}s`,
    consultado: 'consultado',
    porOrquestador: 'pedido por el orquestador',
    porSubagente: 'pedido por un subagente',
  },
  ajustes: {
    /** asignaciones de /config mal escritas */
    ignoradas: (lista: readonly string[]) =>
      `⚙ ${lista.length === 1 ? 'asignación ignorada' : `${lista.length} asignaciones ignoradas`}: ${lista.join(', ')}`,
  },
  contexto: (pct: number, ventana: string) => `${pct}% de ${ventana}`,
  /** 1764300000000 → "28/11/2025" */
  fecha: (t: number) => {
    const d = new Date(t)
    return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`
  },
  guardado: {
    error: '✗ no se guardó',
    ok: (hora: string) => `guardado ${hora}`,
    pendiente: 'sesión sin guardar aún',
  },
  grupos: { genericos: 'genéricos', propios: 'tus agentes' },

  // ---------------------------------------------------------------- mapa (SVG)
  mapa: {
    encabezado: 'CLAUDE CODE · MAPA DE AGENTES · ',
    orquesta: (modelo: string) => `${modelo} ORQUESTA`,
    subagentes: (n: number) => cuenta(n, 'SUBAGENTE', 'SUBAGENTES'),
    leyenda: {
      fable: 'fable · a pedido',
      opus: 'opus · planifica',
      sonnet: 'sonnet · programa',
      haiku: 'haiku · explora',
      herramientas: 'herramientas',
      advisor: 'advisor',
    },
    orq: {
      titulo: (modelo: string) => `${modelo} · ORQUESTADOR`,
      lema: '★ dirige · reparte · revisa',
      lemaSinReglas: '★ dirige · reglas apagadas',
      espera: 'en espera',
      pensando: 'pensando…',
      usando: (h: string) => `usando ${h}…`,
      ahora: (s: string) => `ahora: ${s}`,
      esfuerzo: 'esfuerzo',
      contexto: (s: string) => `contexto ${s}`,
    },
    advisor: {
      titulo: 'ADVISOR',
      deGuardia: 'de guardia',
      sinConsultas: 'sin consultas aún',
      antesDePlan: '◆ antes de un plan',
      revisa: ['revisa la sesión completa:', 'cada herramienta y', 'cada resultado'],
      consultas: (n: number) => `consultas ${n}`,
      ultima: (h: string) => `última ${h}`,
      pedidaPor: (p: string) => `pedida por ${p}`,
      callado: ['callado en los turnos', 'de rutina'],
      esteTurno: '◆ consultado en este turno',
      nuncaEscribe: ['nunca escribe código:', 'el orquestador aplica', 'el consejo'],
      antesDeTerminar: '◆ antes de terminar',
    },
    herramientas: {
      titulo: 'HERRAMIENTAS · orquestador',
      llamadas: (n: number) => `llamadas ${n}`,
      sinLlamadas: 'aún sin llamadas',
      enCurso: (h: string) => `en curso · ${h}`,
    },
    disponibles: {
      titulo: (n: number) => `AGENTES DISPONIBLES · ${n}`,
      invocaciones: (n: number) => `${cuenta(n, 'invocación', 'invocaciones')} en la sesión`,
      ninguna: 'ninguna todavía',
      todos: '▲ mostrando todos los tipos',
      algunos: (n: number) => `▼ genéricos e invocados · ${cuenta(n, 'tipo', 'tipos')} en total`,
    },
    ejecucion: {
      titulo: (n: number) => `AGENTES EN EJECUCIÓN · ${n}`,
      trabajando: 'trabajando',
      espera: 'en espera',
      ninguno: 'ningún subagente trabajando ahora',
      segundoPlano: ' · bg',
      usando: (h: string) => `usando ${h}`,
      herramientas: (n: number) => `${n} herr.`,
    },
    vuelta: {
      titulo: 'de vuelta al orquestador',
      sinEntrega: (modelo: string) => `${modelo} recibe · revisa`,
      entrego: 'entregó',
      fallo: 'falló',
      detuvo: 'se detuvo',
      /** sin "→ modelo revisa": no cabía, y el título y la caja del orquestador ya lo dicen */
      entrega: (tipo: string, como: string, s: number) => `${tipo} ${como} · ${s}s`,
    },
    historial: {
      titulo: 'HISTORIAL · proyecto',
      vacio: ['sin historial aún', 'se guarda al terminar', 'cada turno'],
      sesiones: (n: number) => `sesiones ${n}`,
      llamadas: (n: number) => `llamadas (orq.) ${n}`,
      porSesion: (n: number) => `${n} por sesión`,
      subagentes: (n: number, fallidos: number) => `subagentes ${n}${fallidos > 0 ? ` · ${cuenta(fallidos, 'falló', 'fallaron')}` : ''}`,
      masUsados: 'más usados',
      sinSubagentes: 'sin subagentes aún',
      desde: (f: string) => `desde ${f}`,
    },
    estado: {
      trabajando: 'trabajando',
      quietos: 'quietos',
      subagentes: 'subagentes',
      advisor: 'advisor',
      consultado: 'consultado',
      esperando: 'esperando',
      sinUso: 'sin uso',
      contexto: 'contexto',
    },
    alt: (modelo: string, ahora: string, corriendo: number, invocados: number, llamadas: number, consultas: number) =>
      `Mapa de agentes: ${modelo} orquesta, ${ahora}; ${cuenta(corriendo, 'subagente', 'subagentes')} en ejecución de ${cuenta(invocados, 'invocado', 'invocados')}; ${cuenta(llamadas, 'llamada', 'llamadas')} a herramientas; advisor con ${cuenta(consultas, 'consulta', 'consultas')}.`,
  },

  // ---------------------------------------------------------------- terminal
  terminal: {
    encabezado: (modelo: string, n: number) => `MAPA DE AGENTES · ${modelo} orquesta · ${cuenta(n, 'subagente', 'subagentes')}`,
    leyenda: { fable: '■ fable a pedido  ', opus: '■ opus planifica  ', sonnet: '■ sonnet programa  ', haiku: '■ haiku explora' },
    advisor: 'ADVISOR',
    consultas: (n: number) => `consultas ${n}`,
    ultimaConsulta: (h: string, p: string) => `última ${h} · pedida por ${p}`,
    sinConsultas: 'sin consultas en esta sesión',
    orquestador: 'ORQUESTADOR',
    esfuerzo: (e: string) => `esfuerzo ${e}`,
    ahora: (modelo: string, estado: string, h: string) => `${modelo} · ahora: ${estado}${h ? ` · ${h}` : ''}`,
    herramientas: 'HERRAMIENTAS',
    llamadas: (n: number) => `llamadas ${n}`,
    disponibles: (n: number) => `DISPONIBLES · ${n}`,
    invocaciones: (n: number) => cuenta(n, 'invocación', 'invocaciones'),
    enEjecucion: (n: number) => `EN EJECUCIÓN · ${n}`,
    trabajando: 'trabajando',
    espera: 'en espera',
    tarjetaViva: (t: string, h: string, n: number) => ` · ${t} · ${h || 'trabajando'} · ${n} herr.`,
    vuelta: 'DE VUELTA AL ORQUESTADOR',
    sinEntregas: 'sin entregas aún',
    entrega: (hora: string, tipo: string, estado: string, s: number) =>
      `${hora} · ${tipo} ${estado === 'completed' ? 'entregó' : estado === 'failed' ? 'falló' : 'se detuvo'} · ${s}s`,
    historial: 'HISTORIAL DEL PROYECTO',
    sesiones: (n: number) => cuenta(n, 'sesión', 'sesiones'),
    resumenHistorial: (llamadas: number, porSesion: number, subagentes: number, top: string) =>
      `${cuenta(llamadas, 'llamada', 'llamadas')} del orquestador · ${porSesion}/sesión · ${cuenta(subagentes, 'subagente', 'subagentes')} · más usados: ${top}`,
    sinHistorial: 'sin historial aún: se guarda al terminar cada turno',
    pie: (corriendo: number, total: number, advisor: boolean, contexto: string) =>
      `subagentes [${corriendo}/${total}] · advisor [${advisor ? 'esperando' : 'sin uso'}] · contexto [${contexto}]`,
  },
}

export type Textos = typeof es

export const en: Textos = {
  titulo: 'Agent map',
  comando: {
    descripcion: 'Open the agent map panel, or set its language (es, en, auto)',
    argumento: '[es|en|auto]',
    abierto: 'Agent map opened.',
    uso: 'Usage: /mapa-agentes to open the panel, or /mapa-agentes es|en|auto to change its language.',
    cambiado: (idioma: string) => `Agent map language: ${idioma}.`,
    sinGuardar: (idioma: string, motivo: string) => `Agent map language: ${idioma}, not saved: it goes back to the /config one when the mod reloads (${motivo}).`,
  },
  nombreIdioma: { auto: 'automatic', es: 'Spanish', en: 'English' },
  config: {
    idioma: { label: 'Language', description: "Panel language: auto (from Claude Code's language setting or the system's), es or en." },
    reglas_activas: { label: 'Model rules on', description: 'When off, the mod only watches: it does not change any subagent\'s model.' },
    asignaciones: {
      label: 'Assignments type=family',
      description: 'Fixed model per agent type, comma-separated, taking priority over the patterns. E.g.: implementer=haiku, ecc:code-reviewer=sonnet. Families: fable, opus, sonnet, haiku.',
    },
    familia_por_defecto: { label: 'Default family', description: 'Family for the types that match no pattern or assignment.' },
  },
  boton: {
    verGenericos: 'show only generic and invoked',
    verTodos: (n: number) => (n === 1 ? 'show the only agent type' : `show all ${n} agent types`),
  },
  orqEstado: { espera: 'idle', pensando: 'thinking', herramienta: 'tool' },
  origen: { regla: 'rule', ajuste: 'assigned', pedido: 'requested', definido: 'defined', heredado: 'inherited', forzado: 'forced' },
  insignia: { regla: '✓ rule', ajuste: '⚙ assigned', pedido: '✎ requested', definido: '◆ defined', heredado: 'inherited', forzado: '⛓ forced' },
  fin: { completed: '✓ delivered', failed: '✗ failed', stopped: '■ stopped' },
  pedidaPor: { principal: 'orchestrator', subagente: 'subagent' },
  donde: {
    abrirSesion: 'session start',
    medirContexto: 'measure context',
    cargarHistorial: 'load history',
    migrarHistorial: 'migrate history',
    guardarHistorial: 'save history',
    agenteDisponible: 'agent available',
    inicioTurno: 'turn start',
    finTurno: 'turn end',
    turnoTeammate: 'teammate turn',
    pasoModelo: 'model step',
    contarAdvisor: 'count advisor',
    contarHerramienta: 'count tool',
    finHerramienta: 'tool end',
    tipoAgente: 'agent type',
    reanudarAgente: 'resume agent',
    anotarAgente: 'record agent',
    anotarEntrega: 'record delivery',
    contarFallo: 'count failure',
    cerrarSesion: 'session end',
    reloj: 'clock',
  },
  registro: {
    titulo: 'session log',
    tituloTerminal: 'SESSION LOG',
    vacio: 'empty',
    error: (donde: string) => `error · ${donde}`,
    lanzado: (descripcion: string) => `launched · ${descripcion}`,
    forzado: (origen: string, familia: string, modelo: string) => `${origen} ${familia} · got ${modelo}`,
    conOrigen: (origen: string, modelo: string) => `${origen} → ${modelo}`,
    reanudado: 'resumed',
    entregaVia: { handback: 'SubagentHandback', turno: 'turn finished' },
    fallo: 'failed',
    detenido: 'stopped',
    entrega: (s: number) => `delivery · ${s}s`,
    consultado: 'consulted',
    porOrquestador: 'requested by the orchestrator',
    porSubagente: 'requested by a subagent',
  },
  ajustes: {
    ignoradas: (lista: readonly string[]) =>
      `⚙ ${lista.length === 1 ? 'assignment ignored' : `${lista.length} assignments ignored`}: ${lista.join(', ')}`,
  },
  contexto: (pct: number, ventana: string) => `${pct}% of ${ventana}`,
  /** 1764300000000 → "2025-11-28": sin ambigüedad entre día y mes */
  fecha: (t: number) => {
    const d = new Date(t)
    return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
  },
  guardado: {
    error: '✗ not saved',
    ok: (hora: string) => `saved ${hora}`,
    pendiente: 'session not saved yet',
  },
  grupos: { genericos: 'generic', propios: 'your agents' },

  mapa: {
    encabezado: 'CLAUDE CODE · AGENT MAP · ',
    orquesta: (modelo: string) => `${modelo} ORCHESTRATES`,
    subagentes: (n: number) => cuenta(n, 'SUBAGENT', 'SUBAGENTS'),
    leyenda: {
      fable: 'fable · on request',
      opus: 'opus · plans',
      sonnet: 'sonnet · codes',
      haiku: 'haiku · explores',
      herramientas: 'tools',
      advisor: 'advisor',
    },
    orq: {
      titulo: (modelo: string) => `${modelo} · ORCHESTRATOR`,
      lema: '★ leads · delegates · reviews',
      lemaSinReglas: '★ leads · rules off',
      espera: 'idle',
      pensando: 'thinking…',
      usando: (h: string) => `using ${h}…`,
      ahora: (s: string) => `now: ${s}`,
      esfuerzo: 'effort',
      contexto: (s: string) => `context ${s}`,
    },
    advisor: {
      titulo: 'ADVISOR',
      deGuardia: 'on call',
      sinConsultas: 'no consultations yet',
      antesDePlan: '◆ before a plan',
      revisa: ['reviews the whole session:', 'every tool and', 'every result'],
      consultas: (n: number) => `consultations ${n}`,
      ultima: (h: string) => `last ${h}`,
      pedidaPor: (p: string) => `requested by ${p}`,
      callado: ['silent during', 'routine turns'],
      esteTurno: '◆ consulted this turn',
      nuncaEscribe: ['never writes code:', 'the orchestrator applies', 'the advice'],
      antesDeTerminar: '◆ before finishing',
    },
    herramientas: {
      titulo: 'TOOLS · orchestrator',
      llamadas: (n: number) => `calls ${n}`,
      sinLlamadas: 'no calls yet',
      enCurso: (h: string) => `in progress · ${h}`,
    },
    disponibles: {
      titulo: (n: number) => `AVAILABLE AGENTS · ${n}`,
      invocaciones: (n: number) => `${cuenta(n, 'invocation', 'invocations')} this session`,
      ninguna: 'none yet',
      todos: '▲ showing all types',
      algunos: (n: number) => `▼ generic and invoked · ${cuenta(n, 'type', 'types')} in total`,
    },
    ejecucion: {
      titulo: (n: number) => `AGENTS RUNNING · ${n}`,
      trabajando: 'working',
      espera: 'idle',
      ninguno: 'no subagent working right now',
      segundoPlano: ' · bg',
      usando: (h: string) => `using ${h}`,
      herramientas: (n: number) => cuenta(n, 'tool', 'tools'),
    },
    vuelta: {
      titulo: 'back to the orchestrator',
      sinEntrega: (modelo: string) => `${modelo} receives · reviews`,
      entrego: 'delivered',
      fallo: 'failed',
      detuvo: 'stopped',
      entrega: (tipo: string, como: string, s: number) => `${tipo} ${como} · ${s}s`,
    },
    historial: {
      titulo: 'HISTORY · project',
      vacio: ['no history yet', 'saved at the end of', 'each turn'],
      sesiones: (n: number) => `sessions ${n}`,
      llamadas: (n: number) => `calls (orch.) ${n}`,
      porSesion: (n: number) => `${n} per session`,
      subagentes: (n: number, fallidos: number) => `subagents ${n}${fallidos > 0 ? ` · ${fallidos} failed` : ''}`,
      masUsados: 'most used',
      sinSubagentes: 'no subagents yet',
      desde: (f: string) => `since ${f}`,
    },
    estado: {
      trabajando: 'working',
      quietos: 'idle',
      subagentes: 'subagents',
      advisor: 'advisor',
      consultado: 'consulted',
      esperando: 'waiting',
      sinUso: 'unused',
      contexto: 'context',
    },
    alt: (modelo: string, ahora: string, corriendo: number, invocados: number, llamadas: number, consultas: number) =>
      `Agent map: ${modelo} orchestrates, ${ahora}; ${cuenta(corriendo, 'subagent', 'subagents')} running of ${invocados} invoked; ${cuenta(llamadas, 'tool call', 'tool calls')}; advisor with ${cuenta(consultas, 'consultation', 'consultations')}.`,
  },

  terminal: {
    encabezado: (modelo: string, n: number) => `AGENT MAP · ${modelo} orchestrates · ${cuenta(n, 'subagent', 'subagents')}`,
    leyenda: { fable: '■ fable on request  ', opus: '■ opus plans  ', sonnet: '■ sonnet codes  ', haiku: '■ haiku explores' },
    advisor: 'ADVISOR',
    consultas: (n: number) => `consultations ${n}`,
    ultimaConsulta: (h: string, p: string) => `last ${h} · requested by ${p}`,
    sinConsultas: 'no consultations this session',
    orquestador: 'ORCHESTRATOR',
    esfuerzo: (e: string) => `effort ${e}`,
    ahora: (modelo: string, estado: string, h: string) => `${modelo} · now: ${estado}${h ? ` · ${h}` : ''}`,
    herramientas: 'TOOLS',
    llamadas: (n: number) => `calls ${n}`,
    disponibles: (n: number) => `AVAILABLE · ${n}`,
    invocaciones: (n: number) => cuenta(n, 'invocation', 'invocations'),
    enEjecucion: (n: number) => `RUNNING · ${n}`,
    trabajando: 'working',
    espera: 'idle',
    tarjetaViva: (t: string, h: string, n: number) => ` · ${t} · ${h || 'working'} · ${cuenta(n, 'tool', 'tools')}`,
    vuelta: 'BACK TO THE ORCHESTRATOR',
    sinEntregas: 'no deliveries yet',
    entrega: (hora: string, tipo: string, estado: string, s: number) =>
      `${hora} · ${tipo} ${estado === 'completed' ? 'delivered' : estado === 'failed' ? 'failed' : 'stopped'} · ${s}s`,
    historial: 'PROJECT HISTORY',
    sesiones: (n: number) => cuenta(n, 'session', 'sessions'),
    resumenHistorial: (llamadas: number, porSesion: number, subagentes: number, top: string) =>
      `${cuenta(llamadas, 'orchestrator call', 'orchestrator calls')} · ${porSesion}/session · ${cuenta(subagentes, 'subagent', 'subagents')} · most used: ${top}`,
    sinHistorial: 'no history yet: saved at the end of each turn',
    pie: (corriendo: number, total: number, advisor: boolean, contexto: string) =>
      `subagents [${corriendo}/${total}] · advisor [${advisor ? 'waiting' : 'unused'}] · context [${contexto}]`,
  },
}

export type Idioma = 'es' | 'en'
export const TEXTOS: Record<Idioma, Textos> = { es, en }

/**
 * El idioma de un texto libre: el ajuste `language` de Claude Code ("spanish", "Mexican
 * Spanish", "responde en español") o un locale ("es-MX", "en-US"). Cualquier otro idioma
 * cae en inglés, el único otro que tenemos; vacío o ausente, null.
 */
export const idiomaDeTexto = (s: unknown): Idioma | null => {
  if (typeof s !== 'string') return null
  const t = s.trim().toLowerCase()
  if (t === '') return null
  return /^es([-_]|$)/.test(t) || /(^|[^a-zñ])(spanish|espa[nñ]ol|castellano)($|[^a-zñ])/.test(t) ? 'es' : 'en'
}

/**
 * La opción de /config manda; con `auto` (o un valor desconocido), el ajuste `language`
 * de Claude Code y luego el locale del sistema; sin ninguna pista, inglés.
 */
export const resolverIdioma = (opcion: unknown, ajuste: unknown, sistema: unknown): Idioma =>
  opcion === 'es' || opcion === 'en' ? opcion : (idiomaDeTexto(ajuste) ?? idiomaDeTexto(sistema) ?? 'en')

/** El locale del proceso ("es-MX"); undefined si el entorno no lo da. */
export const localeSistema = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return undefined
  }
}
