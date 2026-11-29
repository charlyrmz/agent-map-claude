import { expect, mock, test } from 'claude-code/testing'

import type { Agente, Orquestador } from '../types'
import { construirMapa, transcurrido } from './mapa-svg'
import { familiaDeRegla } from './reglas'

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

test('las reglas asignan la familia por tipo', () => {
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

test('el mapa refleja reglas, herramientas, subagentes y entregas', async ($, on) => {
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
  expect(fuente).toContain('contexto 42%')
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
test('el alto del mapa no cambia con herramientas, agentes ni registro nuevos', () => {
  const o: Orquestador = {
    model: 'claude-opus-5-5', effort: 'high', estado: 'en espera', herramientaActual: '',
    contextoPct: 10, contextoTokens: 1000, ventana: 10000, turnos: 1, cwd: 'D:/proyecto',
  }
  const ts = [{ name: 'explorer', description: '', source: 'user' }, { name: 'general-purpose', description: '', source: 'built-in' }]
  const base = {
    o, herrs: {}, ts, inv: {}, ags: [] as Agente[], reg: [], ent: null, todos: false, ahora: 1000,
    adv: { consultas: 0, ultima: null, pedidaPor: null, turnoConsulta: null },
  }
  const agente = (id: string): Agente => ({
    id, tipo: 'explorer', descripcion: 'buscar', model: 'claude-haiku-5-5', origen: 'regla',
    estado: 'en ejecución', inicio: 0, fin: null, herramientas: 0, ultimaHerramienta: '', segundoPlano: false,
  })
  const vacio = construirMapa(base).alto
  const lleno = construirMapa({
    ...base,
    herrs: { Bash: 5, Read: 4, Edit: 3, Grep: 2, Glob: 1, Write: 1, WebSearch: 1 },
    inv: { explorer: 4 },
    ags: [agente('a'), agente('b'), agente('c'), agente('d')],
    reg: Array.from({ length: 12 }, (_, i) => ({ t: i, quien: 'explorer', que: 'lanzado', detalle: 'haiku', tono: 'agente' as const })),
  }).alto
  expect(lleno).toBe(vacio)
})

test('transcurrido muestra segundos y luego minutos', () => {
  expect(transcurrido(0)).toBe('0s')
  expect(transcurrido(42_900)).toBe('42s')
  expect(transcurrido(75_000)).toBe('1m 15s')
  expect(transcurrido(-5)).toBe('0s')
})

// El reloj del panel redibuja cada segundo mientras hay agentes en ejecución:
// con el reloj simulado, el tiempo de la tarjeta avanza sin ningún otro evento.
test('el tiempo de un agente en ejecución avanza solo', async ($, on) => {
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
