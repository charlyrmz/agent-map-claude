import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { On } from 'claude-code'
import type { Agente, Orquestador, ResumenEjecucion } from '../types'
import { agregar, claveEjecucion, clavesDe, empaquetar, leerEjecucion, leerV1, normalizarRuta, partesDeClave, proyectoDeGit, sobrantes } from './historial'
import { COLOR, construirMapa, contexto, lineaRegistro, renglones, transcurrido } from './mapa-svg'
import type { DatosMapa } from './mapa-svg'
import { familiaDeModelo, familiaDeRegla, familiaNoRespetada, familiaPrevista, leerConfig, modeloCorto } from './reglas'
import { TEXTOS, idiomaDeTexto, resolverIdioma } from './textos'

const PANE = {
  plugin: 'mapa-agentes',
  component: 'Pane',
  requestId: 'mapa-agentes',
  props: {
    title: 'Mapa de agentes',
    isFocused: false,
    bodyColumns: 90,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 60 },
    view: {},
  },
} as const

const ENGINE = { plugin: 'engine', tier: 'builtin' } as const

// Con `auto`, el idioma depende del locale de la máquina (en el CI, Linux en inglés): estas
// pruebas fijan el español. Las del inglés y las del modo auto están al final.
const conIdioma = (idioma: 'es' | 'en') =>
  ((nombre: string, a: unknown, b?: unknown) =>
    b === undefined
      ? test(nombre, { options: { idioma } }, a as never)
      : test(nombre, { ...(a as object), options: { idioma, ...(a as { options?: object }).options } }, b as never)) as unknown as typeof test
const prueba = conIdioma('es')

prueba('las reglas asignan la familia por tipo', () => {
  expect(familiaDeRegla('Explore')).toBe('haiku')
  expect(familiaDeRegla('web-fetch')).toBe('haiku')
  expect(familiaDeRegla('ecc:code-explorer')).toBe('haiku')
  expect(familiaDeRegla('Plan')).toBe('opus')
  expect(familiaDeRegla('ecc:architect')).toBe('opus')
  expect(familiaDeRegla('ecc:typescript-reviewer')).toBe('opus')
  expect(familiaDeRegla('general-purpose')).toBe('sonnet')
  expect(familiaDeRegla('ecc:build-error-resolver')).toBe('sonnet')
  expect(familiaDeRegla('explorador')).toBe('haiku')
  expect(familiaDeRegla('revisor')).toBe('opus')
  expect(familiaDeRegla('programador')).toBe('sonnet')
  // agentes globales de ~/.claude/agents
  expect(familiaDeRegla('explorer')).toBe('haiku')
  expect(familiaDeRegla('implementer')).toBe('sonnet')
  expect(familiaDeRegla('reviewer')).toBe('opus')
  // otros separadores
  expect(familiaDeRegla('code_reviewer')).toBe('opus')
  expect(familiaDeRegla('web explorer')).toBe('haiku')
})

prueba('el mapa refleja reglas, herramientas, subagentes y entregas', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  const modelosPedidos: (string | undefined)[] = []
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 84000, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('agent.offer', () => ({ isOffered: true }))
  on('agent.spawn', (_, e) => {
    modelosPedidos.push(e.model)
    const m = e.model === 'haiku' ? 'claude-haiku-5-5' : e.model === 'opus' ? 'claude-opus-5-5' : 'claude-sonnet-5-5'
    return { model: m, agentId: `a${modelosPedidos.length}` }
  })
  on('agent.report', (_, e) => ({ text: e.text }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'pwd' })
  await $.tool.call({ tool: 'Read', file_path: '/a.txt' })
  await $.tool.call({ tool: 'mcp__Claude_Browser__browser_batch', actions: [] } as never)
  await $.agent.offer({ agent: 'Explore', description: 'busca', source: 'built-in', provider: ENGINE })
  await $.agent.offer({ agent: 'reviewer', description: 'revisa', source: 'userSettings', provider: ENGINE })

  const lanzar = (subagentType: string, model?: string) =>
    $.agent.spawn({
      tool_use_id: `t-${subagentType}`,
      prompt: 'tarea',
      description: `Tarea de ${subagentType}`,
      subagentType,
      provider: ENGINE,
      parentModel: 'claude-opus-5-5',
      background: false,
      fork: false,
      ...(model !== undefined ? { model } : {}),
    })
  await lanzar('Explore')
  await lanzar('Plan')
  await lanzar('general-purpose', 'haiku')
  await lanzar('ecc:code-reviewer')

  // regla, regla, pedido explícito respetado, agente de plugin con su propio modelo
  expect(modelosPedidos).toEqual(['haiku', 'opus', 'haiku', undefined])

  const desktop = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const svg = await desktop.find({ type: 'Svg' })
  const fuente = String(svg?.props.source ?? '')
  expect(fuente).toContain('AGENTES EN EJECUCIÓN · 4')
  expect(fuente).toContain('◆ definido')
  expect(fuente).toContain('llamadas 4')
  expect(fuente).toContain('>browser_batch<')
  expect(fuente).not.toContain('mcp__Claude')
  expect(fuente).toContain('contexto 42% de 200k')
  expect(fuente).toContain('✓ regla')
  expect(fuente).toContain('✎ pedido')
  expect(fuente).toContain('id="ct"')
  expect(fuente).toContain('TUS AGENTES')
  expect(fuente).toContain('>reviewer<')
  expect(fuente.length).toBeLessThan(131072)
  await desktop.unmount()

  await $.agent.report({ agentId: 'a1', subagentType: 'Explore', provider: ENGINE, status: 'completed', text: 'listo' })

  const d2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const f2 = String((await d2.find({ type: 'Svg' }))?.props.source ?? '')
  expect(f2).toContain('AGENTES EN EJECUCIÓN · 3')
  expect(f2).toContain('✓ entregó')
  expect(f2).toContain('SubagentHandback')
  await d2.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /EN EJECUCIÓN · 3/ }))?.text).toBeTruthy()
  expect((await term.find({ type: 'Text', text: /llamadas 4/ }))?.text).toBe('llamadas 4')
  await term.unmount()
})

// La app vuelve a montar el SVG cuando cambia su tamaño y el panel parpadea:
// las actualizaciones habituales no deben cambiar el alto del mapa.
prueba('el alto del mapa no cambia con herramientas, agentes ni registro nuevos', () => {
  const o: Orquestador = {
    model: 'claude-opus-5-5', effort: 'high', estado: 'espera', herramientaActual: '',
    contextoPct: 10, contextoTokens: 1000, ventana: 10000, turnos: 1, cwd: 'D:/proyecto',
  }
  const ts = [{ name: 'explorer', description: '', source: 'user' }, { name: 'general-purpose', description: '', source: 'built-in' }]
  const base = {
    o, herrs: {}, ts, inv: {}, ags: [] as Agente[], reg: [], ent: null, todos: false, ahora: 1000, hist: null,
    adv: { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null },
  }
  const agente = (id: string): Agente => ({
    id, tipo: 'explorer', descripcion: 'buscar', model: 'claude-haiku-5-5', origen: 'regla',
    estado: 'ejecutando', inicio: 0, fin: null, herramientas: 0, ultimaHerramienta: '', segundoPlano: false,
  })
  const vacio = construirMapa(base).alto
  const lleno = construirMapa({
    ...base,
    herrs: { Bash: 5, Read: 4, Edit: 3, Grep: 2, Glob: 1, Write: 1, WebSearch: 1 },
    inv: { explorer: 4 },
    ags: [agente('a'), agente('b'), agente('c'), agente('d')],
    reg: Array.from({ length: 12 }, (_, i) => ({ t: i, evento: 'reanudado' as const, agente: 'explorer', modelo: 'claude-haiku-5-5' })),
    hist: {
      sesiones: 9, ejecuciones: 12, llamadas: 900, porSesion: 100, subagentes: 30, fallidos: 2, desde: 0,
      topAgentes: [['explorer', 20], ['reviewer', 6], ['implementer', 4]],
    },
  }).alto
  expect(lleno).toBe(vacio)
})

