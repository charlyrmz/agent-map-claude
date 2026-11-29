import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren, Timer } from 'claude-code'

import type {
  Advisor,
  Agente,
  Entrada,
  Entrega,
  OrigenModelo,
  Orquestador,
  TipoAgente,
} from '../types'
import { COLOR, colorFamilia, construirMapa, favoritos, transcurrido } from './mapa-svg'
import { familiaDeModelo, familiaDeRegla, modeloCorto } from './reglas'

const PANE = 'mapa-agentes'
const TITULO = 'Mapa de agentes'

// Cambia la etiqueta `shape` cuando cambie la forma de un valor: descarta lo
// que guardó una versión anterior (sobrevive a la recarga).
const orq = atom({ plugin: 'mapa-agentes', key: 'orq' } as const, {
  model: '',
  effort: '',
  estado: 'en espera',
  herramientaActual: '',
  contextoPct: null,
  contextoTokens: null,
  ventana: null,
  turnos: 0,
  cwd: '',
} as Orquestador, { shape: 'orq-2' })
const herramientas = atom({ plugin: 'mapa-agentes', key: 'herramientas' } as const, {} as Record<string, number>, { shape: 'herr-1' })
const tipos = atom({ plugin: 'mapa-agentes', key: 'tipos' } as const, [] as TipoAgente[], { shape: 'tipos-1' })
const invocaciones = atom({ plugin: 'mapa-agentes', key: 'invocaciones' } as const, {} as Record<string, number>, { shape: 'inv-1' })
const agentes = atom({ plugin: 'mapa-agentes', key: 'agentes' } as const, [] as Agente[], { shape: 'agentes-2' })
const advisor = atom({ plugin: 'mapa-agentes', key: 'advisor' } as const, { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null } as Advisor, { shape: 'adv-2' })
const registro = atom({ plugin: 'mapa-agentes', key: 'registro' } as const, [] as Entrada[], { shape: 'reg-2' })
const entrega = atom({ plugin: 'mapa-agentes', key: 'entrega' } as const, null as Entrega, { shape: 'ent-2' })
const verTodos = atom({ plugin: 'mapa-agentes', key: 'verTodos' } as const, false, { shape: 'ver-1' })

const hora = (t: number) => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

// La contabilidad nunca debe tumbar una llamada del motor.
const seguro = async (fn: () => Promise<unknown>) => {
  try {
    await fn()
  } catch {
    // se ignora: el panel es solo un observador
  }
}

