export type Familia = 'opus' | 'sonnet' | 'haiku' | 'otro'

export type Orquestador = {
  model: string
  effort: string
  estado: 'en espera' | 'pensando' | 'herramienta' | 'advisor'
  herramientaActual: string
  contextoPct: number | null
  contextoTokens: number | null
  ventana: number | null
  turnos: number
  cwd: string
}

export type TipoAgente = { name: string; description: string; source: string }

/** De dónde salió el modelo de un subagente. */
export type OrigenModelo = 'regla' | 'pedido' | 'definido' | 'heredado'

export type Agente = {
  id: string
  tipo: string
  descripcion: string
  model: string
  origen: OrigenModelo
  estado: 'en ejecución' | 'completed' | 'failed' | 'stopped'
  inicio: number
  fin: number | null
  herramientas: number
  ultimaHerramienta: string
  segundoPlano: boolean
}

export type Advisor = {
  consultas: number
  ultima: number | null
  pedidaPor: 'principal' | 'subagente' | null
  /** turno del orquestador en que se consultó; "consultado ahora" mientras dure */
  turnoConsulta: number | null
}

export type Entrada = {
  t: number
  quien: string
  que: string
  detalle: string
  tono: 'agente' | 'orq' | 'advisor' | 'ok' | 'error' | 'regla'
}

export type Entrega = { tipo: string; descripcion: string; estado: string; t: number; duracion: number } | null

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
    }
  }
}