prueba('renglones reparte en dos, sin partir palabras, y corta lo que sobra', () => {
  // 100 px con letra de 10 → 16 caracteres por renglón
  expect(renglones('buscar atom', 100, 10)).toEqual(['buscar atom'])
  expect(renglones('buscar usos de atom en registro', 100, 10)).toEqual(['buscar usos de', 'atom en registro'])
  expect(renglones('buscar usos de atom en registro y tipos', 100, 10)).toEqual(['buscar usos de', 'atom en registr…'])
  expect(renglones('unapalabralarguísimaquenocabe', 100, 10)).toEqual(['unapalabralarguí', 'simaquenocabe'])
  expect(renglones('  ', 100, 10)).toEqual([])
})

prueba('las tarjetas quedan centradas dentro de su recuadro', () => {
  const agente = (id: string): Agente => ({
    id, tipo: 'Explore', descripcion: 'Buscar usos de "atom" en register.tsx y en los tipos', model: 'claude-haiku-5-5', origen: 'regla',
    estado: 'ejecutando', inicio: 0, fin: null, herramientas: 12, ultimaHerramienta: 'browser_batch', segundoPlano: true,
  })
  const { svg } = construirMapa({
    o: { model: 'claude-opus-5-5', effort: 'high', estado: 'pensando', herramientaActual: '', contextoPct: 10, contextoTokens: 1, ventana: 10, turnos: 1, cwd: 'D:/p' },
    herrs: {}, ts: [], inv: {}, ags: ['a', 'b', 'c', 'd'].map(agente), reg: [], ent: null, todos: false, ahora: 1000, hist: null,
    adv: { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null },
  })
  const cajas = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="4"/g)]
    .map(m => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) }))
  const tarjetas = cajas.filter(c => c.h === 109)
  expect(tarjetas.length).toBe(4)
  const y0 = tarjetas[0]?.y ?? 0
  // el recuadro que las contiene: el que empieza 28 px arriba
  const marco = cajas.find(c => c.y === y0 - 28)
  if (marco === undefined) throw new Error('no se encontró el recuadro de agentes en ejecución')
  const fila = tarjetas.filter(c => c.y === y0)
  const izquierda = Math.min(...fila.map(c => c.x)) - marco.x
  const derecha = marco.x + marco.w - Math.max(...fila.map(c => c.x + c.w))
  expect(izquierda).toBe(8)
  expect(derecha).toBe(8)
  for (const c of tarjetas) expect(c.y + c.h).toBeLessThan(marco.y + marco.h)
  // el conteo no se corta aunque la herramienta tenga un nombre largo
  expect(svg).toContain('>12 herr.<')
})

prueba('"de vuelta al orquestador" titila solo mientras atiende una entrega', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('agent.report', (_, e) => ({ text: e.text }))
  const titila = async () => {
    const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
    await panel.unmount()
    return fuente.includes('id="revisando"')
  }
  const entregar = () => $.agent.report({ agentId: 'a1', subagentType: 'Explore', provider: ENGINE, status: 'completed', text: 'listo' })
  const terminarTurno = (turnId: string) => $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId, reason: 'answer' })

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: 'hola' } as never)
  await $.agent.spawn({
    tool_use_id: 't-1', prompt: 'tarea', description: 'buscar', subagentType: 'Explore',
    provider: ENGINE, parentModel: 'claude-opus-5-5', background: true, fork: false,
  })
  expect(await titila()).toBe(false)
  await entregar()
  expect(await titila()).toBe(true)
  // sigue con otra herramienta: ya la atendió
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(await titila()).toBe(false)

  // una entrega atendida al cerrar el turno no vuelve a titilar en el siguiente
  await entregar()
  await terminarTurno('t1')
  expect(await titila()).toBe(false)
  await $.turn.start({ turnId: 't2', text: 'sigue' } as never)
  expect(await titila()).toBe(false)
})

prueba('transcurrido muestra segundos y luego minutos', () => {
  expect(transcurrido(0)).toBe('0s')
  expect(transcurrido(42_900)).toBe('42s')
  expect(transcurrido(75_000)).toBe('1m 15s')
  expect(transcurrido(-5)).toBe('0s')
})

// El reloj del panel redibuja cada segundo mientras hay agentes en ejecución:
// con el reloj simulado, el tiempo de la tarjeta avanza sin ningún otro evento.
prueba('el tiempo de un agente en ejecución avanza solo', async ($, on) => {
  const reloj = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({
    tool_use_id: 't-1', prompt: 'tarea', description: 'buscar', subagentType: 'explorer',
    provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
  })

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const fuente = async () => String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
  expect(await fuente()).toContain(' · 0s<')
  await reloj.advance(42_000)
  expect(await fuente()).toContain(' · 42s<')
  await reloj.advance(33_000)
  expect(await fuente()).toContain(' · 1m 15s<')
  // las animaciones retoman su fase en lugar de reiniciarse
  expect(await fuente()).toMatch(/dur="1\.6s" begin="-\d+\.\d\ds"/)
  await panel.unmount()
})

// ---------------------------------------------------------------- historial
const resumen = (sesion: string, fin: number, extra: Partial<ResumenEjecucion> = {}): ResumenEjecucion => ({
  sesion, inicio: fin - 100, fin, modelo: 'claude-opus-5-5',
  herramientas: { Bash: 2 }, agentes: { explorer: 1 }, fallidos: 0, advisor: 0, ...extra,
})

