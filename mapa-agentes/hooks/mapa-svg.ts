import type { Advisor, Agente, Agregado, Entrada, Entrega, Familia, Guardado, Orquestador, TipoAgente } from '../types'
import { type ConfigReglas, REGLAS_POR_DEFECTO, avisoAjustes, familiaDeModelo, familiaPrevista, modeloCorto } from './reglas'
import { type Textos, es } from './textos'

export type DatosMapa = {
  o: Orquestador
  herrs: Record<string, number>
  ts: TipoAgente[]
  inv: Record<string, number>
  ags: Agente[]
  adv: Advisor
  reg: Entrada[]
  ent: Entrega
  todos: boolean
  ahora: number
  /** totales del proyecto guardados en `$.store`; null sin historial */
  hist: Agregado | null
  guardado?: Guardado
  /** opciones de /config; sin ellas, las reglas de fábrica */
  reglas?: ConfigReglas
  /** los textos del idioma elegido; sin ellos, español */
  t?: Textos
}

export const GENERICOS = ['Explore', 'Plan', 'general-purpose', 'claude-code-guide', 'web-fetch', 'statusline-setup', 'claude']

export const COLOR = {
  fondo: '#0c0e13',
  caja: '#12151c',
  borde: '#2a2f3a',
  texto: '#d7dae0',
  dim: '#7c8291',
  fable: '#f472b6',
  opus: '#ff7a45',
  sonnet: '#2dd4bf',
  haiku: '#60a5fa',
  herr: '#4ade80',
  adv: '#c084fc',
  ok: '#4ade80',
  err: '#f87171',
  amarillo: '#facc15',
}

export const colorFamilia = (f: Familia) =>
  f === 'fable' ? COLOR.fable : f === 'opus' ? COLOR.opus : f === 'sonnet' ? COLOR.sonnet : f === 'haiku' ? COLOR.haiku : COLOR.dim

const W = 680
const FONT = "ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', monospace"

const esc = (s: string) =>
  s
    // caracteres de control que XML 1.0 no admite: romperían el SVG
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** cuántos caracteres caben en `px` con letra monoespaciada de tamaño `fs` (cada uno mide ~0.6 × fs) */
const caben = (px: number, fs = 11) => Math.max(1, Math.floor(px / (fs * 0.6)))

