// Todos los textos que el mod muestra. El estado guarda códigos (qué pasó) y aquí se
// decide cómo se dice. Cada idioma es un objeto con la forma de `es`: si a otro le falta
// una clave o una función cambia de firma, TypeScript no compila.
import type { Agente, Donde, OrigenModelo, Orquestador } from '../types'

const dos = (n: number) => String(n).padStart(2, '0')

export const es = {
  titulo: 'Mapa de agentes',
  comando: {
    descripcion: 'Abre el panel del mapa de agentes',
    abierto: 'Mapa de agentes abierto.',
  },
  boton: {
    verGenericos: 'ver solo genéricos e invocados',
    verTodos: (n: number) => `ver los ${n} tipos de agente`,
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
    subagentes: (n: number) => `${n} SUBAGENTES`,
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
      invocaciones: (n: number) => `${n} invocaciones en la sesión`,
      ninguna: 'ninguna todavía',
      todos: '▲ mostrando todos los tipos',
      algunos: (n: number) => `▼ genéricos e invocados · ${n} tipos en total`,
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
      entrega: (tipo: string, como: string, s: number, modelo: string) => `${tipo} ${como} · ${s}s → ${modelo} revisa`,
    },
    historial: {
      titulo: 'HISTORIAL · proyecto',
      vacio: ['sin historial aún', 'se guarda al terminar', 'cada turno'],
      sesiones: (n: number) => `sesiones ${n}`,
      llamadas: (n: number) => `llamadas (orq.) ${n}`,
      porSesion: (n: number) => `${n} por sesión`,
      subagentes: (n: number, fallidos: number) => `subagentes ${n}${fallidos > 0 ? ` · ${fallidos} fallaron` : ''}`,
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
      `Mapa de agentes: ${modelo} orquesta, ${ahora}; ${corriendo} subagentes en ejecución de ${invocados} invocados; ${llamadas} llamadas a herramientas; advisor con ${consultas} consultas.`,
  },

  // ---------------------------------------------------------------- terminal
  terminal: {
    encabezado: (modelo: string, n: number) => `MAPA DE AGENTES · ${modelo} orquesta · ${n} subagentes`,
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
    invocaciones: (n: number) => `${n} invocaciones`,
    enEjecucion: (n: number) => `EN EJECUCIÓN · ${n}`,
    trabajando: 'trabajando',
    espera: 'en espera',
    tarjetaViva: (t: string, h: string, n: number) => ` · ${t} · ${h || 'trabajando'} · ${n} herr.`,
    vuelta: 'DE VUELTA AL ORQUESTADOR',
    sinEntregas: 'sin entregas aún',
    /** el estado sin traducir salvo "completed": así lo dibujaba la 0.2 */
    entrega: (hora: string, tipo: string, estado: string, s: number) => `${hora} · ${tipo} ${estado === 'completed' ? 'entregó' : estado} · ${s}s`,
    historial: 'HISTORIAL DEL PROYECTO',
    sesiones: (n: number) => `${n} sesiones`,
    resumenHistorial: (llamadas: number, porSesion: number, subagentes: number, top: string) =>
      `${llamadas} llamadas del orquestador · ${porSesion}/sesión · ${subagentes} subagentes · más usados: ${top}`,
    sinHistorial: 'sin historial aún: se guarda al terminar cada turno',
    pie: (corriendo: number, total: number, advisor: boolean, contexto: string) =>
      `subagentes [${corriendo}/${total}] · advisor [${advisor ? 'esperando' : 'sin uso'}] · contexto [${contexto}]`,
  },
}

export type Textos = typeof es