/** El store como el JSON del plugin, a la vista de la prueba, y el git de cada carpeta. */
const conStore = (on: On, store: Record<string, unknown>, git: Record<string, string> = {}, borra = true) => {
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => ((store[e.key] = JSON.parse(JSON.stringify(e.value))), { value: undefined }))
  on('store.delete', (_, e) => (borra ? (delete store[e.key], { value: undefined }) : { deny: 'sin permiso' }))
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('process.run', (_, e) => {
    const comun = git[normalizarRuta(e.init?.cwd ?? '')]
    return { value: { exitCode: comun === undefined ? 128 : 0, stdout: comun === undefined ? '' : `${comun}\n`, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
}

prueba('historial: rutas, claves, validación, retención y agregados', () => {
  expect(normalizarRuta('D:\\Workspace\\Proyecto\\')).toBe('d:/workspace/proyecto')
  expect(normalizarRuta('/home/Carlos/x/')).toBe('/home/Carlos/x')

  // el proyecto es el repositorio; un submódulo o un bare conservan su propia carpeta
  expect(proyectoDeGit('D:/Workspace/Proyecto/.git\n')).toBe('d:/workspace/proyecto')
  expect(proyectoDeGit('/x/super/.git/modules/sub\n')).toBe('/x/super/.git/modules/sub')
  expect(proyectoDeGit('\n')).toBe(null)

  // una ruta de Linux puede llevar "|" sin confundirse con otra
  const rara = claveEjecucion('/a|b', 's1:7')
  expect(partesDeClave(rara)).toEqual({ proyecto: '/a|b', inicio: 7 })
  expect(clavesDe([rara, claveEjecucion('/a', 's2:8'), 'otra'], '/a')).toEqual(['ejec:/a|s2:8'])

  // otra versión, basura o una forma incompleta cuentan como si no existiera
  expect(leerEjecucion(empaquetar(resumen('s1', 10)))).toEqual(resumen('s1', 10))
  for (const malo of [undefined, 'basura', { v: 99, resumen: resumen('s1', 10) }, { v: 2, resumen: { sesion: 's2' } }, { v: 2, resumen: { ...resumen('s3', 1), fin: 'ayer' } }])
    expect(leerEjecucion(malo)).toBe(null)
  expect(leerV1({ v: 1, ejecuciones: { ok: resumen('s1', 10), malo: { sesion: 's2' } } }).map(([id]) => id)).toEqual(['ok'])
  expect(leerV1({ v: 99, ejecuciones: {} })).toEqual([])

  // una reanudación (misma sesión, otra ejecución) suma; las sesiones se cuentan distintas
  const a = agregar([
    resumen('s1', 20, { herramientas: { Bash: 5 } }),
    resumen('s1', 600, { herramientas: { Read: 3 }, agentes: { reviewer: 2 } }),
    resumen('s2', 1000, { fallidos: 1 }),
  ])
  expect(a.sesiones).toBe(2)
  expect(a.ejecuciones).toBe(3)
  expect(a.llamadas).toBe(5 + 3 + 2)
  expect(a.porSesion).toBe(5)
  expect(a.subagentes).toBe(4)
  expect(a.fallidos).toBe(1)
  expect(a.topAgentes[0]).toEqual(['explorer', 2])
  // un nombre que existe en Object.prototype se cuenta como cualquier otro
  expect(agregar([resumen('s', 1, { agentes: { constructor: 2 } })]).topAgentes).toEqual([['constructor', 2]])

  // retención: sobran las ejecuciones más viejas y los proyectos sin abrir hace más tiempo
  const k = (p: string, i: number) => claveEjecucion(p, `s:${i}`)
  expect(sobrantes([k('/a', 1), k('/a', 3), k('/a', 2)], k('/a', 3), 2)).toEqual([k('/a', 1)])
  expect(sobrantes([k('/a', 1), k('/b', 3), k('/c', 2), 'otra'], k('/b', 3), 5, 2)).toEqual([k('/a', 1)])
  // la propia nunca sobra, aunque la sesión lleve abierta más que las demás
  expect(sobrantes([k('/a', 1), k('/a', 3), k('/a', 2)], k('/a', 1), 2)).toEqual([k('/a', 2)])
})

// De punta a punta: carga lo guardado en sesiones anteriores, guarda la ejecución al
// terminar cada turno sin duplicarla y el panel muestra los totales del proyecto.
prueba('el historial se carga, se guarda por turno y se dibuja', async ($, on) => {
  const P = 'd:/workspace/proyecto'
  // lo que dejó la v1: una clave por carpeta (la del proyecto y la de un worktree) y el índice
  const previo = resumen('s0', 50, { herramientas: { Read: 10 }, agentes: { explorer: 2 } })
  const enWorktree = resumen('w0', 40, { herramientas: { Read: 1 }, agentes: {} })
  const ajeno = resumen('z0', 30)
  const store: Record<string, unknown> = {
    [`historial:${P}`]: { v: 1, ejecuciones: { 's0:0': previo } },
    'historial:d:/otra/rama': { v: 1, ejecuciones: { 'w0:0': enWorktree } },
    'historial:d:/ajeno': { v: 1, ejecuciones: { 'z0:0': ajeno } },
    'historial-indice': { [`historial:${P}`]: 50 },
  }
  const ejec = (id: string) => leerEjecucion(store[claveEjecucion(P, id)])
  // la sesión se abre en una subcarpeta; el worktree comparte el .git
  conStore(on, store, { [P]: 'D:/workspace/Proyecto/.git', [`${P}/src`]: 'D:/workspace/Proyecto/.git', 'd:/otra/rama': 'D:/workspace/Proyecto/.git' })
  const reloj = mock.clock(on, { now: 1_000_000 })
  let sesionId = 's1'
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: sesionId }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: '' }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('agent.report', (_, e) => ({ text: e.text }))

  await $.session.start({ cwd: 'D:\\workspace\\proyecto\\src', surface: 'desktop', isInteractive: true })
  // la v1 se migra al abrir: el worktree suma al repositorio y lo ajeno queda aparte
  expect(Object.keys(store).sort()).toEqual([claveEjecucion('d:/ajeno', 'z0:0'), claveEjecucion(P, 's0:0'), claveEjecucion(P, 'w0:0')])
  expect(ejec('s0:0')).toEqual(previo)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'pwd' })
  const turno = { answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' as const }
  await $.turn.complete(turno)
  await $.turn.complete({ ...turno, turnId: 't2' })

  expect(clavesDe(Object.keys(store), P).length).toBe(3)
  expect(ejec('s1:1000000')?.herramientas).toEqual({ Bash: 2 })

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
  expect(fuente).toContain('HISTORIAL · proyecto')
  expect(fuente).toContain('sesiones 3')
  expect(fuente).toContain('llamadas (orq.) 13')
  expect(fuente).toContain('>explorer<')
  await panel.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /13 llamadas del orquestador · 4\/sesión/ }))?.text).toBeTruthy()
  await term.unmount()

  // un agente que falla se cuenta; dos guardados a la vez (entrega y fin de turno) no se pisan
  await $.agent.spawn({
    tool_use_id: 't-1', prompt: 'tarea', description: 'buscar', subagentType: 'explorer',
    provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
  })
  await Promise.all([
    $.agent.report({ agentId: 'a1', subagentType: 'explorer', provider: ENGINE, status: 'failed', text: 'x' }),
    $.turn.complete({ ...turno, turnId: 't3' }),
  ])
  const tras = ejec('s1:1000000')
  expect(tras?.fallidos).toBe(1)
  expect(tras?.agentes).toEqual({ explorer: 1 })

  // /clear: el proceso sigue con otra sesión y lo que siga es otra ejecución, sin sumarse
  sesionId = 's2'
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } })
  await reloj.advance(5000)
  await $.tool.call({ tool: 'Read', file_path: '/b.txt' })
  await $.turn.complete({ ...turno, turnId: 't4' })
  expect(clavesDe(Object.keys(store), P).length).toBe(4)
  expect(ejec('s1:1000000')?.herramientas).toEqual({ Bash: 2 })
  expect(ejec('s2:1005000')?.herramientas).toEqual({ Read: 1 })
  expect(ejec('s2:1005000')?.fallidos).toBe(0)

  // una ventana con la versión anterior vuelve a escribir en la v1: entra lo más nuevo, no lo viejo
  store[`historial:${P}`] = { v: 1, ejecuciones: { 's0:0': { ...previo, fin: 60, fallidos: 3 }, 'w0:0': { ...enWorktree, fin: 1, fallidos: 9 } } }
  await $.turn.complete({ ...turno, turnId: 't5' })
  expect(ejec('s0:0')?.fallidos).toBe(3)
  expect(ejec('w0:0')?.fallidos).toBe(0)
  expect(store[`historial:${P}`]).toBe(undefined)
})

// Desde Claude Code 2.1.334 un mod puede recibir `session.start` dos veces en la misma
// sesión: ni los contadores ni la ejecución deben empezar de nuevo, aunque el motor
// rechace registrar otra vez el comando.
prueba('un segundo session.start no reinicia ni duplica nada', async ($, on) => {
  const store: Record<string, unknown> = {}
  conStore(on, store)
  const reloj = mock.clock(on, { now: 1_000_000 })
  let registros = 0
  on('command.register', () => {
    registros += 1
    if (registros > 1) throw new Error('comando ya registrado')
    return { value: { command: 'mapa-agentes' } }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: '' }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))

  const inicio = { cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true } as const
  await $.session.start(inicio)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.agent.spawn({
    tool_use_id: 't-1', prompt: 'tarea', description: 'buscar', subagentType: 'explorer',
    provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
  })
  await reloj.advance(5000)
  await $.session.start(inicio)
  expect(registros).toBe(1)
  await $.tool.call({ tool: 'Bash', command: 'pwd' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })

  // sin git (exitCode 128) el proyecto es la carpeta
  const clave = claveEjecucion('d:/workspace/proyecto', 's1:1000000')
  expect(Object.keys(store)).toEqual([clave])
  expect(leerEjecucion(store[clave])?.herramientas).toEqual({ Bash: 2 })
  expect(leerEjecucion(store[clave])?.agentes).toEqual({ explorer: 1 })

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await panel.find({ type: 'Svg' }))?.props.source ?? '')).toContain('AGENTES EN EJECUCIÓN · 1')
  await panel.unmount()
})