/** recorta un texto para que quepa en `px` con letra monoespaciada de tamaño `fs` */
const cabe = (s: string, px: number, fs = 11) => {
  const n = caben(px, fs)
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

/**
 * Reparte un texto en renglones sin partir palabras (salvo las que no caben enteras); lo
 * que no entra en el último se corta con "…".
 */
export const renglones = (s: string, px: number, fs: number, max = 2): string[] => {
  const n = caben(px, fs)
  const out: string[] = []
  let resto = s.trim().split(/\s+/).join(' ')
  while (resto.length > n && out.length < max - 1) {
    const espacio = resto.lastIndexOf(' ', n)
    const corte = espacio > 0 ? espacio : n
    out.push(resto.slice(0, corte))
    resto = resto.slice(corte).trimStart()
  }
  if (resto !== '') out.push(cabe(resto, px, fs))
  return out
}

export const hora = (t: number) => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

const grupoDe = (nombre: string, source: string, T: Textos) => {
  const i = nombre.indexOf(':')
  if (i > 0) return nombre.slice(0, i)
  if (GENERICOS.includes(nombre)) return T.grupos.genericos
  if (esPropio(source)) return T.grupos.propios
  return source && source !== 'built-in' ? source : T.grupos.genericos
}

/** Una línea del registro, dicha en el idioma de `T`: quién, qué, detalle y su color. */
export const lineaRegistro = (r: Entrada, T: Textos): { quien: string; que: string; detalle: string; tono: 'agente' | 'advisor' | 'ok' | 'error' | 'regla' } => {
  const R = T.registro
  switch (r.evento) {
    case 'lanzado': {
      const detalle =
        r.origen === 'forzado'
          ? R.forzado(T.origen[r.origenPedido], familiaDeModelo(r.pedido), modeloCorto(r.modelo))
          : r.origen === 'heredado'
            ? modeloCorto(r.modelo)
            : R.conOrigen(T.origen[r.origen], modeloCorto(r.modelo))
      const tono = r.origen === 'forzado' || r.origen === 'regla' || r.origen === 'ajuste' ? 'regla' : 'agente'
      return { quien: r.agente, que: R.lanzado(corto(r.descripcion, 28)), detalle, tono }
    }
    case 'reanudado':
      return { quien: r.agente, que: R.reanudado, detalle: modeloCorto(r.modelo), tono: 'agente' }
    case 'entrega': {
      const ok = r.status === 'completed'
      return { quien: r.agente, que: ok ? R.entregaVia[r.via] : r.status === 'failed' ? R.fallo : R.detenido, detalle: R.entrega(r.duracion), tono: ok ? 'ok' : 'error' }
    }
    case 'advisor':
      return { quien: 'advisor', que: R.consultado, detalle: r.principal ? R.porOrquestador : R.porSubagente, tono: 'advisor' }
    case 'error':
      return { quien: 'mapa-agentes', que: R.error(T.donde[r.donde]), detalle: r.motivo, tono: 'error' }
  }
}

/**
 * Si el historial de esta sesión se está guardando. En ámbar cuando ya terminó un turno y
 * no se guardó nada: no hubo error, pero algo lo está impidiendo.
 */
export const estadoGuardado = (g: Guardado, turnos: number, T: Textos = es) =>
  g.error !== '' ? { texto: T.guardado.error, color: COLOR.err } :
  g.t !== null ? { texto: T.guardado.ok(hora(g.t)), color: COLOR.dim } :
  { texto: T.guardado.pendiente, color: turnos > 1 ? COLOR.amarillo : COLOR.dim }

/** agentes definidos por la persona (~/.claude/agents o .claude/agents del proyecto) */
export const esPropio = (source: string) => /user|project|local/i.test(source)

/** los que siempre se muestran: genéricos y propios ofrecidos, más los invocados */
export const favoritos = (ts: TipoAgente[], invocados: string[]) => [
  ...new Set([
    ...ts.filter(t => esPropio(t.source)).map(t => t.name),
    ...GENERICOS.filter(g => ts.some(t => t.name === g) || invocados.includes(g)),
    ...invocados,
  ]),
]

const txt = (x: number, y: number, s: string, o: { c?: string; fs?: number; b?: boolean; a?: 'start' | 'middle' | 'end'; op?: number } = {}) =>
  `<text x="${x}" y="${y}" fill="${o.c ?? COLOR.texto}" font-size="${o.fs ?? 11}"${o.b ? ' font-weight="700"' : ''}${o.a && o.a !== 'start' ? ` text-anchor="${o.a}"` : ''}${o.op !== undefined ? ` opacity="${o.op}"` : ''}>${esc(s)}</text>`

const caja = (x: number, y: number, w: number, h: number, c: string, o: { glow?: boolean; dash?: boolean } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${COLOR.caja}" stroke="${c}" stroke-width="${o.glow ? 1.6 : 1.2}"${o.dash ? ' stroke-dasharray="4 3"' : ''}${o.glow ? ' filter="url(#glow)"' : ''}/>`

/** franja tenue del color de la caja, detrás de su título (línea base del texto: y + 15) */
const franja = (x: number, y: number, w: number, c: string) =>
  `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="20" rx="3" fill="${c}" opacity="0.12"/>`

/** línea punteada; si está activa, los puntos avanzan */
const enlace = (x1: number, y1: number, x2: number, y2: number, c: string, activo: boolean, ahora = 0, flecha = true) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1.4" stroke-dasharray="2 4"${flecha ? ' marker-end="url(#flecha)"' : ''} opacity="${activo ? 1 : 0.55}">${activo ? `<animate attributeName="stroke-dashoffset" from="12" to="0" dur="0.8s"${fase(ahora, 0.8)} repeatCount="indefinite"/>` : ''}</line>`

/** 42000 → "42s"; 75000 → "1m 15s" */
/** "22% de 1M": solo con el porcentaje no se sabe si habla de 200k, de 400k o de 1M */
export const contexto = (pct: number | null, ventana: number | null, T: Textos = es) => {
  if (pct === null) return '—'
  if (ventana === null || ventana <= 0) return `${pct}%`
  return T.contexto(pct, ventana >= 1_000_000 ? `${Number((ventana / 1_000_000).toFixed(1))}M` : `${Math.round(ventana / 1000)}k`)
}

export const transcurrido = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

// Cada actualización cambia la imagen y el SVG vuelve a empezar sus animaciones desde 0.
// Con un `begin` negativo calculado desde la hora, cada animación retoma el punto en que
// iba: sin esto, un redibujo por segundo cortaría la barra de 1.6 s y el parpadeo del
// cangrejo, que llega al 92 % de sus 3.2 s, nunca se vería.
const fase = (ahora: number, dur: number) => ` begin="-${((ahora / 1000) % dur).toFixed(2)}s"`


// ---------------------------------------------------------------- cangrejo
// Pixel art de 12×9 celdas. `cq` quieto (parpadea), `ct` trabajando (patas y
// pinzas en movimiento), `cp` plano (sin animación; se envuelve para saltar).
const celdas = (filas: string[], dy = 0) => {
  const out: string[] = []
  filas.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) if (fila[x] === '#') out.push(`<rect x="${x}" y="${y + dy}" width="1.02" height="1.02"/>`)
  })
  return out.join('')
}
const PINZAS = ['##........##', '###......###']
const CUERPO = ['..########..', '.##########.', '.##########.', '..########..']
const OJOS = '<g fill="#14161c"><rect x="4" y="3" width="1" height="1.02"/><rect x="7" y="3" width="1" height="1.02"/></g>'
const PATAS_A = ['..#....#....', '.#....#.....']
const PATAS_B = ['....#....#..', '.....#....#.']

const simbolos = (ahora: number) => `
<symbol id="cq" viewBox="0 0 12 9"><g fill="currentColor">${celdas(PINZAS)}${celdas(CUERPO, 2)}${celdas(PATAS_A, 6)}${celdas(PATAS_B, 6)}</g>
  <g fill="#14161c"><rect x="4" y="3" width="1" height="1.02"/><rect x="7" y="3" width="1" height="1.02"/>
  <animate attributeName="opacity" values="1;1;0;1" keyTimes="0;0.92;0.96;1" dur="3.2s"${fase(ahora, 3.2)} repeatCount="indefinite"/></g></symbol>
<symbol id="ct" viewBox="0 0 12 9"><g fill="currentColor"><g>${celdas(PINZAS)}<animateTransform attributeName="transform" type="translate" values="0 0;0 -0.6;0 0" dur="0.5s"${fase(ahora, 0.5)} repeatCount="indefinite"/></g>${celdas(CUERPO, 2)}
  <g>${celdas(PATAS_A, 6)}<animate attributeName="opacity" values="1;0;1" dur="0.36s"${fase(ahora, 0.36)} repeatCount="indefinite"/></g>
  <g opacity="0">${celdas(PATAS_B, 6)}<animate attributeName="opacity" values="0;1;0" dur="0.36s"${fase(ahora, 0.36)} repeatCount="indefinite"/></g></g>${OJOS}</symbol>
<symbol id="cp" viewBox="0 0 12 9"><g fill="currentColor">${celdas(PINZAS)}${celdas(CUERPO, 2)}${celdas(PATAS_A, 6)}${celdas(PATAS_B, 6)}</g>${OJOS}</symbol>`

type Pose = 'quieto' | 'trabajando' | 'salta' | 'plano'

/** `desde`: cuándo empezó el salto, para que un redibujo no lo reinicie */
const cangrejo = (x: number, y: number, ancho: number, color: string, pose: Pose, ahora = 0, desde = 0) => {
  const alto = (ancho * 9) / 12
  const id = pose === 'quieto' ? 'cq' : pose === 'trabajando' ? 'ct' : 'cp'
  const use = `<use href="#${id}" width="${ancho}" height="${alto}" style="color:${color}"/>`
  if (pose !== 'salta') return `<g transform="translate(${x},${y})">${use}</g>`
  return `<g transform="translate(${x},${y})"><g><animateTransform attributeName="transform" type="translate" values="0 0;0 -${Math.round(ancho / 4)};0 0" dur="0.45s" begin="-${(Math.max(0, ahora - desde) / 1000).toFixed(2)}s" repeatCount="5"/>${use}</g></g>`
}

const barraEsfuerzo = (x: number, y: number, effort: string) => {
  const nivel = ({ low: 1, medium: 2, high: 3, xhigh: 4, max: 5 } as Record<string, number>)[effort] ?? 0
  let s = ''
  for (let i = 0; i < 5; i++) s += `<rect x="${x + i * 7}" y="${y - 8}" width="5" height="9" fill="${i < nivel ? COLOR.amarillo : COLOR.borde}"/>`
  return s
}

const barraProgreso = (x: number, y: number, w: number, c: string, valor: number | null, ahora = 0) => {
  const pista = `<rect x="${x}" y="${y}" width="${w}" height="6" fill="${COLOR.borde}"/>`
  if (valor !== null) return `${pista}<rect x="${x}" y="${y}" width="${Math.max(2, w * Math.min(1, valor))}" height="6" fill="${c}"/>`
  const seg = Math.round(w * 0.35)
  return `${pista}<rect x="${x}" y="${y}" width="${seg}" height="6" fill="${c}"><animate attributeName="x" values="${x};${x + w - seg};${x}" dur="1.6s"${fase(ahora, 1.6)} repeatCount="indefinite"/></rect>`
}

// ---------------------------------------------------------------- mapa
// Filas reservadas: el alto del mapa no debe cambiar con cada actualización,
// porque la app vuelve a montar el SVG al cambiar su tamaño (parpadeo negro).
const FILAS_HERR = 6
const FILAS_TARJETAS = 2
const FILAS_REGISTRO = 8
const PASO_DISP = 4
const escalon = (n: number, paso: number) => Math.ceil(n / paso) * paso

export const construirMapa = (d: DatosMapa) => {
  const { o, herrs, ts, inv, ags, adv, reg, ent, todos, ahora, hist, guardado = { t: null, error: '' }, reglas = REGLAS_POR_DEFECTO, t: T = es } = d
  const M = T.mapa
  const familiaDe = (tipo: string) => familiaPrevista(tipo, reglas).familia
  const partes: string[] = []
  const P = (s: string) => partes.push(s)

  const famOrq = familiaDeModelo(o.model)
  const cOrq = famOrq === 'otro' ? COLOR.opus : colorFamilia(famOrq)
  const modelo = modeloCorto(o.model) || 'Claude'
  const alias = famOrq === 'otro' ? o.model : famOrq
  const totalInv = Object.values(inv).reduce((s, n) => s + n, 0)
  const corriendo = ags.filter(a => a.estado === 'ejecutando')
  const recientes = ags.filter(a => a.estado !== 'ejecutando').slice(-Math.max(0, 6 - corriendo.length)).reverse()
  const activo = o.estado !== 'espera'
  const advEsteTurno = adv.turnoConsulta !== null && adv.turnoConsulta === o.turnos && activo

  // ---- encabezado y leyenda
  P(`<text x="${W / 2}" y="22" font-size="13" font-weight="700" text-anchor="middle" fill="${COLOR.texto}">${esc(M.encabezado)}<tspan fill="${cOrq}">${esc(M.orquesta(modelo.toUpperCase()))}</tspan> · <tspan fill="${COLOR.haiku}">${esc(M.subagentes(totalInv))}</tspan></text>`)
  const leyenda: [string, string][] = [
    [COLOR.fable, M.leyenda.fable],
    [COLOR.opus, M.leyenda.opus],
    [COLOR.sonnet, M.leyenda.sonnet],
    [COLOR.haiku, M.leyenda.haiku],
    [COLOR.herr, M.leyenda.herramientas],
    [COLOR.adv, M.leyenda.advisor],
  ]
  // cada entrada ocupa lo que mide su texto (~6 px por letra): seis no caben a paso fijo
  let lx = 14
  leyenda.forEach(([c, l]) => {
    const x = lx
    lx += 28 + l.length * 6
    P(`<rect x="${x}" y="36" width="9" height="9" fill="${c}"/>`)
    P(txt(x + 14, 44, l, { c: COLOR.dim, fs: 10 }))
  })

  // ---- orquestador
  const OX = 230, OY = 60, OW = 350, OH = 100
  P(caja(OX, OY, OW, OH, cOrq, { glow: activo }))
  P(franja(OX, OY, OW, cOrq))
  P(cangrejo(OX + 14, OY + 38, 52, cOrq, o.estado === 'espera' ? 'quieto' : 'trabajando'))
  const tx = OX + 80
  P(txt(OX + 10, OY + 15, M.orq.titulo(modelo), { c: cOrq, b: true, fs: 12 }))
  P(txt(tx, OY + 36, reglas.activas ? M.orq.lema : M.orq.lemaSinReglas, { c: COLOR.amarillo, fs: 10 }))
  const ahoraTxt =
    o.estado === 'espera' ? M.orq.espera :
    o.estado === 'herramienta' ? M.orq.usando(o.herramientaActual) : M.orq.pensando
  P(txt(tx, OY + 54, M.orq.ahora(cabe(ahoraTxt, OW - 130)), { c: activo ? COLOR.texto : COLOR.dim }))
  P(txt(tx, OY + 70, M.orq.esfuerzo, { c: COLOR.dim, fs: 10 }))
  P(barraEsfuerzo(tx + 58, OY + 70, o.effort))
  P(txt(tx + 100, OY + 70, o.effort || '—', { c: COLOR.amarillo, fs: 10 }))
  P(txt(tx, OY + 86, `--model ${alias}`, { c: COLOR.dim, fs: 10 }))
  if (o.contextoPct !== null) {
    const cc = o.contextoPct > 80 ? COLOR.err : o.contextoPct > 60 ? COLOR.amarillo : COLOR.herr
    P(txt(OX + OW - 12, OY + 86, M.orq.contexto(contexto(o.contextoPct, o.ventana, T)), { c: cc, fs: 10, a: 'end' }))
  }

  // ---- advisor (izquierda)
  const AX = 10, AY = 60, AW = 190
  const advL: string[] = []
  let ay = AY + 15
  const linea = (s: string, c: string = COLOR.texto, fs = 10, b = false) => {
    advL.push(txt(AX + 10, ay, cabe(s, AW - 20, fs), { c, fs, b }))
    ay += fs + 5
  }
  const A = M.advisor
  linea(A.titulo, COLOR.adv, 12, true)
  ay += 5
  linea(adv.consultas > 0 ? A.deGuardia : A.sinConsultas, COLOR.adv)
  ay += 4
  linea(A.antesDePlan, COLOR.texto, 10, true)
  A.revisa.forEach(l => linea(l, COLOR.dim))
  ay += 4
  linea(A.consultas(adv.consultas), COLOR.texto, 10, true)
  linea(A.ultima(adv.ultima !== null ? hora(adv.ultima) : '—'))
  linea(A.pedidaPor(adv.pedidaPor !== null ? T.pedidaPor[adv.pedidaPor] : '—'))
  ay += 4
  A.callado.forEach(l => linea(l, COLOR.dim))
  ay += 4
  if (advEsteTurno) {
    advL.push(`<rect x="${AX + 4}" y="${ay - 11}" width="${AW - 8}" height="16" fill="${COLOR.adv}" opacity="0.25"><animate attributeName="opacity" values="0.15;0.4;0.15" dur="1.2s"${fase(ahora, 1.2)} repeatCount="indefinite"/></rect>`)
    linea(A.esteTurno, COLOR.adv, 10, true)
    ay += 2
  }
  A.nuncaEscribe.forEach(l => linea(l, COLOR.dim))
  const AH = ay - AY + 2
  P(caja(AX, AY, AW, AH, COLOR.adv, { glow: advEsteTurno }))
  P(franja(AX, AY, AW, COLOR.adv))
  advL.forEach(P)
  P(enlace(AX + AW, OY + 50, OX - 2, OY + 50, COLOR.adv, advEsteTurno, ahora))

  // ---- herramientas
  const HX = 210, HW = 460
  const HY = OY + OH + 24
  P(enlace(OX + OW / 2, OY + OH, OX + OW / 2, HY - 2, cOrq, activo, ahora))
  const totalHerr = Object.values(herrs).reduce((s, n) => s + n, 0)
  const top = Object.entries(herrs).sort((a, b) => b[1] - a[1]).slice(0, FILAS_HERR)
  const maxH = top[0]?.[1] ?? 1
  const HH = 34 + FILAS_HERR * 17 + 18
  P(caja(HX, HY, HW, HH, COLOR.herr, { glow: o.estado === 'herramienta' }))
  P(franja(HX, HY, HW, COLOR.herr))
  P(txt(HX + 10, HY + 15, M.herramientas.titulo, { c: COLOR.herr, b: true }))
  P(txt(HX + HW - 10, HY + 15, M.herramientas.llamadas(totalHerr), { c: COLOR.texto, a: 'end' }))
  if (top.length === 0) P(txt(HX + 10, HY + 40, M.herramientas.sinLlamadas, { c: COLOR.dim, fs: 10 }))
  top.forEach(([nombre, n], i) => {
    const y = HY + 40 + i * 17
    P(txt(HX + 10, y, cabe(nombre, 90, 10), { fs: 10 }))
    const bw = 230
    P(`<rect x="${HX + 105}" y="${y - 8}" width="${bw}" height="9" fill="${COLOR.borde}"/>`)
    P(`<rect x="${HX + 105}" y="${y - 8}" width="${Math.max(3, (bw * n) / maxH)}" height="9" fill="${i === 0 ? COLOR.opus : COLOR.herr}"/>`)
    P(txt(HX + 360, y, `×${n}`, { fs: 10 }))
    P(txt(HX + HW - 10, y, `${Math.round((n / Math.max(1, totalHerr)) * 100)}%`, { c: i === 0 ? COLOR.opus : COLOR.herr, fs: 10, a: 'end' }))
  })
  P(txt(HX + 10, HY + HH - 8, M.herramientas.enCurso(o.herramientaActual || '—'), { c: o.herramientaActual ? COLOR.amarillo : COLOR.dim, fs: 10 }))

  // ---- agentes disponibles
  const DX = HX, DW = HW
  const DY = HY + HH + 24
  P(enlace(DX + DW / 2, HY + HH, DX + DW / 2, DY - 2, COLOR.haiku, corriendo.length > 0, ahora))
  const invocados = Object.keys(inv)
  const nombres = todos
    ? ts.map(t => t.name)
    : favoritos(ts, invocados)
  const grupos = new Map<string, string[]>()
  for (const n of nombres) {
    const t = ts.find(x => x.name === n)
    const g = grupoDe(n, t?.source ?? '', T)
    grupos.set(g, [...(grupos.get(g) ?? []), n])
  }
  const izq: { g?: string; n?: string }[] = []
  for (const [g, lista] of grupos) {
    izq.push({ g })
    for (const n of lista) izq.push({ n })
  }
  const der = Object.entries(inv).sort((a, b) => b[1] - a[1])
  // crece por escalones: un tipo nuevo casi nunca cambia el alto
  const filas = escalon(Math.max(izq.length, der.length, 1), PASO_DISP)
  const DH = 34 + filas * 15 + 22
  P(caja(DX, DY, DW, DH, COLOR.haiku))
  P(franja(DX, DY, DW, COLOR.haiku))
  P(txt(DX + 10, DY + 15, M.disponibles.titulo(ts.length), { c: COLOR.haiku, b: true }))
  P(txt(DX + DW - 10, DY + 15, M.disponibles.invocaciones(totalInv), { c: COLOR.texto, fs: 10, a: 'end' }))
  const colIzq = DX + 10, colDer = DX + DW / 2 + 8, anchoCol = DW / 2 - 18
  izq.forEach((f, i) => {
    const y = DY + 38 + i * 15
    if (f.g !== undefined) {
      P(txt(colIzq, y, cabe(f.g.toUpperCase(), anchoCol, 9), { c: f.g === T.grupos.genericos ? COLOR.dim : COLOR.amarillo, fs: 9, b: true }))
      return
    }
    const n = f.n ?? ''
    const fam = familiaDe(n)
    P(`<rect x="${colIzq + 6}" y="${y - 8}" width="8" height="8" fill="${colorFamilia(fam)}"/>`)
    P(txt(colIzq + 20, y, cabe(n, anchoCol - 50, 10), { fs: 10, c: inv[n] ? COLOR.texto : COLOR.dim }))
    P(txt(colIzq + anchoCol, y, `×${inv[n] ?? 0}`, { fs: 10, a: 'end', c: inv[n] ? COLOR.haiku : COLOR.dim }))
  })
  if (der.length === 0) P(txt(colDer, DY + 38, M.disponibles.ninguna, { c: COLOR.dim, fs: 10 }))
  der.forEach(([n, k], i) => {
    const y = DY + 38 + i * 15
    const ultimo = [...ags].reverse().find(a => a.tipo === n)
    const fam = ultimo ? familiaDeModelo(ultimo.model) : familiaDe(n)
    P(cangrejo(colDer, y - 9, 12, colorFamilia(fam), 'plano'))
    P(txt(colDer + 18, y, cabe(n, anchoCol - 48, 10), { fs: 10 }))
    P(txt(colDer + anchoCol, y, `×${k}`, { fs: 10, a: 'end', c: COLOR.haiku }))
  })
  P(txt(DX + 10, DY + DH - 8, todos ? M.disponibles.todos : M.disponibles.algunos(ts.length), { c: COLOR.dim, fs: 9 }))

  // ---- agentes en ejecución (cuadrícula de 3)
  const EX = HX, EW = HW
  const EY = DY + DH + 24
  P(enlace(EX + EW / 2, DY + DH, EX + EW / 2, EY - 2, COLOR.haiku, corriendo.length > 0, ahora))
  const tarjetas = [...corriendo, ...recientes]
  // las tarjetas se reparten el ancho del recuadro, con el mismo margen a cada lado
  const MARGEN = 8, GAP = 6, CH = 109
  const CW = (EW - 2 * MARGEN - 2 * GAP) / 3
  // siempre caben 6 tarjetas (2 filas); solo crece con más de 6 agentes a la vez
  const filasT = Math.max(FILAS_TARJETAS, Math.ceil(tarjetas.length / 3))
  const EH = 28 + filasT * (CH + GAP) - GAP + MARGEN
  P(caja(EX, EY, EW, EH, COLOR.haiku, { glow: corriendo.length > 0 }))
  P(franja(EX, EY, EW, COLOR.haiku))
  P(txt(EX + 10, EY + 15, M.ejecucion.titulo(corriendo.length), { c: COLOR.haiku, b: true }))
  P(txt(EX + EW - 10, EY + 15, corriendo.length > 0 ? M.ejecucion.trabajando : M.ejecucion.espera, { c: corriendo.length > 0 ? COLOR.amarillo : COLOR.dim, fs: 10, a: 'end' }))
  if (tarjetas.length === 0) P(txt(EX + EW / 2, EY + 28 + (EH - 28) / 2, M.ejecucion.ninguno, { c: COLOR.dim, fs: 10, a: 'middle' }))
  tarjetas.forEach((a, i) => {
    const cx = EX + MARGEN + (i % 3) * (CW + GAP)
    const cy = EY + 28 + Math.floor(i / 3) * (CH + GAP)
    const vivo = a.estado === 'ejecutando'
    const fam = familiaDeModelo(a.model)
    const cm = colorFamilia(fam)
    const cb = vivo ? cm : a.estado === 'completed' ? COLOR.ok : COLOR.err
    const reciente = a.fin !== null && ahora - a.fin < 8000
    P(caja(cx, cy, CW, CH, cb, { glow: vivo }))
    const t = ts.find(x => x.name === a.tipo)
    P(`<rect x="${cx + 7}" y="${cy + 7}" width="6" height="6" fill="${cb}"/>`)
    const origen = T.insignia[a.origen]
    const cOrigen = a.origen === 'forzado' || a.origen === 'pedido' || a.origen === 'ajuste' ? COLOR.amarillo : a.origen === 'regla' ? COLOR.ok : a.origen === 'definido' ? COLOR.texto : COLOR.dim
    P(txt(cx + 17, cy + 13, cabe(`${grupoDe(a.tipo, t?.source ?? '', T)}${a.segundoPlano ? M.ejecucion.segundoPlano : ''}`, CW - 24 - (origen.length + 1) * 5.4, 9), { c: COLOR.dim, fs: 9 }))
    P(txt(cx + CW - 7, cy + 13, origen, { c: cOrigen, fs: 9, a: 'end' }))
    P(cangrejo(cx + 8, cy + 22, 26, cm, vivo ? 'trabajando' : reciente && a.estado === 'completed' ? 'salta' : 'plano', ahora, a.fin ?? 0))
    const nombre = a.tipo.includes(':') ? a.tipo.slice(a.tipo.indexOf(':') + 1) : a.tipo
    P(txt(cx + 40, cy + 30, cabe(nombre, CW - 46, 10), { b: true, fs: 10 }))
    const modeloTarjeta = vivo ? `${modeloCorto(a.model)} · ${transcurrido(ahora - a.inicio)}` : modeloCorto(a.model)
    P(txt(cx + 40, cy + 44, cabe(modeloTarjeta, CW - 41, 9), { c: cm, fs: 9 }))
    P(barraProgreso(cx + 8, cy + 56, CW - 16, vivo ? cm : cb, vivo ? null : 1, ahora))
    // siempre hay sitio para dos renglones, para que todas las tarjetas midan lo mismo
    renglones(a.descripcion, CW - 16, 9).forEach((r, j) => P(txt(cx + 8, cy + 75 + j * 11, r, { c: COLOR.dim, fs: 9 })))
    const dur = a.fin !== null ? ` ${Math.max(1, Math.round((a.fin - a.inicio) / 1000))}s` : ''
    const estado = vivo
      ? a.ultimaHerramienta ? M.ejecucion.usando(a.ultimaHerramienta) : M.ejecucion.trabajando
      : `${T.fin[a.estado === 'ejecutando' ? 'stopped' : a.estado]}${dur}`
    // el conteo va a la derecha y con sitio propio: un nombre largo de herramienta no lo corta
    const conteo = M.ejecucion.herramientas(a.herramientas)
    const cEstado = vivo ? COLOR.amarillo : cb
    P(txt(cx + 8, cy + 101, cabe(estado, CW - 16 - (conteo.length + 1) * 5.4, 9), { c: cEstado, fs: 9 }))
    P(txt(cx + CW - 8, cy + 101, conteo, { c: cEstado, fs: 9, a: 'end' }))
  })

  // ---- de vuelta al orquestador
  const VW = 300, VX = EX + (EW - VW) / 2, VY = EY + EH + 24, VH = 46
  const entregaReciente = ent !== null && ahora - ent.t < 8000
  P(enlace(EX + EW / 2, EY + EH, EX + EW / 2, VY - 2, COLOR.ok, entregaReciente, ahora))
  // actúa desde que llega una entrega hasta que el orquestador usa otra herramienta o
  // termina el turno: mientras tanto titila, lento y tenue
  const revisando = activo && ent !== null && !ent.atendida
  P(caja(VX, VY, VW, VH, cOrq, { glow: entregaReciente || revisando }))
  if (revisando) P(`<rect id="revisando" x="${VX + 1}" y="${VY + 1}" width="${VW - 2}" height="${VH - 2}" rx="3" fill="${cOrq}" opacity="0.1"><animate attributeName="opacity" values="0.02;0.2;0.02" dur="3s"${fase(ahora, 3)} repeatCount="indefinite"/></rect>`)
  P(cangrejo(VX + 10, VY + 10, 32, cOrq, entregaReciente ? 'salta' : 'quieto', ahora, ent?.t ?? 0))
  P(txt(VX + 52, VY + 19, M.vuelta.titulo, { c: cOrq, b: true }))
  const anchoVuelta = VW - 60
  let vuelta = M.vuelta.sinEntrega(modelo)
  if (ent !== null) {
    const como = ent.estado === 'completed' ? M.vuelta.entrego : ent.estado === 'failed' ? M.vuelta.fallo : M.vuelta.detuvo
    // si no cabe, se recorta el tipo: el estado y la duración quedan enteros
    const cupo = caben(anchoVuelta, 10) - M.vuelta.entrega('', como, ent.duracion).length
    vuelta = M.vuelta.entrega(corto(ent.tipo, Math.max(2, cupo)), como, ent.duracion)
  }
  P(txt(VX + 52, VY + 35, cabe(vuelta, anchoVuelta, 10), { c: COLOR.texto, fs: 10 }))

  // ---- historial del proyecto (izquierda, bajo el advisor; alto fijo)
  const IX = AX, IW = AW, IY = AY + AH + 24, IH = 187
  P(caja(IX, IY, IW, IH, COLOR.dim))
  P(franja(IX, IY, IW, COLOR.dim))
  const I = M.historial
  P(txt(IX + 10, IY + 15, I.titulo, { b: true, fs: 12 }))
  if (hist === null) {
    I.vacio.forEach((l, i) => P(txt(IX + 10, IY + 37 + i * 15, l, { c: COLOR.dim, fs: 10 })))
  } else {
    const fi = (y: number, s: string, o: { c?: string; b?: boolean } = {}) => P(txt(IX + 10, IY + y, cabe(s, IW - 20, 10), { fs: 10, ...o }))
    fi(37, I.sesiones(hist.sesiones), { b: true })
    fi(52, I.llamadas(hist.llamadas))
    fi(67, I.porSesion(hist.porSesion), { c: COLOR.dim })
    fi(82, I.subagentes(hist.subagentes, hist.fallidos))
    fi(101, hist.topAgentes.length > 0 ? I.masUsados : I.sinSubagentes, { c: COLOR.dim })
    hist.topAgentes.forEach(([n, k], i) => {
      const y = IY + 116 + i * 15
      P(`<rect x="${IX + 12}" y="${y - 8}" width="8" height="8" fill="${colorFamilia(familiaDe(n))}"/>`)
      P(txt(IX + 26, y, cabe(n, IW - 70, 10), { fs: 10 }))
      P(txt(IX + IW - 10, y, `×${k}`, { fs: 10, a: 'end', c: COLOR.haiku }))
    })
    if (hist.desde !== null) fi(IH - 25, I.desde(T.fecha(hist.desde)), { c: COLOR.dim })
  }
  const eg = estadoGuardado(guardado, o.turnos, T)
  P(txt(IX + 10, IY + IH - 10, eg.texto, { c: eg.color, fs: 10 }))

  // ---- línea lateral del advisor: "antes de terminar" (pasa bajo el historial)
  const ladoX = AX + 24
  P(`<line x1="${ladoX}" y1="${IY + IH}" x2="${ladoX}" y2="${VY + VH / 2}" stroke="${COLOR.adv}" stroke-width="1.2" stroke-dasharray="2 4" opacity="0.55"/>`)
  P(enlace(ladoX, VY + VH / 2, VX - 2, VY + VH / 2, COLOR.adv, false, ahora))
  P(txt(ladoX + 8, VY + VH / 2 - 6, A.antesDeTerminar, { c: COLOR.adv, fs: 10 }))

  // ---- registro de sesión
  const RX = 10, RW = W - 20, RY = VY + VH + 22
  const ultimas = reg.slice(-FILAS_REGISTRO)
  const RH = 28 + FILAS_REGISTRO * 15 + 6
  P(caja(RX, RY, RW, RH, COLOR.borde))
  P(franja(RX, RY, RW, COLOR.dim))
  P(txt(RX + 10, RY + 15, T.registro.titulo, { c: COLOR.texto, b: true }))
  const aviso = avisoAjustes(reglas.invalidas, T)
  if (aviso !== '') P(txt(RX + RW - 10, RY + 15, cabe(aviso, RW - 160, 10), { c: COLOR.err, fs: 10, a: 'end' }))
  if (ultimas.length === 0) P(txt(RX + 10, RY + 38, T.registro.vacio, { c: COLOR.dim, fs: 10 }))
  const tono = (t: ReturnType<typeof lineaRegistro>['tono']) =>
    t === 'ok' ? COLOR.ok : t === 'error' ? COLOR.err : t === 'advisor' ? COLOR.adv : t === 'regla' ? COLOR.amarillo : COLOR.haiku
  ultimas.forEach((entrada, i) => {
    const y = RY + 38 + i * 15
    const r = lineaRegistro(entrada, T)
    P(txt(RX + 10, y, hora(entrada.t), { c: COLOR.dim, fs: 10 }))
    P(txt(RX + 80, y, cabe(r.quien, 170, 10), { c: tono(r.tono), fs: 10, b: true }))
    // el motivo de un error no cabe en la última columna: usa también la de en medio
    if (entrada.evento === 'error') {
      P(txt(RX + 260, y, cabe(`${r.que} · ${r.detalle}`, RW - 270, 10), { c: COLOR.err, fs: 10 }))
      return
    }
    P(txt(RX + 260, y, cabe(r.que, 180, 10), { fs: 10 }))
    P(txt(RX + 450, y, cabe(r.detalle, RW - 460, 10), { c: COLOR.dim, fs: 10 }))
  })

  // ---- línea de estado tipo terminal
  const SY = RY + RH + 20
  const carpeta = o.cwd ? o.cwd.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? '' : ''
  P(`<text x="14" y="${SY}" font-size="11"><tspan fill="${COLOR.herr}">~/${esc(carpeta)} $</tspan><tspan fill="${COLOR.texto}"> claude --model ${esc(alias)}</tspan>${adv.consultas > 0 ? `<tspan fill="${COLOR.adv}"> --advisor</tspan>` : ''}</text>`)
  const ultimoVivo = corriendo[corriendo.length - 1]
  const subFam = ultimoVivo !== undefined ? familiaDeModelo(ultimoVivo.model) : 'haiku'
  const est = (et: string, v: string, c: string) => `<tspan fill="${COLOR.dim}">${et} </tspan><tspan fill="${c}">[${esc(v)}]</tspan>  `
  P(`<text x="14" y="${SY + 16}" font-size="10">${
    est(subFam, corriendo.length > 0 ? M.estado.trabajando : M.estado.quietos, corriendo.length > 0 ? COLOR.amarillo : COLOR.dim)
  }${est(M.estado.subagentes, `${corriendo.length}/${totalInv}`, COLOR.haiku)}${
    est(M.estado.advisor, advEsteTurno ? M.estado.consultado : adv.consultas > 0 ? M.estado.esperando : M.estado.sinUso, COLOR.adv)
  }${est(M.estado.contexto, contexto(o.contextoPct, o.ventana, T), COLOR.herr)}</text>`)

  const H = SY + 28
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">
<defs>
  <pattern id="rejilla" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#ffffff" stroke-opacity="0.035"/></pattern>
  <marker id="flecha" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#9aa1ad"/></marker>
  <filter id="glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  ${simbolos(ahora)}
</defs>
<rect width="${W}" height="${H}" fill="${COLOR.fondo}"/><rect width="${W}" height="${H}" fill="url(#rejilla)"/>
${partes.join('\n')}
</svg>`

  const alt = M.alt(modelo, ahoraTxt, corriendo.length, totalInv, totalHerr, adv.consultas)
  return { svg, alt, ancho: W, alto: H }
}
