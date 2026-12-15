export type Familia = 'fable' | 'opus' | 'sonnet' | 'haiku' | 'otro'

export type Orquestador = {
  model: string
  effort: string
  estado: 'espera' | 'pensando' | 'herramienta'
  herramientaActual: string
  contextoPct: number | null
  contextoTokens: number | null
  ventana: number | null
  turnos: number
  cwd: string
}

export type TipoAgente = { name: string; description: string; source: string }

/**
 * De dónde salió el modelo de un subagente. `forzado`: se pidió una familia (regla,
 * ajuste o pedido) y el motor resolvió otra, p. ej. por CLAUDE_CODE_SUBAGENT_MODEL_FORCE.
 */
export type OrigenModelo = 'regla' | 'ajuste' | 'pedido' | 'definido' | 'heredado' | 'forzado'

export type Agente = {
  id: string
  tipo: string
  descripcion: string
  model: string
  origen: OrigenModelo
  estado: 'ejecutando' | 'completed' | 'failed' | 'stopped'
  inicio: number
  fin: number | null
  herramientas: number
  ultimaHerramienta: string
  segundoPlano: boolean
  /** miembro de un equipo: sigue vivo entre turnos y entrega en cada uno */
  teammate?: boolean
}

export type Advisor = {
  consultas: number
  ultima: number | null
  pedidaPor: 'principal' | 'subagente' | null
  /** turno del orquestador en que se consultó; "consultado ahora" mientras dure */
  turnoConsulta: number | null
}

/** Dónde falló la contabilidad interna del mod (el texto está en hooks/textos.ts). */
export type Donde =
  | 'abrirSesion' | 'medirContexto' | 'cargarHistorial' | 'migrarHistorial' | 'guardarHistorial'
  | 'agenteDisponible' | 'inicioTurno' | 'finTurno' | 'turnoTeammate' | 'pasoModelo'
  | 'contarAdvisor' | 'contarHerramienta' | 'finHerramienta' | 'tipoAgente' | 'reanudarAgente'
  | 'anotarAgente' | 'anotarEntrega' | 'contarFallo' | 'cerrarSesion' | 'reloj'

/**
 * Una línea del registro de sesión: qué pasó, con sus datos, no la frase ya escrita; así
 * se puede mostrar en cualquier idioma. `agente`: el tipo del subagente.
 */
export type Entrada = { t: number } & (
  | { evento: 'lanzado'; agente: string; descripcion: string; origen: OrigenModelo; origenPedido: OrigenModelo; pedido: string; modelo: string }
  | { evento: 'reanudado'; agente: string; modelo: string }
  /** `status`: el del motor (completed, failed, killed…); `via`: subagente o turno de teammate */
  | { evento: 'entrega'; agente: string; status: string; via: 'handback' | 'turno'; duracion: number }
  | { evento: 'advisor'; principal: boolean }
  /** `motivo`: el mensaje del motor, tal cual */
  | { evento: 'error'; donde: Donde; motivo: string }
)

/** `atendida`: el orquestador ya siguió con otra herramienta o terminó el turno */
export type Entrega = { tipo: string; descripcion: string; estado: string; t: number; duracion: number; atendida: boolean } | null

/** Resumen de una ejecución del proceso, guardado en `$.store` (ver hooks/historial.ts). Solo conteos. */
export type ResumenEjecucion = {
  sesion: string
  inicio: number
  fin: number
  modelo: string
  herramientas: Record<string, number>
  agentes: Record<string, number>
  fallidos: number
  advisor: number
}

/** Cuándo se guardó esta sesión por última vez y, si el último intento falló, por qué. */
export type Guardado = { t: number | null; error: string }

/** Totales del proyecto, calculados al leer. */
export type Agregado = {
  sesiones: number
  ejecuciones: number
  llamadas: number
  porSesion: number
  subagentes: number
  fallidos: number
  topAgentes: [string, number][]
  desde: number | null
}

/**
 * La ejecución del proceso actual: `id` = sessionId + hora de inicio. `interactiva`: la
 * sesión se dibuja en algún lado (terminal, escritorio…); `claude -p` no, y no se guarda.
 */
export type Ejecucion = { id: string; sesion: string; inicio: number; interactiva: boolean } | null

declare module 'claude-code' {
  interface PluginState {
    'mapa-agentes': {
      orq: Shaped<Orquestador>
      herramientas: Shaped<Record<string, number>>
      tipos: Shaped<TipoAgente[]>
      invocaciones: Shaped<Record<string, number>>
      agentes: Shaped<Agente[]>
      advisor: Shaped<Advisor>
      registro: Shaped<Entrada[]>
      entrega: Shaped<Entrega>
      verTodos: Shaped<boolean>
      ejecucion: Shaped<Ejecucion>
      proyecto: Shaped<string>
      fallidos: Shaped<number>
      historial: Shaped<Agregado | null>
      guardado: Shaped<Guardado>
    }
  }
}