// Visto en una sesión real: un subagente llamó al advisor, la respuesta terminó sin el
// resultado (sin `endedAt`) y lo llamó de nuevo; hubo una consulta y el mapa contó dos.
// Además el paso llega cuando la consulta ya terminó: el orquestador puede estar ya
// ejecutando otra herramienta, y el mapa no debe decir que sigue consultando.
prueba('el advisor cuenta solo consultas con respuesta y no tapa lo que hace el orquestador', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-sonnet-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  let terminar = () => {}
  const pendiente = new Promise<void>(resolve => { terminar = resolve })
  on('tool.call', async () => {
    await pendiente
    return { result: {} }
  })
  const sinRespuesta = { id: 'a', name: 'advisor', input: {}, startedAt: 900_000 }
  const conRespuesta = { id: 'b', name: 'advisor', input: {}, startedAt: 940_000, endedAt: 960_000 }
  let usos: (typeof sinRespuesta | typeof conRespuesta)[] = []
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], serverToolUses: usos, stopReason: 'tool_use' as const, usage: null }
  })
  const paso = async (index: number, u: typeof usos, agentId?: string) => {
    usos = u
    const base = { turnId: 't1', index, model: 'claude-sonnet-5-5', messageCount: 1 }
    for await (const _ of $.turn.step(agentId === undefined ? base : { ...base, agentId })) { /* sin trozos */ }
  }
  const dibujo = async () => {
    const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
    await panel.unmount()
    return fuente
  }

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: 'hola' } as never)

  await paso(0, [sinRespuesta], 'sub1')
  const antes = await dibujo()
  expect(antes).toContain('consultas 0')
  expect(antes).not.toContain('consultado')

  const herramienta = $.tool.call({ tool: 'Bash', command: 'ls' })
  await paso(1, [conRespuesta])
  const durante = await dibujo()
  expect(durante).toContain('consultas 1')
  expect(durante).toContain('pedida por principal')
  expect(durante).toContain('consultado en este turno')
  expect(durante).toContain('ahora: usando Bash…')
  expect(durante).not.toContain('consulta al advisor…')

  terminar()
  await herramienta
})

// La app de escritorio usa el SDK: `session.start` llega igual que con `claude -p` (sin
// superficie y con isInteractive false), y la app se conecta después. Filtrar por
// isInteractive dejó sin guardar todas las sesiones de escritorio.
prueba('-p no se guarda en el historial; la app de escritorio sí', async ($, on) => {
  const store: Record<string, unknown> = {}
  conStore(on, store)
  let superficies: 'desktop'[] = []
  on('session.surfaces', () => ({ value: superficies }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  mock.clock(on, { now: 5 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 'p1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: null, isInteractive: false })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(Object.keys(store)).toEqual([])

  superficies = ['desktop']
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
  const clave = claveEjecucion('d:/workspace/proyecto', 'p1:5')
  expect(leerEjecucion(store[clave])?.herramientas).toEqual({ Bash: 1 })

  // al cerrar, la app ya se fue: el último guardado no se pierde
  superficies = []
  await $.tool.call({ tool: 'Bash', command: 'pwd' })
  await $.session.end({ reason: 'other', sessionId: 'p1', resume: { id: 'p1' } })
  expect(leerEjecucion(store[clave])?.herramientas).toEqual({ Bash: 2 })
})

// Un fallo interno no debe romper la sesión, pero tampoco quedarse callado: así pasaron dos
// versiones sin guardar el historial en la app de escritorio.
prueba('un fallo al guardar se ve en el panel y no rompe el turno', async ($, on) => {
  const store: Record<string, unknown> = {}
  let lleno = true
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => {
    if (lleno) return { deny: 'store over 4 MiB' }
    store[e.key] = e.value
    return { value: undefined }
  })
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  const reloj = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'fin' }))
  const fuente = async () => {
    const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const svg = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
    await panel.unmount()
    return svg
  }
  const turno = async (turnId: string) => {
    await $.turn.start({ turnId, text: 'hola' } as never)
    return $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId, reason: 'answer' })
  }

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  // abrir la sesión no deja errores en el registro
  expect(await fuente()).not.toContain('error ·')
  expect(await fuente()).toContain('sesión sin guardar aún')

  await turno('t1')
  await turno('t2')
  const mal = await fuente()
  expect(mal).toContain('✗ no se guardó')
  expect(mal).toContain('store over 4 MiB')
  // el mismo fallo en cada turno se anota una sola vez, para no llenar el registro
  expect(mal.split('error · guardar historial').length - 1).toBe(1)
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /no se guardó/ }))?.text).toBeTruthy()
  await term.unmount()

  // cuando el almacén vuelve a aceptar, el panel lo dice
  lleno = false
  await reloj.advance(5000)
  await turno('t3')
  const bien = await fuente()
  expect(bien).not.toContain('✗ no se guardó')
  expect(bien).toMatch(/>guardado \d\d:\d\d:\d\d</)
})

prueba('si la migración falla, la sesión se guarda igual', async ($, on) => {
  const store: Record<string, unknown> = { 'historial:d:/x': { v: 1, ejecuciones: {} } }
  conStore(on, store, {}, false)
  mock.clock(on, { now: 7 })
  on('session.id', () => ({ value: 's1' }))
  on('session.cwd', () => ({ value: 'D:/workspace/proyecto' }))
  on('turn.complete', () => ({ text: '' }))
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(leerEjecucion(store[claveEjecucion('d:/workspace/proyecto', 's1:7')])?.sesion).toBe('s1')
})

prueba('el contexto dice de cuánto es el porcentaje', () => {
  expect(contexto(22, 1_000_000)).toBe('22% de 1M')
  expect(contexto(50, 400_000)).toBe('50% de 400k')
  expect(contexto(50, 1_048_576)).toBe('50% de 1M')
  // sin la ventana, solo el porcentaje; sin medición, nada
  expect(contexto(22, null)).toBe('22%')
  expect(contexto(null, 1_000_000)).toBe('—')
})

// El motor no lanza `agent.report` para un teammate: sus entregas son el fin de cada turno.
prueba('la tarjeta de un teammate se cierra en cada turno y se reabre con el siguiente', async ($, on) => {
  conStore(on, {})
  const reloj = mock.clock(on, { now: 1_000_000 })
  on('session.id', () => ({ value: 's1' }))
  on('session.cwd', () => ({ value: 'D:/workspace/proyecto' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'hola' }))
  on('agent.spawn', (_, e) => ({ model: 'claude-sonnet-5-5', agentId: e.description }))
  const fuente = async () => {
    const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const svg = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
    await panel.unmount()
    return svg
  }
  const lanzar = (description: string, extra: object) =>
    $.agent.spawn({ subagentType: 'general-purpose', description, prompt: 'x', tools: [], background: true, ...extra } as never)
  const termina = (agentId: string, reason: string) =>
    $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: `t-${agentId}`, agentId, reason } as never)

  await lanzar('equipo', { isTeammate: true })
  await lanzar('suelto', {})
  expect(await fuente()).toContain('AGENTES EN EJECUCIÓN · 2')

  await reloj.advance(5000)
  await termina('equipo', 'answer')
  // un subagente también termina turnos, pero su entrega la anuncia `agent.report`
  await termina('suelto', 'answer')
  const entregado = await fuente()
  expect(entregado).toContain('AGENTES EN EJECUCIÓN · 1')
  expect(entregado).toContain('✓ entregó 5s')
  expect(entregado).toContain('general-purpose entregó · 5s')

  // espera 60 s y recibe otro mensaje: el tiempo es el de este turno, no desde que nació
  await reloj.advance(60_000)
  await $.turn.start({ turnId: 't2', text: 'otra cosa', agentId: 'equipo' } as never)
  expect(await fuente()).toContain('AGENTES EN EJECUCIÓN · 2')
  await reloj.advance(3000)
  await termina('equipo', 'error')
  const fallido = await fuente()
  expect(fallido).toContain('AGENTES EN EJECUCIÓN · 1')
  expect(fallido).toContain('✗ falló 3s')
})

// ---------------------------------------------------------------- reglas desde /config
prueba('leerConfig valida las opciones y familiaPrevista respeta la prioridad', () => {
  const cfg = leerConfig({
    asignaciones: ['Implementer=HAIKU', 'ecc:code-reviewer = sonnet, reviewer=haiku', 'explorer=gpt', 'sin-igual', ''],
    familia_por_defecto: 'opus',
  })
  expect(cfg.activas).toBe(true)
  expect(cfg.porDefecto).toBe('opus')
  expect({ ...cfg.asignaciones }).toEqual({ implementer: 'haiku', 'ecc:code-reviewer': 'sonnet', reviewer: 'haiku' })
  expect(cfg.invalidas).toEqual(['explorer=gpt', 'sin-igual'])

  // asignación > patrón > por defecto
  expect(familiaPrevista('reviewer', cfg)).toEqual({ familia: 'haiku', deAjuste: true })
  expect(familiaPrevista('Plan', cfg)).toEqual({ familia: 'opus', deAjuste: false })
  expect(familiaPrevista('Explore', cfg)).toEqual({ familia: 'haiku', deAjuste: false })
  expect(familiaPrevista('general-purpose', cfg)).toEqual({ familia: 'opus', deAjuste: false })
  expect(familiaPrevista('constructor', cfg).deAjuste).toBe(false)

  // sin opciones o con valores fuera de lugar: las reglas de fábrica
  expect(leerConfig({})).toEqual({ activas: true, asignaciones: {}, porDefecto: 'sonnet', invalidas: [] })
  expect(leerConfig({ familia_por_defecto: 'gpt', reglas_activas: false })).toMatchObject({ activas: false, porDefecto: 'sonnet' })
})

