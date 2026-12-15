import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren, Timer } from 'claude-code'

import type {
  Advisor,
  Agente,
  Agregado,
  Donde,
  Ejecucion,
  Entrada,
  Entrega,
  Guardado,
  OrigenModelo,
  Orquestador,
  ResumenEjecucion,
  TipoAgente,
} from '../types'
import {
  ARGV_GIT,
  INDICE_V1,
  agregar,
  carpetaV1,
  claveEjecucion,
  clavesDe,
  empaquetar,
  leerEjecucion,
  leerV1,
  normalizarRuta,
  proyectoDeGit,
  sobrantes,
} from './historial'
import { COLOR, colorFamilia, construirMapa, contexto, corto, estadoGuardado, favoritos, hora, lineaRegistro, transcurrido } from './mapa-svg'
import { avisoAjustes, familiaDeModelo, familiaNoRespetada, familiaPrevista, leerConfig, modeloCorto } from './reglas'
import { type Idioma, type Textos, TEXTOS, localeSistema, resolverIdioma } from './textos'

const PANE = 'mapa-agentes'
const FILA_IDIOMA = 'mapa-agentes.idioma'

// Los textos del idioma activo. Se fijan en `register` con la opción de /config (con
// `auto`, el locale del sistema) y en `session.start` se afinan con el ajuste `language`
// de Claude Code, que solo se lee de forma asíncrona. Un cambio en /config recarga el mod.
let T: Textos = TEXTOS.es

/**
 * Los textos que tocan con `auto`: el ajuste `language` de Claude Code y luego el locale.
 * No lanza: si el ajuste no se puede leer, decide el locale.
 */
const idiomaAuto = async ($: EngineInterface): Promise<Textos> => {
  let ajuste: unknown
  try {
    ajuste = await $.settings.read({ key: 'language' })
  } catch {
    ajuste = undefined
  }
  return TEXTOS[resolverIdioma('auto', ajuste, localeSistema())]
}

// Cambia la etiqueta `shape` cuando cambie la forma de un valor: descarta lo
// que guardó una versión anterior (sobrevive a la recarga).
const orq = atom({ plugin: 'mapa-agentes', key: 'orq' } as const, {
  model: '',
  effort: '',
  estado: 'espera',
  herramientaActual: '',
  contextoPct: null,
  contextoTokens: null,
  ventana: null,
  turnos: 0,
  cwd: '',
} as Orquestador, { shape: 'orq-3' })
const herramientas = atom({ plugin: 'mapa-agentes', key: 'herramientas' } as const, {} as Record<string, number>, { shape: 'herr-1' })
const tipos = atom({ plugin: 'mapa-agentes', key: 'tipos' } as const, [] as TipoAgente[], { shape: 'tipos-1' })
const invocaciones = atom({ plugin: 'mapa-agentes', key: 'invocaciones' } as const, {} as Record<string, number>, { shape: 'inv-1' })
const agentes = atom({ plugin: 'mapa-agentes', key: 'agentes' } as const, [] as Agente[], { shape: 'agentes-3' })
const advisor = atom({ plugin: 'mapa-agentes', key: 'advisor' } as const, { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null } as Advisor, { shape: 'adv-2' })
const registro = atom({ plugin: 'mapa-agentes', key: 'registro' } as const, [] as Entrada[], { shape: 'reg-3' })
const entrega = atom({ plugin: 'mapa-agentes', key: 'entrega' } as const, null as Entrega, { shape: 'ent-3' })
const verTodos = atom({ plugin: 'mapa-agentes', key: 'verTodos' } as const, false, { shape: 'ver-1' })
// Si cambia el `shape` de un contador que se guarda en el historial (herramientas,
// invocaciones, fallidos, advisor), cambia también el de `ejecucion`: si no, la misma
// ejecución se guardaría con contadores en cero y pisaría lo ya guardado.
const ejecucion = atom({ plugin: 'mapa-agentes', key: 'ejecucion' } as const, null as Ejecucion, { shape: 'ejec-2' })
/** contador propio: la lista de agentes se recorta a 40 y contarlos ahí podría bajar */
const fallidos = atom({ plugin: 'mapa-agentes', key: 'fallidos' } as const, 0, { shape: 'fall-1' })
const proyecto = atom({ plugin: 'mapa-agentes', key: 'proyecto' } as const, '', { shape: 'proy-1' })
const historial = atom({ plugin: 'mapa-agentes', key: 'historial' } as const, null as Agregado | null, { shape: 'hist-1' })
const guardado = atom({ plugin: 'mapa-agentes', key: 'guardado' } as const, { t: null, error: '' } as Guardado, { shape: 'guar-1' })