const anotar = async ($: EngineInterface, quien: string, que: string, detalle: string, tono: Entrada['tono']) => {
  const t = await $.clock.now()
  await update($, registro, list => [...(list ?? []), { t, quien, que, detalle, tono }].slice(-60))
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

// Reloj del panel: cada segundo, si hay agentes en ejecución, vuelve a dibujarlo para
// que su tiempo avance. Se arranca en el primer dibujo de cada carga del módulo: una
// recarga en caliente detiene `every` y vuelve a poner esta variable en null.
let reloj: Timer | null = null

const estadoDeTarea = (s: string): Agente['estado'] =>
  s === 'running' || s === 'pending' ? 'en ejecución' : s === 'completed' ? 'completed' : s === 'failed' ? 'failed' : 'stopped'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await seguro(async () => {
      await $.command.register({
        name: 'mapa-agentes',
        description: 'Abre el panel del mapa de agentes',
      })
      const model = await $.session.model()
      await update($, orq, (o): Orquestador => ({ ...o, model, cwd: e.cwd }))
      await seguro(() => medirContexto($))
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
                estado: estadoDeTarea(a.taskStatus),
                inicio: a.startTime,
                fin: null,
                herramientas: 0,
                ultimaHerramienta: '',
                segundoPlano: false,
              })),
        )
      }
    })
    void $.ui.open({ id: PANE, title: TITULO }).catch(() => undefined)
    return r
  })

  on('command.run', { command: 'mapa-agentes' }, async $ => {
    await $.ui.open({ id: PANE, title: TITULO })
    return { text: 'Mapa de agentes abierto.' }
  })

  // Tipos de agente que el motor ofrece al modelo.
  on('agent.offer', async ($, e, next) => {
    const r = await next(e)
    if (r.isOffered && e.agentId === undefined) {
      await seguro(() =>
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
      await seguro(() =>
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
      await seguro(() => update($, orq, (o): Orquestador => ({ ...o, estado: 'pensando', turnos: o.turnos + 1 })))
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) {
      await seguro(() => update($, orq, (o): Orquestador => ({ ...o, estado: 'en espera', herramientaActual: '' })))
      await seguro(() => medirContexto($))
    }
    return r
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      await seguro(() =>
        update($, orq, (o): Orquestador => ({
          ...o,
          model: e.model,
          effort: e.effort === undefined ? o.effort : String(e.effort),
          estado: o.estado === 'herramienta' ? o.estado : 'pensando',
        })),
      )
    }
    const r = yield* next(e)
    const usos = (r.serverToolUses ?? []).filter(u => u.name === 'advisor')
    if (usos.length > 0) {
      const principal = e.agentId === undefined
      await seguro(async () => {
        const o = await read($, orq)
        const t = await $.clock.now()
        await update($, advisor, (a): Advisor => ({
          consultas: a.consultas + usos.length,
          ultima: t,
          pedidaPor: principal ? 'principal' : 'subagente',
          turnoConsulta: o.turnos,
        }))
        if (principal) await update($, orq, (x): Orquestador => ({ ...x, estado: 'advisor' }))
        await anotar($, 'advisor', 'consultado', principal ? 'pedido por el orquestador' : 'pedido por un subagente', 'advisor')
      })
    }
    return r
  })

  on('tool.call', async ($, e, next) => {
    const tool = nombreHerramienta(String(e.tool))
    const agentId = e.agentId
    await seguro(async () => {
      if (agentId === undefined) {
        await update($, herramientas, m => ({ ...m, [tool]: (m[tool] ?? 0) + 1 }))
        await update($, orq, (o): Orquestador => ({ ...o, estado: 'herramienta', herramientaActual: tool }))
      } else {
        await update($, agentes, list =>
          list.map(a => (a.id === agentId ? { ...a, herramientas: a.herramientas + 1, ultimaHerramienta: tool } : a)),
        )
      }
    })
    const ran = await next(e)
    if (agentId === undefined) {
      await seguro(() =>
        update($, orq, (o): Orquestador => (o.herramientaActual === tool ? { ...o, estado: 'pensando', herramientaActual: '' } : o)),
      )
    }
    return ran
  })

  // Reglas de modelo: opus planifica, sonnet programa, haiku explora.
  // Solo para agentes integrados y propios (~/.claude/agents, .claude/agents):
  // los de plugins conservan el modelo con que los definió su autor.
  // Un modelo pedido explícitamente se respeta.
  on('agent.spawn', async ($, e, next) => {
    const tipo = e.subagentType || (e.fork ? 'fork' : 'general-purpose')
    let origen: OrigenModelo = 'heredado'
    let entrada = e
    let esDePlugin = tipo.includes(':')
    if (!esDePlugin) {
      await seguro(async () => {
        const lista = await read($, tipos)
        esDePlugin = lista.find(t => t.name === tipo)?.source === 'plugin'
      })
    }
    // forks, teammates, workflows y reanudaciones: el motor no deja cambiar su modelo
    if (e.fork || e.isTeammate || e.workflow || e.resume) {
      origen = 'heredado'
    } else if (e.model !== undefined && e.model !== '') {
      origen = 'pedido'
    } else if (esDePlugin) {
      origen = 'definido'
    } else {
      origen = 'regla'
      entrada = { ...e, model: familiaDeRegla(tipo) }
    }
    const r = await next(entrada)
    // una reanudación vuelve a poner en marcha la tarjeta existente
    if (r.deny === undefined && e.resume) {
      const id = r.agentId ?? e.resume.agentId
      await seguro(async () => {
        await update($, agentes, list =>
          list.map(a => (a.id === id ? { ...a, estado: 'en ejecución' as const, fin: null } : a)),
        )
        await anotar($, tipo, 'reanudado', modeloCorto(r.model), 'agente')
      })
      return r
    }
    if (r.deny === undefined && r.agentId) {
      const id = r.agentId
      await seguro(async () => {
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
              estado: 'en ejecución' as const,
              inicio,
              fin: null,
              herramientas: 0,
              ultimaHerramienta: '',
              segundoPlano: e.background,
            },
          ].slice(-40),
        )
        await update($, invocaciones, m => ({ ...m, [tipo]: (m[tipo] ?? 0) + 1 }))
        const detalle =
          origen === 'regla' ? `regla → ${modeloCorto(r.model)}` : origen === 'pedido' ? `pedido → ${modeloCorto(r.model)}` : origen === 'definido' ? `definido → ${modeloCorto(r.model)}` : modeloCorto(r.model)
        await anotar($, tipo, `lanzado · ${corto(e.description, 28)}`, detalle, origen === 'regla' ? 'regla' : 'agente')
      })
    }
    return r
  })

  on('agent.report', async ($, e, next) => {
    const r = await next(e)
    await seguro(async () => {
      const ahora = await $.clock.now()
      const list = await read($, agentes)
      const previo = list.find(a => a.id === e.agentId)
      const tipo = previo?.tipo ?? e.subagentType
      const duracion = previo ? Math.max(1, Math.round((ahora - previo.inicio) / 1000)) : 0
      await update($, agentes, l =>
        l.map(a => (a.id === e.agentId ? { ...a, estado: estadoDeTarea(e.status), fin: ahora } : a)),
      )
      await update($, entrega, (): Entrega => ({ tipo, descripcion: previo?.descripcion ?? '', estado: e.status, t: ahora, duracion }))
      await anotar(
        $,
        tipo,
        e.status === 'completed' ? 'SubagentHandback' : e.status === 'failed' ? 'falló' : 'detenido',
        `entrega · ${duracion}s`,
        e.status === 'completed' ? 'ok' : 'error',
      )
    })
    return r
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
    const ahora = await $.clock.now()

    if (reloj === null) {
      reloj = $.clock.every(1000, () => {
        void seguro(async () => {
          const lista = await read($, agentes)
          if (lista.some(a => a.estado === 'en ejecución')) $.ui.invalidate('ui.render')
        })
      })
    }

    const boton = (
      <Button key="ver-todos" plain onPress={() => update($, verTodos, v => !v)}>
        {todos ? 'ver solo genéricos e invocados' : `ver los ${ts.length} tipos de agente`}
      </Button>
    )

    // ---------- superficies con SVG: el mapa completo
    if (e.surface !== 'terminal' && 'Svg' in tabla && tabla.Svg) {
      const Svg = tabla.Svg
      const mapa = construirMapa({ o, herrs, ts, inv, ags, adv, reg, ent, todos, ahora })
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
    const totalHerr = Object.values(herrs).reduce((s, n) => s + n, 0)
    const top = Object.entries(herrs).sort((a, b) => b[1] - a[1]).slice(0, 6)
    const corriendo = ags.filter(a => a.estado === 'en ejecución')
    const recientes = ags.filter(a => a.estado !== 'en ejecución').slice(-4).reverse()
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
      const vivo = a.estado === 'en ejecución'
      const c = colorFamilia(familiaDeModelo(a.model))
      const fin = a.estado === 'completed' ? '✓ entregó' : a.estado === 'failed' ? '✗ falló' : '■ detenido'
      const dur = a.fin !== null ? ` · ${Math.max(1, Math.round((a.fin - a.inicio) / 1000))}s` : ''
      return (
        <Text key={`ag-${a.id}`}>
          <Text color={c}>■ </Text>
          <Text bold>{corto(a.tipo, 22)}</Text>
          <Text color={c}>{` ${modeloCorto(a.model)} · ${a.origen}`}</Text>
          <Text dimColor>{vivo ? ` · ${transcurrido(ahora - a.inicio)} · ${a.ultimaHerramienta || 'trabajando'} · ${a.herramientas} herr.` : ` · ${fin}${dur}`}</Text>
        </Text>
      )
    }

    return (
      <Box flexDirection="column">
        <Text bold>{`MAPA DE AGENTES · ${modelo} orquesta · ${totalInv} subagentes`}</Text>
        <Text>
          <Text color={COLOR.opus}>■ opus planifica  </Text>
          <Text color={COLOR.sonnet}>■ sonnet programa  </Text>
          <Text color={COLOR.haiku}>■ haiku explora</Text>
        </Text>
        {seccion('adv', 'ADVISOR', COLOR.adv, `consultas ${adv.consultas}`, [
          <Text key="a" dimColor>{adv.ultima !== null ? `última ${hora(adv.ultima)} · pedida por ${adv.pedidaPor ?? '—'}` : 'sin consultas en esta sesión'}</Text>,
        ])}
        {seccion('orq', 'ORQUESTADOR', COLOR.opus, `esfuerzo ${o.effort || '—'}`, [
          <Text key="o">{`${modelo} · ahora: ${o.estado}${o.herramientaActual ? ` · ${o.herramientaActual}` : ''}`}</Text>,
        ])}
        {seccion('herr', 'HERRAMIENTAS', COLOR.herr, `llamadas ${totalHerr}`, [
          ...top.map(([n, k]) => <Text key={`h-${n}`}>{`${n.padEnd(12)} ×${k} · ${Math.round((k / Math.max(1, totalHerr)) * 100)}%`}</Text>),
        ])}
        {seccion('disp', `DISPONIBLES · ${ts.length}`, COLOR.haiku, `${totalInv} invocaciones`, [
          ...visibles.map(n => (
            <Text key={`t-${n}`}>
              <Text color={colorFamilia(familiaDeRegla(n))}>■ </Text>
              <Text dimColor={!inv[n]}>{`${corto(n, 30)} ×${inv[n] ?? 0}`}</Text>
            </Text>
          )),
          ts.length > 0 ? boton : null,
        ])}
        {seccion('run', `EN EJECUCIÓN · ${corriendo.length}`, COLOR.haiku, corriendo.length > 0 ? 'trabajando' : 'en espera', [
          ...corriendo.map(tarjeta),
          ...recientes.map(tarjeta),
        ])}
        {seccion('vuelta', 'DE VUELTA AL ORQUESTADOR', COLOR.opus, '', [
          <Text key="v">{ent === null ? 'sin entregas aún' : `${hora(ent.t)} · ${ent.tipo} ${ent.estado === 'completed' ? 'entregó' : ent.estado} · ${ent.duracion}s`}</Text>,
        ])}
        {seccion('reg', 'REGISTRO DE SESIÓN', COLOR.dim, '', [
          ...reg.slice(-8).map((r, i) => <Text key={`l-${i}`}>{`${hora(r.t)} ${corto(r.quien, 16).padEnd(16)} ${r.que} · ${r.detalle}`}</Text>),
        ])}
        <Text dimColor>{`subagentes [${corriendo.length}/${totalInv}] · advisor [${adv.consultas > 0 ? 'esperando' : 'sin uso'}] · contexto [${o.contextoPct ?? '—'}%]`}</Text>
      </Box>
    )
  })
}