prueba(
  'las asignaciones de /config eligen el modelo, también para agentes de plugins',
  { options: { asignaciones: 'implementer=haiku, ecc:code-reviewer=sonnet, explorer=gpt', familia_por_defecto: 'opus' } },
  async ($, on) => {
    const pedidos: (string | undefined)[] = []
    mock.clock(on, { now: 1_000_000 })
    on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('session.model', () => ({ value: 'claude-opus-5-5' }))
    on('session.id', () => ({ value: 's1' }))
    on('agent.list', () => ({ value: [] }))
    on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('agent.spawn', (_, e) => {
      pedidos.push(e.model)
      return { model: `claude-${e.model ?? 'sonnet'}-5-5`, agentId: `a${pedidos.length}` }
    })

    await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
    const lanzar = (subagentType: string, model?: string) =>
      $.agent.spawn({
        tool_use_id: `t-${subagentType}`, prompt: 'tarea', description: `Tarea de ${subagentType}`, subagentType,
        provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
        ...(model !== undefined ? { model } : {}),
      })
    await lanzar('implementer')
    await lanzar('ecc:code-reviewer')
    await lanzar('general-purpose')
    await lanzar('Explore')
    await lanzar('implementer', 'opus')

    // asignación, asignación en plugin, por defecto (opus), patrón, pedido explícito respetado
    expect(pedidos).toEqual(['haiku', 'sonnet', 'opus', 'haiku', 'opus'])

    const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
    expect(fuente).toContain('⚙ ajuste')
    // la asignación mal escrita se avisa en el panel, no se aplica
    expect(fuente).toContain('⚙ asignación ignorada: explorer=gpt')
    await panel.unmount()
    const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
    expect((await term.find({ type: 'Text', text: /asignación ignorada: explorer=gpt/ }))?.text).toBeTruthy()
    await term.unmount()
  },
)

prueba('con las reglas apagadas no se toca ningún modelo', { options: { reglas_activas: false, asignaciones: 'explorer=opus' } }, async ($, on) => {
  const pedidos: (string | undefined)[] = []
  mock.clock(on, { now: 1 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => (pedidos.push(e.model), { model: 'claude-opus-5-5', agentId: `a${pedidos.length}` }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  for (const subagentType of ['Explore', 'explorer']) {
    await $.agent.spawn({
      tool_use_id: `t-${subagentType}`, prompt: 'tarea', description: 'x', subagentType,
      provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
    })
  }
  expect(pedidos).toEqual([undefined, undefined])
  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await panel.find({ type: 'Svg' }))?.props.source ?? '')).toContain('reglas apagadas')
  await panel.unmount()
})

prueba('familiaNoRespetada solo afirma cuando ambas familias son conocidas', () => {
  expect(familiaNoRespetada('opus', 'claude-haiku-5-5')).toBe(true)
  expect(familiaNoRespetada('opus', 'claude-opus-5-5[1m]')).toBe(false)
  expect(familiaNoRespetada('claude-sonnet-5-5', 'claude-sonnet-4-6')).toBe(false)
  expect(familiaNoRespetada('inherit', 'claude-haiku-5-5')).toBe(false)
  expect(familiaNoRespetada('', 'claude-haiku-5-5')).toBe(false)
  expect(familiaNoRespetada('opus', 'gpt-x')).toBe(false)
  expect(familiaNoRespetada('fable', 'claude-opus-5-5')).toBe(true)
  expect(familiaNoRespetada('fable', 'claude-fable-5-2')).toBe(false)
})

// Fable es una familia conocida, pero ningún patrón la elige: cuesta el doble que Opus y
// solo se usa si se pide, se asigna o se elige como familia por defecto.
prueba('fable se puede asignar y se dibuja, pero ninguna regla de fábrica lo elige', { options: { asignaciones: 'reviewer=fable' } }, async ($, on) => {
  expect(familiaDeModelo('claude-fable-5-2[1m]')).toBe('fable')
  expect(leerConfig({ familia_por_defecto: 'fable' }).porDefecto).toBe('fable')
  expect(leerConfig({ asignaciones: 'reviewer=Fable' }).invalidas).toEqual([])
  for (const tipo of ['Plan', 'reviewer', 'architect', 'Explore', 'general-purpose']) expect(familiaDeRegla(tipo)).not.toBe('fable')

  const pedidos: (string | undefined)[] = []
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-fable-5-2' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // el primero respeta lo pedido; el segundo sale en otra familia
  on('agent.spawn', (_, e) => (pedidos.push(e.model), { model: pedidos.length === 1 ? 'claude-fable-5-2' : 'claude-opus-5-5', agentId: `a${pedidos.length}` }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  for (const id of ['t1', 't2']) {
    await $.agent.spawn({
      tool_use_id: id, prompt: 'tarea', description: 'x', subagentType: 'reviewer',
      provider: ENGINE, parentModel: 'claude-fable-5-2', background: false, fork: false,
    })
  }
  expect(pedidos).toEqual(['fable', 'fable'])

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
  // el orquestador Fable lleva su color, no el de Opus
  expect(fuente).toContain(`<tspan fill="${COLOR.fable}">FABLE 5.2 ORQUESTA</tspan>`)
  expect(fuente).toContain('--model fable')
  expect(fuente).toContain('⚙ ajuste')
  expect(fuente).toContain('ajuste fable · salió Opus 5.5')
  await panel.unmount()
})

// Con CLAUDE_CODE_SUBAGENT_MODEL_FORCE el motor descarta el modelo de la llamada (también
// el que pone el mod) y usa el de la variable: aquí, un motor que siempre da Haiku.
prueba('si sale otra familia que la pedida, la tarjeta dice forzado', { options: { asignaciones: 'implementer=opus' } }, async ($, on) => {
  const pedidos: (string | undefined)[] = []
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => (pedidos.push(e.model), { model: 'claude-haiku-5-5', agentId: `a${pedidos.length}` }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  const lanzar = (subagentType: string, model?: string) =>
    $.agent.spawn({
      tool_use_id: `t-${subagentType}-${model ?? ''}`, prompt: 'tarea', description: `Tarea de ${subagentType}`, subagentType,
      provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false,
      ...(model !== undefined ? { model } : {}),
    })
  await lanzar('Plan') // regla opus → haiku: forzado
  await lanzar('Explore') // regla haiku → haiku: respetada
  await lanzar('general-purpose', 'opus') // pedido opus → haiku: forzado
  await lanzar('general-purpose', 'inherit') // no hay familia que comparar: pedido
  await lanzar('ecc:code-reviewer') // de plugin, sin familia pedida: definido
  await lanzar('implementer') // ajuste opus → haiku: forzado

  expect(pedidos).toEqual(['opus', 'haiku', 'opus', 'inherit', undefined, 'opus'])

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
  expect(fuente.match(/⛓ forzado/g)?.length).toBe(3)
  expect(fuente).toContain('✓ regla')
  expect(fuente).toContain('✎ pedido')
  expect(fuente).toContain('◆ definido')
  expect(fuente).toContain('regla opus · salió Haiku 5.5')
  expect(fuente).toContain('pedido opus · salió Haiku 5.5')
  expect(fuente).toContain('ajuste opus · salió Haiku 5.5')
  await panel.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /Haiku 5\.5 · forzado/ }))?.text).toBeTruthy()
  await term.unmount()
})