/** anota qué pasó (no la frase: el texto se arma al dibujar, en el idioma elegido) */
const anotar = async ($: EngineInterface, evento: DistributiveOmit<Entrada, 't'>) => {
  const t = await $.clock.now()
  await update($, registro, list => [...(list ?? []), { t, ...evento } as Entrada].slice(-60))
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** el motivo, sin el nombre del mod que el motor le pone delante: la fila ya lo dice */
const mensaje = (err: unknown) => (err instanceof Error ? err.message : String(err)).replace(/^mapa-agentes: /, '')

/** Los fallos ya anotados: uno que se repite en cada turno llenaría el registro. */
const avisados = new Set<string>()

/**
 * La contabilidad nunca debe tumbar una llamada del motor, pero un fallo callado tampoco
 * sirve: se anota en el registro del panel la primera vez que ocurre.
 */
const seguro = async ($: EngineInterface, donde: Donde, fn: () => Promise<unknown>) => {
  try {
    await fn()
  } catch (err) {
    const aviso = `${donde}: ${mensaje(err)}`
    if (avisados.has(aviso) || avisados.size >= 20) return
    avisados.add(aviso)
    try {
      await anotar($, { evento: 'error', donde, motivo: mensaje(err) })
    } catch {
      // ni el estado responde: no queda dónde avisar
    }
  }
}

/** "mcp__Claude_Browser__browser_batch" → "browser_batch" */
const nombreHerramienta = (t: string) => (t.startsWith('mcp__') ? t.slice(t.lastIndexOf('__') + 2) || t : t)

const pctContexto = (c: { tokens?: number; window: number; percent?: number }): number | null =>
  c.percent !== undefined
    ? Math.round(c.percent)
    : c.tokens !== undefined && c.window > 0
      ? Math.round((c.tokens / c.window) * 100)
      : null

/** lee el contexto en vivo (las cifras de la línea de estado) */
const medirContexto = async ($: EngineInterface) => {
  const u = await $.session.usage()
  const pct = pctContexto(u.context)
  if (pct === null) return
  await update($, orq, (o): Orquestador => ({ ...o, contextoPct: pct, contextoTokens: u.context.tokens ?? o.contextoTokens, ventana: u.context.window }))
}

/** el orquestador ya siguió con otra cosa: "de vuelta al orquestador" deja de titilar */
const atender = ($: EngineInterface) =>
  update($, entrega, (x): Entrega => (x === null || x.atendida ? x : { ...x, atendida: true }))

// Reloj del panel: cada segundo, si hay agentes en ejecución, vuelve a dibujarlo para
// que su tiempo avance. Se arranca en el primer dibujo de cada carga del módulo: una
// recarga en caliente detiene `every` y vuelve a poner esta variable en null.
let reloj: Timer | null = null

// ---------------------------------------------------------------- historial
/** La ejecución actual; si el mod se cargó a mitad de sesión, empieza ahora. */
const ejecucionActual = async ($: EngineInterface) => {
  const actual = await read($, ejecucion)
  if (actual !== null) return actual
  const sesion = await $.session.id()
  const inicio = await $.clock.now()
  const nueva = { id: `${sesion}:${inicio}`, sesion, inicio, interactiva: true }
  await update($, ejecucion, () => nueva)
  return nueva
}

// Los guardados van en fila: dos a la vez (un turno que termina y un agente que
// entrega) leerían el mismo valor y el último en escribir podría llevar datos viejos.
// Una recarga en caliente empieza con la fila vacía; un cruce entonces se repara solo en
// el siguiente guardado, porque cada uno escribe el resumen completo.
let cola: Promise<unknown> = Promise.resolve()
const enFila = <T,>(fn: () => Promise<T>): Promise<T> => {
  const p = cola.then(fn, fn)
  cola = p.catch(() => undefined)
  return p
}

/** El repositorio de la carpeta, o la carpeta misma si no está en uno (o no hay git). */
const proyectoDe = async ($: EngineInterface, carpeta: string) => {
  try {
    const { exitCode, stdout } = await $.process.run([...ARGV_GIT], { cwd: carpeta, timeoutMs: 5000 })
    const repo = exitCode === 0 ? proyectoDeGit(stdout) : null
    if (repo !== null) return repo
  } catch {
    // sin git, o la carpeta ya no existe
  }
  return normalizarRuta(carpeta)
}

/** Se averigua una vez por sesión: si cambiara a la mitad, la ejecución contaría en dos proyectos. */
const proyectoActual = async ($: EngineInterface) => {
  const actual = await read($, proyecto)
  if (actual !== '') return actual
  const nuevo = await proyectoDe($, (await read($, orq)).cwd || (await $.session.cwd()))
  await update($, proyecto, () => nuevo)
  return nuevo
}

/**
 * Pasa lo guardado por la v1 a una clave por ejecución. Escribe antes de borrar y se puede
 * repetir: si otra ventana sigue con la versión anterior, lo que guarde entra en la próxima.
 */
const migrarV1 = async ($: EngineInterface) => {
  const claves = await $.store.keys()
  for (const clave of claves) {
    const carpeta = carpetaV1(clave)
    if (carpeta === null) continue
    const destino = await proyectoDe($, carpeta)
    for (const [id, r] of leerV1(await $.store.get(clave))) {
      const ya = leerEjecucion(await $.store.get(claveEjecucion(destino, id)))
      if (ya === null || ya.fin < r.fin) await $.store.set(claveEjecucion(destino, id), empaquetar(r))
    }
    await $.store.delete(clave)
  }
  if (claves.includes(INDICE_V1)) await $.store.delete(INDICE_V1)
}

/** Suma las ejecuciones guardadas del proyecto y las deja en el estado. */
const cargarHistorial = async ($: EngineInterface, claves: readonly string[], proy: string) => {
  const valores = await Promise.all(clavesDe(claves, proy).map(k => $.store.get(k)))
  const lista = valores.map(leerEjecucion).filter(r => r !== null)
  await update($, historial, () => (lista.length > 0 ? agregar(lista) : null))
}

/**
 * ¿Hay alguien viendo la sesión? `isInteractive` de `session.start` no basta: es false en la
 * app de escritorio, que usa el SDK. Lo que distingue a `claude -p` es que no se dibuja en
 * ninguna superficie. Una vez que es sí, se queda: al cerrar, la app ya pudo irse.
 */
const seVe = async ($: EngineInterface, interactiva: boolean) => {
  if (interactiva) return true
  if ((await $.session.surfaces()).length === 0) return false
  await update($, ejecucion, x => (x === null ? x : { ...x, interactiva: true }))
  return true
}

/** Guarda el resumen de la ejecución actual (idempotente) y recalcula los totales. */
const guardarHistorial = ($: EngineInterface) =>
  enFila(async () => {
    const ej = await ejecucionActual($)
    if (!(await seVe($, ej.interactiva))) return
    const proy = await proyectoActual($)
    const resumen: ResumenEjecucion = {
      sesion: ej.sesion,
      inicio: ej.inicio,
      fin: await $.clock.now(),
      modelo: (await read($, orq)).model,
      herramientas: await read($, herramientas),
      agentes: await read($, invocaciones),
      fallidos: await read($, fallidos),
      advisor: (await read($, advisor)).consultas,
    }
    const propia = claveEjecucion(proy, ej.id)
    // aparte: si falla, lo de esta sesión se guarda igual
    await seguro($, 'migrarHistorial', () => migrarV1($))
    try {
      await $.store.set(propia, empaquetar(resumen))
      for (const k of sobrantes(await $.store.keys(), propia)) await $.store.delete(k)
    } catch (err) {
      // el store rechaza, p. ej., si pasa de 4 MiB; `seguro` anota el motivo en el registro
      await update($, guardado, (g): Guardado => ({ ...g, error: mensaje(err) }))
      throw err
    }
    await update($, guardado, (): Guardado => ({ t: resumen.fin, error: '' }))
    await cargarHistorial($, await $.store.keys(), proy)
  })

const estadoDeTarea = (s: string): Agente['estado'] =>
  s === 'running' || s === 'pending' ? 'ejecutando' : s === 'completed' ? 'completed' : s === 'failed' ? 'failed' : 'stopped'

/** Un agente terminó: cierra su tarjeta, llena "de vuelta al orquestador" y lo anota. */
const entregar = async ($: EngineInterface, id: string, tipoAvisado: string, status: string, via: 'handback' | 'turno') => {
  const ahora = await $.clock.now()
  const previo = (await read($, agentes)).find(a => a.id === id)
  const tipo = previo?.tipo ?? tipoAvisado
  const duracion = previo ? Math.max(1, Math.round((ahora - previo.inicio) / 1000)) : 0
  await update($, agentes, l =>
    l.map(a => (a.id === id ? { ...a, estado: estadoDeTarea(status), fin: ahora } : a)),
  )
  await update($, entrega, (): Entrega => ({ tipo, descripcion: previo?.descripcion ?? '', estado: status, t: ahora, duracion, atendida: false }))
  await anotar($, { evento: 'entrega', agente: tipo, status, via, duracion })
}

/**
 * Para un teammate el motor no lanza `agent.report`: sigue vivo entre turnos, esperando
 * mensajes. Lo que entrega es cada turno, así que su tarjeta sigue a los turnos.
 */
const esTeammate = async ($: EngineInterface, id: string) =>
  (await read($, agentes)).some(a => a.id === id && a.teammate === true)

export const register: Register = (on, options) => {
  // opciones de /config; un cambio recarga el mod y vuelve a pasar por aquí
  const reglas = leerConfig(options)
  const opcionIdioma = options.idioma
  T = TEXTOS[resolverIdioma(opcionIdioma, undefined, localeSistema())]
  // `session.start` puede llegar dos veces y el motor rechaza un comando repetido
  let registrado = false

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    // aparte y antes del resto: elegir el idioma no debe poder impedir que se abra la sesión
    if (opcionIdioma !== 'es' && opcionIdioma !== 'en') {
      const elegido = await idiomaAuto($)
      if (elegido !== T) {
        T = elegido
        $.ui.invalidate('ui.render')
        $.ui.invalidate('config.describe')
      }
    }
    await seguro($, 'abrirSesion', async () => {
      if (!registrado) {
        await $.command.register({
          name: 'mapa-agentes',
          description: T.comando.descripcion,
          argumentHint: T.comando.argumento,
        })
        registrado = true
      }
      const model = await $.session.model()
      await update($, orq, (o): Orquestador => ({ ...o, model, cwd: e.cwd }))
      await seguro($, 'medirContexto', () => medirContexto($))
      const lista = await $.agent.list()
      // agentes que ya existían antes de una recarga
      if (lista.length > 0) {
        await update($, agentes, prev =>
          prev.length > 0
            ? prev
            : lista.map(a => ({
                id: a.id,
                tipo: a.type,
                descripcion: a.description,
                model: a.model ?? '',
                origen: 'heredado' as const,
                // un teammate entre turnos sigue `running` como tarea: lo que cuenta es si espera
                estado: a.status === 'idle' ? 'completed' : estadoDeTarea(a.taskStatus),
                inicio: a.startTime,
                fin: null,
                herramientas: 0,
                ultimaHerramienta: '',
                segundoPlano: false,
                teammate: a.kind === 'in_process_teammate',
              })),
        )
      }
    })
    // aparte: si falla (p. ej. sin store), no impide lo anterior
    await seguro($, 'cargarHistorial', async () => {
      const sesion = await $.session.id()
      const inicio = await $.clock.now()
      await update($, ejecucion, prev => prev ?? { id: `${sesion}:${inicio}`, sesion, inicio, interactiva: e.isInteractive })
      await enFila(async () => {
        await seguro($, 'migrarHistorial', () => migrarV1($))
        await cargarHistorial($, await $.store.keys(), await proyectoActual($))
      })
    })
    void $.ui.open({ id: PANE, title: T.titulo }).catch(() => undefined)
    return r
  })

  // `/mapa-agentes` abre el panel; `/mapa-agentes es|en|auto` cambia el idioma y lo guarda
  // en /config, como si se eligiera allí (el motor recarga el mod con la opción nueva).
  on('command.run', { command: 'mapa-agentes' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === '') {
      await $.ui.open({ id: PANE, title: T.titulo })
      return { text: T.comando.abierto }
    }
    if (arg !== 'es' && arg !== 'en' && arg !== 'auto') return { text: T.comando.uso }
    // la respuesta va en el idioma que queda, también con `auto`
    const destino = arg === 'auto' ? await idiomaAuto($) : TEXTOS[arg satisfies Idioma]
    let motivo: string
    try {
      const r = await $.config.set({ key: FILA_IDIOMA, value: arg })
      if (r.deny === undefined) return { text: destino.comando.cambiado(destino.nombreIdioma[arg]) }
      motivo = r.deny
    } catch (err) {
      // p. ej. con `claude -p`, donde /config no tiene filas de plugins
      motivo = mensaje(err)
    }
    // no se pudo guardar: cambia mientras dure esta carga del mod
    T = destino
    $.ui.invalidate('ui.render')
    $.ui.invalidate('config.describe')
    return { text: T.comando.sinGuardar(T.nombreIdioma[arg], motivo) }
  })

  // Las etiquetas de las filas del mod en /config, en el idioma activo.
  on('config.describe', async ($, e, next) => {
    const r = await next(e)
    const campo = e.key.startsWith('mapa-agentes.') ? e.key.slice('mapa-agentes.'.length) : ''
    if (!Object.hasOwn(T.config, campo)) return r
    const fila = T.config[campo as keyof Textos['config']]
    return { ...r, label: fila.label, description: fila.description }
  })

  // Tipos de agente que el motor ofrece al modelo.
  on('agent.offer', async ($, e, next) => {
    const r = await next(e)
    if (r.isOffered && e.agentId === undefined) {
      await seguro($, 'agenteDisponible', () =>
        update($, tipos, list =>
          list.some(t => t.name === e.agent)
            ? list
            : [...list, { name: e.agent, description: e.description, source: e.source }],
        ),
      )
    }
    return r
  })

  on('session.measure', async ($, e, next) => {
    const pct = pctContexto(e.context)
    if (pct !== null) {
      await seguro($, 'medirContexto', () =>
        update($, orq, (o): Orquestador => ({
          ...o,
          contextoPct: pct,
          contextoTokens: e.context.tokens ?? o.contextoTokens,
          ventana: e.context.window,
        })),
      )
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await seguro($, 'inicioTurno', () => update($, orq, (o): Orquestador => ({ ...o, estado: 'pensando', turnos: o.turnos + 1 })))
    } else {
      const id = e.agentId
      await seguro($, 'turnoTeammate', async () => {
        if (!(await esTeammate($, id))) return
        const inicio = await $.clock.now()
        await update($, agentes, l =>
          l.map(a => (a.id === id ? { ...a, estado: 'ejecutando' as const, inicio, fin: null } : a)),
        )
      })
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) {
      await seguro($, 'finTurno', () => update($, orq, (o): Orquestador => ({ ...o, estado: 'espera', herramientaActual: '' })))
      await seguro($, 'finTurno', () => atender($))
      await seguro($, 'medirContexto', () => medirContexto($))
      await seguro($, 'guardarHistorial', () => guardarHistorial($))
    } else {
      const id = e.agentId
      await seguro($, 'turnoTeammate', async () => {
        if (!(await esTeammate($, id))) return
        const estado = e.reason === 'answer' ? 'completed' : e.reason === 'aborted' ? 'killed' : 'failed'
        await entregar($, id, 'teammate', estado, 'turno')
        if (estado === 'failed') await update($, fallidos, n => n + 1)
      })
    }
    return r
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      await seguro($, 'pasoModelo', () =>
        update($, orq, (o): Orquestador => ({
          ...o,
          model: e.model,
          effort: e.effort === undefined ? o.effort : String(e.effort),
          estado: o.estado === 'herramienta' ? o.estado : 'pensando',
        })),
      )
    }
    const r = yield* next(e)
    // Sin `endedAt` la respuesta terminó antes que el resultado (el modelo suele llamarlo
    // de nuevo): no hubo consejo, así que no cuenta como consulta.
    const usos = (r.serverToolUses ?? []).filter(u => u.name === 'advisor' && u.endedAt !== undefined)
    if (usos.length > 0) {
      const principal = e.agentId === undefined
      await seguro($, 'contarAdvisor', async () => {
        const o = await read($, orq)
        const t = await $.clock.now()
        await update($, advisor, (a): Advisor => ({
          consultas: a.consultas + usos.length,
          ultima: usos[usos.length - 1]?.endedAt ?? t,
          pedidaPor: principal ? 'principal' : 'subagente',
          turnoConsulta: o.turnos,
        }))
        // El estado del orquestador no se toca: el paso llega cuando la consulta ya terminó,
        // y para entonces puede estar ejecutando otra herramienta.
        await anotar($, { evento: 'advisor', principal })
      })
    }
    return r
  })

  on('tool.call', async ($, e, next) => {
    const tool = nombreHerramienta(String(e.tool))
    const agentId = e.agentId
    await seguro($, 'contarHerramienta', async () => {
      if (agentId === undefined) {
        await update($, herramientas, m => ({ ...m, [tool]: (Object.hasOwn(m, tool) ? (m[tool] ?? 0) : 0) + 1 }))
        await update($, orq, (o): Orquestador => ({ ...o, estado: 'herramienta', herramientaActual: tool }))
        await atender($)
      } else {
        await update($, agentes, list =>
          list.map(a => (a.id === agentId ? { ...a, herramientas: a.herramientas + 1, ultimaHerramienta: tool } : a)),
        )
      }
    })
    const ran = await next(e)
    if (agentId === undefined) {
      await seguro($, 'finHerramienta', () =>
        update($, orq, (o): Orquestador => (o.herramientaActual === tool ? { ...o, estado: 'pensando', herramientaActual: '' } : o)),
      )
    }
    return ran
  })

  // Reglas de modelo: opus planifica, sonnet programa, haiku explora (fable, solo a pedido).
  // Orden: un modelo pedido se respeta; luego una asignación de /config (también para
  // agentes de plugins: es una decisión explícita del usuario); luego los patrones,
  // solo para agentes integrados y propios: los de plugins conservan el de su autor.
  // Con las reglas apagadas no se toca ningún modelo.
  on('agent.spawn', async ($, e, next) => {
    const tipo = e.subagentType || (e.fork ? 'fork' : 'general-purpose')
    let origen: OrigenModelo = 'heredado'
    let entrada = e
    let esDePlugin = tipo.includes(':')
    if (!esDePlugin) {
      await seguro($, 'tipoAgente', async () => {
        const lista = await read($, tipos)
        esDePlugin = lista.find(t => t.name === tipo)?.source === 'plugin'
      })
    }
    const prevista = familiaPrevista(tipo, reglas)
    // Solo forks y reanudaciones quedan fuera: un fork siempre hereda el modelo (el motor
    // ignora `model`) y una reanudación solo se puede rechazar. A los agentes de workflow
    // y a los teammates el motor sí les aplica el `model` que pone el hook.
    if (e.fork || e.resume) {
      origen = 'heredado'
    } else if (e.model !== undefined && e.model !== '') {
      origen = 'pedido'
    } else if (!reglas.activas) {
      origen = esDePlugin ? 'definido' : 'heredado'
    } else if (prevista.deAjuste) {
      origen = 'ajuste'
      entrada = { ...e, model: prevista.familia }
    } else if (esDePlugin) {
      origen = 'definido'
    } else {
      origen = 'regla'
      entrada = { ...e, model: prevista.familia }
    }
    const r = await next(entrada)
    // Lo pedido no siempre gana: CLAUDE_CODE_SUBAGENT_MODEL_FORCE (que también activa una
    // mezcla de modelos del motor), availableModels o el hook de otro plugin pueden dar otro
    // modelo. Si salió otra familia que la pedida, la tarjeta no debe atribuirlo a la regla.
    const pedido = origen === 'regla' || origen === 'ajuste' || origen === 'pedido' ? (entrada.model ?? '') : ''
    const origenPedido = origen
    if (r.deny === undefined && familiaNoRespetada(pedido, r.model)) origen = 'forzado'
    // una reanudación vuelve a poner en marcha la tarjeta existente
    if (r.deny === undefined && e.resume) {
      const id = r.agentId ?? e.resume.agentId
      await seguro($, 'reanudarAgente', async () => {
        await update($, agentes, list =>
          list.map(a => (a.id === id ? { ...a, estado: 'ejecutando' as const, fin: null } : a)),
        )
        await anotar($, { evento: 'reanudado', agente: tipo, modelo: r.model })
      })
      return r
    }
    if (r.deny === undefined && r.agentId) {
      const id = r.agentId
      await seguro($, 'anotarAgente', async () => {
        const inicio = await $.clock.now()
        await update($, agentes, list =>
          [
            ...list.filter(a => a.id !== id),
            {
              id,
              tipo,
              descripcion: e.description,
              model: r.model,
              origen,
              estado: 'ejecutando' as const,
              inicio,
              fin: null,
              herramientas: 0,
              ultimaHerramienta: '',
              segundoPlano: e.background,
              teammate: e.isTeammate === true,
            },
          ].slice(-40),
        )
        await update($, invocaciones, m => ({ ...m, [tipo]: (Object.hasOwn(m, tipo) ? (m[tipo] ?? 0) : 0) + 1 }))
        await anotar($, { evento: 'lanzado', agente: tipo, descripcion: e.description, origen, origenPedido, pedido, modelo: r.model })
      })
    }
    return r
  })

  on('agent.report', async ($, e, next) => {
    const r = await next(e)
    await seguro($, 'anotarEntrega', () => entregar($, e.agentId, e.subagentType, e.status, 'handback'))
    if (e.status === 'failed') await seguro($, 'contarFallo', () => update($, fallidos, n => n + 1))
    await seguro($, 'guardarHistorial', () => guardarHistorial($))
    return r
  })

  // Último guardado al cerrar. Con /clear o una reanudación el proceso sigue con otro
  // sessionId y sin session.start: se cierra la ejecución y los contadores vuelven a
  // cero, para que lo que siga cuente como una ejecución nueva y no se sume a esta.
  on('session.end', async ($, e, next) => {
    await seguro($, 'guardarHistorial', () => guardarHistorial($))
    if (e.reason === 'clear' || e.reason === 'resume') {
      await seguro($, 'cerrarSesion', async () => {
        await update($, ejecucion, () => null)
        await update($, herramientas, () => ({}))
        await update($, invocaciones, () => ({}))
        await update($, fallidos, () => 0)
        await update($, guardado, (): Guardado => ({ t: null, error: '' }))
        await update($, advisor, (): Advisor => ({ consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null }))
      })
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const tabla = $.ui.resolve(e)
    const { Box, Text, Button } = tabla

    const o = await read($, orq)
    const herrs = await read($, herramientas)
    const ts = await read($, tipos)
    const inv = await read($, invocaciones)
    const ags = await read($, agentes)
    const adv = await read($, advisor)
    const reg = await read($, registro)
    const ent = await read($, entrega)
    const todos = await read($, verTodos)
    const hist = await read($, historial)
    const guar = await read($, guardado)
    const ahora = await $.clock.now()

    if (reloj === null) {
      reloj = $.clock.every(1000, () => {
        void seguro($, 'reloj', async () => {
          const lista = await read($, agentes)
          if (lista.some(a => a.estado === 'ejecutando')) $.ui.invalidate('ui.render')
        })
      })
    }

    const boton = (
      <Button key="ver-todos" plain onPress={() => update($, verTodos, v => !v)}>
        {todos ? T.boton.verGenericos : T.boton.verTodos(ts.length)}
      </Button>
    )

    // ---------- superficies con SVG: el mapa completo
    if (e.surface !== 'terminal' && 'Svg' in tabla && tabla.Svg) {
      const Svg = tabla.Svg
      const mapa = construirMapa({ o, herrs, ts, inv, ags, adv, reg, ent, todos, ahora, hist, guardado: guar, reglas, t: T })
      const cols = e.props.bodyColumns ?? 80
      // el panel mide en celdas; a ~8px por celda, el mapa se ajusta a lo ancho
      const ancho = Math.min(mapa.ancho, Math.max(320, cols * 8))
      return (
        <Box flexDirection="column">
          {/* Como imagen y no en marco interactivo: el marco se recarga con cada
              cambio del SVG y el panel parpadea en negro. El mapa no usa hover ni <title>. */}
          <Svg source={mapa.svg} alt={mapa.alt} width={ancho} height={Math.round((mapa.alto * ancho) / mapa.ancho)} />
          {ts.length > 0 ? boton : null}
        </Box>
      )
    }

    // ---------- terminal: versión de texto
    const X = T.terminal
    const totalHerr = Object.values(herrs).reduce((s, n) => s + n, 0)
    const top = Object.entries(herrs).sort((a, b) => b[1] - a[1]).slice(0, 6)
    const corriendo = ags.filter(a => a.estado === 'ejecutando')
    const recientes = ags.filter(a => a.estado !== 'ejecutando').slice(-4).reverse()
    const totalInv = Object.values(inv).reduce((s, n) => s + n, 0)
    const modelo = modeloCorto(o.model) || '—'
    const visibles = todos ? ts.map(t => t.name) : favoritos(ts, Object.keys(inv))

    const seccion = (key: string, titulo: string, color: string, derecha: string, cuerpo: RenderChildren[]) => (
      <Box key={key} flexDirection="column" borderStyle="round" borderColor={color} paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Text color={color} bold>{titulo}</Text>
          <Text dimColor>{derecha}</Text>
        </Box>
        {cuerpo}
      </Box>
    )

    const tarjeta = (a: Agente) => {
      const vivo = a.estado === 'ejecutando'
      const c = colorFamilia(familiaDeModelo(a.model))
      const fin = T.fin[a.estado === 'ejecutando' ? 'stopped' : a.estado]
      const dur = a.fin !== null ? ` · ${Math.max(1, Math.round((a.fin - a.inicio) / 1000))}s` : ''
      return (
        <Text key={`ag-${a.id}`}>
          <Text color={c}>■ </Text>
          <Text bold>{corto(a.tipo, 22)}</Text>
          <Text color={c}>{` ${modeloCorto(a.model)} · ${T.origen[a.origen]}`}</Text>
          <Text dimColor>{vivo ? X.tarjetaViva(transcurrido(ahora - a.inicio), a.ultimaHerramienta, a.herramientas) : ` · ${fin}${dur}`}</Text>
        </Text>
      )
    }

    return (
      <Box flexDirection="column">
        <Text bold>{X.encabezado(modelo, totalInv)}</Text>
        <Text>
          <Text color={COLOR.fable}>{X.leyenda.fable}</Text>
          <Text color={COLOR.opus}>{X.leyenda.opus}</Text>
          <Text color={COLOR.sonnet}>{X.leyenda.sonnet}</Text>
          <Text color={COLOR.haiku}>{X.leyenda.haiku}</Text>
        </Text>
        {seccion('adv', X.advisor, COLOR.adv, X.consultas(adv.consultas), [
          <Text key="a" dimColor>{adv.ultima !== null ? X.ultimaConsulta(hora(adv.ultima), adv.pedidaPor !== null ? T.pedidaPor[adv.pedidaPor] : '—') : X.sinConsultas}</Text>,
        ])}
        {seccion('orq', X.orquestador, COLOR.opus, X.esfuerzo(o.effort || '—'), [
          <Text key="o">{X.ahora(modelo, T.orqEstado[o.estado], o.herramientaActual)}</Text>,
        ])}
        {seccion('herr', X.herramientas, COLOR.herr, X.llamadas(totalHerr), [
          ...top.map(([n, k]) => <Text key={`h-${n}`}>{`${n.padEnd(12)} ×${k} · ${Math.round((k / Math.max(1, totalHerr)) * 100)}%`}</Text>),
        ])}
        {seccion('disp', X.disponibles(ts.length), COLOR.haiku, X.invocaciones(totalInv), [
          ...visibles.map(n => (
            <Text key={`t-${n}`}>
              <Text color={colorFamilia(familiaPrevista(n, reglas).familia)}>■ </Text>
              <Text dimColor={!inv[n]}>{`${corto(n, 30)} ×${inv[n] ?? 0}`}</Text>
            </Text>
          )),
          ts.length > 0 ? boton : null,
        ])}
        {seccion('run', X.enEjecucion(corriendo.length), COLOR.haiku, corriendo.length > 0 ? X.trabajando : X.espera, [
          ...corriendo.map(tarjeta),
          ...recientes.map(tarjeta),
        ])}
        {seccion('vuelta', X.vuelta, COLOR.opus, '', [
          <Text key="v">{ent === null ? X.sinEntregas : X.entrega(hora(ent.t), ent.tipo, ent.estado, ent.duracion)}</Text>,
        ])}
        {seccion('reg', T.registro.tituloTerminal, COLOR.dim, avisoAjustes(reglas.invalidas, T), [
          ...reg.slice(-8).map((entrada, i) => {
            const r = lineaRegistro(entrada, T)
            return <Text key={`l-${i}`} color={r.tono === 'error' ? COLOR.err : COLOR.texto}>{`${hora(entrada.t)} ${corto(r.quien, 16).padEnd(16)} ${r.que} · ${r.detalle}`}</Text>
          }),
        ])}
        {seccion('hist', X.historial, COLOR.dim, hist ? X.sesiones(hist.sesiones) : '', [
          <Text key="h">
            {hist
              ? X.resumenHistorial(hist.llamadas, hist.porSesion, hist.subagentes, hist.topAgentes.map(([n, k]) => `${n} ×${k}`).join(', ') || '—')
              : X.sinHistorial}
          </Text>,
          <Text key="g" color={estadoGuardado(guar, o.turnos, T).color}>{estadoGuardado(guar, o.turnos, T).texto}</Text>,
        ])}
        <Text dimColor>{X.pie(corriendo.length, totalInv, adv.consultas > 0, contexto(o.contextoPct, o.ventana, T))}</Text>
      </Box>
    )
  })
}