// Los tipos de la API: a un agente de workflow "a rewrite of its prompt and model applies";
// un teammate resuelve su modelo como cualquier subagente; un fork ignora `model`.
prueba('las reglas se aplican a workflows y teammates, no a forks', async ($, on) => {
  const pedidos: (string | undefined)[] = []
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => (pedidos.push(e.model), { model: `claude-${e.model ?? 'opus'}-5-5`, agentId: `a${pedidos.length}` }))

  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  const base = { prompt: 'tarea', description: 'x', provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false }
  await $.agent.spawn({ ...base, tool_use_id: 't-wf', subagentType: 'Explore', workflow: { runId: 'wf_1', agentIndex: 1 } })
  await $.agent.spawn({ ...base, tool_use_id: 't-tm', subagentType: 'implementer', isTeammate: true, background: true })
  await $.agent.spawn({ ...base, tool_use_id: 't-fk', subagentType: 'Explore', fork: true })

  // workflow → regla haiku; teammate → regla sonnet; fork → sin tocar
  expect(pedidos).toEqual(['haiku', 'sonnet', undefined])

  const panel = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const fuente = String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
  expect(fuente.match(/✓ regla/g)?.length).toBe(2)
  await panel.unmount()
})

// La 0.3.0 guarda estados como códigos y el registro como eventos. Lo que dejó en el estado
// una 0.2.x (otra etiqueta `shape`) se descarta al recargar, sin romper el dibujo; el
// historial en `$.store` (solo conteos) se sigue leyendo igual.
prueba('lo que guardó la 0.2 se descarta sin romper el panel y el historial sigue', async ($, on) => {
  // tal como los guardó la 0.2.4, con su etiqueta; hasta que el mod escriba la clave
  const viejos: Record<string, unknown> = {
    orq: { shape: 'orq-2', value: { model: 'claude-opus-5-5', effort: 'high', estado: 'en espera', herramientaActual: '', contextoPct: 5, contextoTokens: 1, ventana: 10, turnos: 3, cwd: 'D:/p' } },
    agentes: { shape: 'agentes-2', value: [{ id: 'v1', tipo: 'explorer', descripcion: 'viejo', model: 'claude-haiku-5-5', origen: 'regla', estado: 'en ejecución', inicio: 0, fin: null, herramientas: 0, ultimaHerramienta: '', segundoPlano: false }] },
    registro: { shape: 'reg-2', value: [{ t: 1, quien: 'explorer', que: 'lanzado · viejo', detalle: 'regla → Haiku 5.5', tono: 'regla' }] },
  }
  on('state.get', (_, e, next) => (Object.hasOwn(viejos, e.key) ? { value: { value: viejos[e.key], version: 1 } } : next(e)) as never)
  on('state.set', (_, e, next) => {
    delete viejos[e.key]
    return next(e)
  })

  const resumen: ResumenEjecucion = { sesion: 's0', inicio: 1, fin: 2, modelo: 'claude-opus-5-5', herramientas: { Bash: 7 }, agentes: { explorer: 2 }, fallidos: 0, advisor: 0 }
  const store: Record<string, unknown> = { [claveEjecucion('d:/workspace/proyecto', 's0:1')]: empaquetar(resumen) }
  conStore(on, store)
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'terminal'] as const) {
    const panel = await $.ui.mount({ ...PANE, surface })
    const texto =
      surface === 'desktop'
        ? String((await panel.find({ type: 'Svg' }))?.props.source ?? '')
        : (await panel.findAll({ type: 'Text' })).map(x => x.text).join('\n')
    await panel.unmount()
    expect(texto).not.toContain('viejo')
    expect(texto).toContain(surface === 'desktop' ? 'AGENTES EN EJECUCIÓN · 0' : 'EN EJECUCIÓN · 0')
    expect(texto).toContain('ahora: en espera')
    expect(texto).toContain(surface === 'desktop' ? 'llamadas (orq.) 7' : '7 llamadas del orquestador')
  }
})

// ---------------------------------------------------------------- idiomas
const ingles = conIdioma('en')

prueba('el idioma: la opción manda; con auto, el ajuste language y luego el sistema', () => {
  expect(idiomaDeTexto('spanish')).toBe('es')
  expect(idiomaDeTexto('Español')).toBe('es')
  expect(idiomaDeTexto('es-MX')).toBe('es')
  expect(idiomaDeTexto('es')).toBe('es')
  // el ajuste es texto libre: el español puede venir en cualquier parte
  expect(idiomaDeTexto('Mexican Spanish')).toBe('es')
  expect(idiomaDeTexto('Latin American Spanish')).toBe('es')
  expect(idiomaDeTexto('responde en español')).toBe('es')
  expect(idiomaDeTexto('castellano')).toBe('es')
  expect(idiomaDeTexto('english')).toBe('en')
  expect(idiomaDeTexto('esperanto')).toBe('en')
  expect(idiomaDeTexto('Spanglish')).toBe('en')
  expect(idiomaDeTexto('en-US')).toBe('en')
  // otro idioma (o "estonian", que empieza con "es"): el único otro que hay es el inglés
  expect(idiomaDeTexto('japanese')).toBe('en')
  expect(idiomaDeTexto('estonian')).toBe('en')
  expect(idiomaDeTexto('')).toBe(null)
  expect(idiomaDeTexto(undefined)).toBe(null)

  expect(resolverIdioma('en', 'spanish', 'es-MX')).toBe('en')
  expect(resolverIdioma('es', 'english', 'en-US')).toBe('es')
  expect(resolverIdioma('auto', 'spanish', 'en-US')).toBe('es')
  expect(resolverIdioma('auto', undefined, 'es-MX')).toBe('es')
  expect(resolverIdioma('auto', undefined, 'fr-FR')).toBe('en')
  expect(resolverIdioma('auto', undefined, undefined)).toBe('en')
  // un valor guardado que ya no es opción se trata como auto
  expect(resolverIdioma('pt', undefined, 'es-ES')).toBe('es')
})

prueba('el registro guarda qué pasó y se dice en cada idioma', () => {
  const lanzado = { t: 1, evento: 'lanzado', agente: 'implementer', descripcion: 'Implementar la parte A', origen: 'forzado', origenPedido: 'ajuste', pedido: 'opus', modelo: 'claude-sonnet-5-5' } as const
  expect(lineaRegistro(lanzado, TEXTOS.es)).toEqual({ quien: 'implementer', que: 'lanzado · Implementar la parte A', detalle: 'ajuste opus · salió Sonnet 5.5', tono: 'regla' })
  expect(lineaRegistro(lanzado, TEXTOS.en)).toEqual({ quien: 'implementer', que: 'launched · Implementar la parte A', detalle: 'assigned opus · got Sonnet 5.5', tono: 'regla' })
  const fallo = { t: 2, evento: 'error', donde: 'guardarHistorial', motivo: 'store over 4 MiB' } as const
  expect(lineaRegistro(fallo, TEXTOS.es).que).toBe('error · guardar historial')
  expect(lineaRegistro(fallo, TEXTOS.en).que).toBe('error · save history')
  const entrega = { t: 3, evento: 'entrega', agente: 'teammate', status: 'killed', via: 'turno', duracion: 4 } as const
  expect(lineaRegistro(entrega, TEXTOS.en)).toEqual({ quien: 'teammate', que: 'stopped', detalle: 'delivery · 4s', tono: 'error' })
})

/** Datos mínimos para `construirMapa`: Opus 5.5 orquesta y aún no pasa nada. */
const datosMapa = (idioma: 'es' | 'en', extra: Partial<DatosMapa> = {}): DatosMapa => ({
  o: {
    model: 'claude-opus-5-5', effort: 'high', estado: 'espera', herramientaActual: '',
    contextoPct: 10, contextoTokens: 1000, ventana: 10000, turnos: 1, cwd: 'D:/proyecto',
  },
  herrs: {}, ts: [], inv: {}, ags: [], reg: [], ent: null, todos: false, ahora: 1000, hist: null,
  adv: { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null },
  t: TEXTOS[idioma],
  ...extra,
})

// El nombre sale del ID y las reglas van por familia: una versión nueva no debe pedir cambios.
prueba('los modelos 5.6 se nombran, se reconocen y se dibujan sin tocar el código', () => {
  expect(modeloCorto('claude-opus-5-6')).toBe('Opus 5.6')
  expect(modeloCorto('claude-opus-5-6[1m]')).toBe('Opus 5.6')
  expect(modeloCorto('claude-sonnet-5-6')).toBe('Sonnet 5.6')
  expect(familiaDeModelo('claude-opus-5-6[1m]')).toBe('opus')
  expect(familiaDeModelo('claude-sonnet-5-6')).toBe('sonnet')
  // cambiar de versión dentro de la familia respeta la regla; cambiar de familia, no
  expect(familiaNoRespetada('claude-opus-5-5', 'claude-opus-5-6')).toBe(false)
  expect(familiaNoRespetada('sonnet', 'claude-opus-5-6')).toBe(true)

  const base = datosMapa('es')
  const { svg, alt } = construirMapa({
    ...base,
    o: { ...base.o, model: 'claude-opus-5-6' },
    ags: [{
      id: 'a', tipo: 'implementer', descripcion: 'programar', model: 'claude-sonnet-5-6', origen: 'regla',
      estado: 'completed', inicio: 0, fin: 1000, herramientas: 1, ultimaHerramienta: '', segundoPlano: false,
    }],
  })
  expect(svg).toContain(`<tspan fill="${COLOR.opus}">OPUS 5.6 ORQUESTA</tspan>`)
  expect(svg).toMatch(new RegExp(`fill="${COLOR.sonnet}"[^>]*>Sonnet 5\\.6<`))
  expect(alt).toContain('Opus 5.6 orquesta')
})

/** El renglón bajo "de vuelta al orquestador" (el texto de 10 px que sigue a su título). */
const lineaVuelta = (svg: string, titulo: string) => {
  const m = svg.match(new RegExp(`>${titulo}</text>\\s*<text [^>]*>([^<]*)</text>`))
  return m?.[1] ?? null
}

// El renglón cabe en 40 caracteres y "→ Opus 5.5 revisa" solo ya ocupaba la mitad: se
// cortaba casi siempre. Dice qué agente entregó, cómo y en cuánto; si el tipo es largo,
// se recorta el tipo y no el estado ni la duración.
for (const [idioma, titulo, tipico, largo] of [
  ['es', 'de vuelta al orquestador', 'Explore entregó · 16s', 'feature-dev:code-arch… se detuvo · 1200s'],
  ['en', 'back to the orchestrator', 'Explore delivered · 16s', 'feature-dev:code-archit… stopped · 1200s'],
] as const) {
  prueba(`${idioma}: la línea de vuelta al orquestador cabe entera`, () => {
    const entrega = (tipo: string, estado: string, duracion: number) =>
      construirMapa(datosMapa(idioma, { ent: { tipo, descripcion: '', estado, t: 0, duracion, atendida: true } })).svg
    expect(lineaVuelta(entrega('Explore', 'completed', 16), titulo)).toBe(tipico)
    // el tipo largo se recorta y el estado y la duración quedan enteros, justo en los 40
    // caracteres que caben
    expect(lineaVuelta(entrega('feature-dev:code-architect', 'stopped', 1200), titulo)).toBe(largo)
    // sin entregas todavía, el renglón explica qué pasará y cabe
    expect(lineaVuelta(construirMapa(datosMapa(idioma)).svg, titulo)).toBe(idioma === 'es' ? 'Opus 5.5 recibe · revisa' : 'Opus 5.5 receives · reviews')
  })
}

// Concordancia: las formas "n palabra" van en singular con 1 (y en plural con 0 o más de 1);
// las formas "etiqueta n", las unidades y "herr." no cambian.
for (const idioma of ['es', 'en'] as const) {
  prueba(`${idioma}: los textos con "n palabra" concuerdan en singular y plural`, () => {
    const t = TEXTOS[idioma]
    const es = idioma === 'es'
    expect(t.mapa.subagentes(1)).toBe(es ? '1 SUBAGENTE' : '1 SUBAGENT')
    expect(t.mapa.subagentes(2)).toBe(es ? '2 SUBAGENTES' : '2 SUBAGENTS')
    expect(t.mapa.subagentes(0)).toBe(es ? '0 SUBAGENTES' : '0 SUBAGENTS')
    expect(t.mapa.disponibles.invocaciones(1)).toBe(es ? '1 invocación en la sesión' : '1 invocation this session')
    expect(t.mapa.disponibles.invocaciones(2)).toBe(es ? '2 invocaciones en la sesión' : '2 invocations this session')
    expect(t.mapa.disponibles.algunos(1)).toBe(es ? '▼ genéricos e invocados · 1 tipo en total' : '▼ generic and invoked · 1 type in total')
    expect(t.mapa.disponibles.algunos(2)).toBe(es ? '▼ genéricos e invocados · 2 tipos en total' : '▼ generic and invoked · 2 types in total')
    expect(t.boton.verTodos(1)).toBe(es ? 'ver el único tipo de agente' : 'show the only agent type')
    expect(t.boton.verTodos(3)).toBe(es ? 'ver los 3 tipos de agente' : 'show all 3 agent types')
    expect(t.mapa.ejecucion.herramientas(1)).toBe(es ? '1 herr.' : '1 tool')
    expect(t.mapa.ejecucion.herramientas(2)).toBe(es ? '2 herr.' : '2 tools')
    // "etiqueta n": sin cambios
    expect(t.mapa.historial.sesiones(1)).toBe(es ? 'sesiones 1' : 'sessions 1')
    expect(t.mapa.herramientas.llamadas(1)).toBe(es ? 'llamadas 1' : 'calls 1')
    // fallos del historial: solo se muestran si hay
    expect(t.mapa.historial.subagentes(5, 0)).toBe(es ? 'subagentes 5' : 'subagents 5')
    expect(t.mapa.historial.subagentes(5, 1)).toBe(es ? 'subagentes 5 · 1 falló' : 'subagents 5 · 1 failed')
    expect(t.mapa.historial.subagentes(5, 2)).toBe(es ? 'subagentes 5 · 2 fallaron' : 'subagents 5 · 2 failed')
    // texto alternativo: cada palabra concuerda con su propio número
    expect(t.mapa.alt('Opus 5.5', 'ahora', 1, 1, 1, 1)).toBe(es
      ? 'Mapa de agentes: Opus 5.5 orquesta, ahora; 1 subagente en ejecución de 1 invocado; 1 llamada a herramientas; advisor con 1 consulta.'
      : 'Agent map: Opus 5.5 orchestrates, ahora; 1 subagent running of 1 invoked; 1 tool call; advisor with 1 consultation.')
    expect(t.mapa.alt('Opus 5.5', 'ahora', 2, 3, 0, 2)).toBe(es
      ? 'Mapa de agentes: Opus 5.5 orquesta, ahora; 2 subagentes en ejecución de 3 invocados; 0 llamadas a herramientas; advisor con 2 consultas.'
      : 'Agent map: Opus 5.5 orchestrates, ahora; 2 subagents running of 3 invoked; 0 tool calls; advisor with 2 consultations.')
    // terminal
    expect(t.terminal.encabezado('Opus 5.5', 1)).toBe(es ? 'MAPA DE AGENTES · Opus 5.5 orquesta · 1 subagente' : 'AGENT MAP · Opus 5.5 orchestrates · 1 subagent')
    expect(t.terminal.encabezado('Opus 5.5', 2)).toBe(es ? 'MAPA DE AGENTES · Opus 5.5 orquesta · 2 subagentes' : 'AGENT MAP · Opus 5.5 orchestrates · 2 subagents')
    expect(t.terminal.invocaciones(1)).toBe(es ? '1 invocación' : '1 invocation')
    expect(t.terminal.invocaciones(2)).toBe(es ? '2 invocaciones' : '2 invocations')
    expect(t.terminal.sesiones(1)).toBe(es ? '1 sesión' : '1 session')
    expect(t.terminal.sesiones(0)).toBe(es ? '0 sesiones' : '0 sessions')
    // el primer argumento es el tiempo transcurrido
    expect(t.terminal.tarjetaViva('16s', 'Read', 1)).toBe(es ? ' · 16s · Read · 1 herr.' : ' · 16s · Read · 1 tool')
    expect(t.terminal.tarjetaViva('16s', 'Read', 2)).toBe(es ? ' · 16s · Read · 2 herr.' : ' · 16s · Read · 2 tools')
    expect(t.terminal.resumenHistorial(1, 4, 1, 'Explore')).toBe(es
      ? '1 llamada del orquestador · 4/sesión · 1 subagente · más usados: Explore'
      : '1 orchestrator call · 4/session · 1 subagent · most used: Explore')
    expect(t.terminal.resumenHistorial(2, 4, 3, 'Explore')).toBe(es
      ? '2 llamadas del orquestador · 4/sesión · 3 subagentes · más usados: Explore'
      : '2 orchestrator calls · 4/session · 3 subagents · most used: Explore')
  })

  prueba(`${idioma}: el mapa con un subagente dice "1 subagente" en el SVG y en el texto alternativo`, () => {
    const { svg, alt } = construirMapa(datosMapa(idioma, { inv: { Explore: 1 } }))
    expect(svg).toContain(idioma === 'es' ? '>1 SUBAGENTE<' : '>1 SUBAGENT<')
    expect(alt).toContain(idioma === 'es' ? 'de 1 invocado;' : 'of 1 invoked;')
  })
}

/** Una sesión corta con lo que cambia de texto: reglas, entrega, fallo y error de guardado. */
const sesionCorta = async ($: Parameters<TestBody>[0], on: On) => {
  const store: Record<string, unknown> = {}
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', () => ({ deny: 'store over 4 MiB' }))
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  const reloj = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'mapa-agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 84000, window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('agent.spawn', (_, e) => ({ model: e.model === 'opus' ? 'claude-opus-5-5' : 'claude-haiku-5-5', agentId: e.description }))
  on('agent.report', (_, e) => ({ text: e.text }))
  await $.session.start({ cwd: 'D:/workspace/proyecto', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: 'hola' } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const lanzar = (subagentType: string, description: string) =>
    $.agent.spawn({ tool_use_id: `t-${description}`, prompt: 'x', description, subagentType, provider: ENGINE, parentModel: 'claude-opus-5-5', background: false, fork: false })
  await lanzar('Explore', 'buscar')
  await lanzar('Plan', 'planear')
  await reloj.advance(3000)
  await $.agent.report({ agentId: 'planear', subagentType: 'Plan', provider: ENGINE, status: 'failed', text: '' })
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
}

const textoDe = async ($: Parameters<TestBody>[0], surface: 'desktop' | 'terminal') => {
  const panel = await $.ui.mount({ ...PANE, surface })
  const texto =
    surface === 'desktop'
      ? String((await panel.find({ type: 'Svg' }))?.props.source ?? '') + String((await panel.find({ type: 'Svg' }))?.props.alt ?? '')
      : (await panel.findAll({ type: 'Text' })).map(x => x.text).join('\n')
  const botones = (await panel.findAll({ type: 'Button' })).map(b => b.text).join('\n')
  await panel.unmount()
  return `${texto}\n${botones}`
}

ingles('en inglés, el mapa y la terminal no dejan textos en español', async ($, on) => {
  await sesionCorta($, on)
  const svg = await textoDe($, 'desktop')
  for (const t of ['OPUS 5.5 ORCHESTRATES', 'AGENTS RUNNING · 1', '✓ rule', '✗ failed', 'now: idle', 'session log', 'launched · buscar', 'rule → Haiku 5.5', 'error · save history', '✗ not saved', 'context 42% of 200k', 'Agent map: Opus 5.5 orchestrates']) {
    expect(svg).toContain(t)
  }
  const term = await textoDe($, 'terminal')
  for (const t of ['AGENT MAP · Opus 5.5 orchestrates', 'RUNNING · 1', 'Plan failed · 3s', 'SESSION LOG', 'BACK TO THE ORCHESTRATOR', 'now: idle', 'context [42% of 200k]']) {
    expect(term).toContain(t)
  }
  // palabras que solo aparecen en los textos en español
  for (const texto of [svg, term]) {
    expect(texto).not.toMatch(/AGENTES|ORQUESTA|ahora:|registro|REGISTRO|entregó|falló|regla|guardado|sesión|consultas|esfuerzo|herramientas|contexto|trabajando|en espera|historial|HISTORIAL|DISPONIBLES|genéricos|tus agentes/)
  }
})

prueba('en español, "de vuelta al orquestador" de la terminal ya no deja el estado en inglés', async ($, on) => {
  await sesionCorta($, on)
  const term = await textoDe($, 'terminal')
  expect(term).toContain('Plan falló · 3s')
  expect(term).not.toContain('Plan failed')
})

prueba('con auto, el ajuste language de Claude Code decide', { options: { idioma: 'auto' } }, async ($, on) => {
  on('settings.read', () => ({ value: { language: 'english' } }))
  await sesionCorta($, on)
  expect(await textoDe($, 'desktop')).toContain('AGENTS RUNNING · 1')
})

prueba('con auto y language en español, el mapa sale en español', { options: { idioma: 'auto' } }, async ($, on) => {
  on('settings.read', () => ({ value: { language: 'spanish' } }))
  await sesionCorta($, on)
  expect(await textoDe($, 'desktop')).toContain('AGENTES EN EJECUCIÓN · 1')
})

prueba('/mapa-agentes en guarda el idioma en /config; si no se puede, cambia solo en la sesión', async ($, on) => {
  const pedidos: unknown[] = []
  let rechazar = false
  let lanzar = false
  on('config.set', (_, e) => {
    pedidos.push({ key: e.key, value: e.value })
    if (lanzar) throw new Error('no /config row with key mapa-agentes.idioma')
    return rechazar ? { deny: 'bloqueado por la organización' } : { value: e.value }
  })
  on('settings.read', () => ({ value: { language: 'spanish' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const invalidados: string[] = []
  on('ui.invalidate', (_, e) => {
    invalidados.push(e.event)
    return { value: undefined }
  })
  const correr = async (args: string) => (await $.command.run({ command: 'mapa-agentes', args } as never)).text

  expect(await correr('')).toBe('Mapa de agentes abierto.')
  expect(await correr('fr')).toContain('/mapa-agentes es|en|auto')
  expect(pedidos).toEqual([])

  expect(await correr('en')).toBe('Agent map language: English.')
  // con auto responde en el idioma que resultará (aquí, el ajuste language en español)
  expect(await correr(' AUTO ')).toBe('Idioma del mapa: automático.')
  expect(pedidos).toEqual([{ key: 'mapa-agentes.idioma', value: 'en' }, { key: 'mapa-agentes.idioma', value: 'auto' }])

  rechazar = true
  expect(invalidados).toEqual([])
  expect(await correr('en')).toBe('Agent map language: English, not saved: it goes back to the /config one when the mod reloads (bloqueado por la organización).')
  // el panel ya habla inglés, sin recargar el mod: se pide redibujarlo y rehacer /config
  expect(invalidados).toEqual(['ui.render', 'config.describe'])
  expect(await correr('')).toBe('Agent map opened.')
  // como en `claude -p`: /config no tiene la fila y set lanza; auto vuelve a resolver el idioma
  rechazar = false
  lanzar = true
  expect(await correr('auto')).toMatch(/^Idioma del mapa: automático, sin guardar: vuelve al de \/config cuando el mod se recargue \(.+\)\.$/)
  expect(await correr('')).toBe('Mapa de agentes abierto.')
})

ingles('/config muestra las filas del mod en el idioma activo', async ($, on) => {
  const PROV = { plugin: 'mapa-agentes', tier: 'user' } as const
  // lo que respondería el motor: la fila tal como viene
  on('config.describe', (_, e) => ({ label: e.label, isHidden: e.isHidden, ...(e.description !== undefined ? { description: e.description } : {}) }))
  const fila = (key: string, label: string) => $.config.describe({ key, label, isHidden: false, provider: PROV })
  expect(await fila('mapa-agentes.idioma', 'Idioma')).toMatchObject({ label: 'Language', isHidden: false })
  expect((await fila('mapa-agentes.familia_por_defecto', 'Familia por defecto')).label).toBe('Default family')
  // una fila que no es del mod queda como estaba
  expect((await fila('theme', 'Theme')).label).toBe('Theme')
})
