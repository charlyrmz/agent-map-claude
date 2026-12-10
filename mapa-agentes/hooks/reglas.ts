import type { Familia } from '../types'

// Reglas de modelo por tipo de subagente:
//   opus   → pensar, analizar, planificar, revisar
//   sonnet → programar (todo lo que no cae en las otras dos)
//   haiku  → leer textos y explorar
//   fable  → ninguna regla de fábrica: cuesta el doble que opus, así que solo se usa si
//            se pide al lanzar o se elige en /config
// El orquestador no pasa por aquí: sigue con el modelo de la sesión.
//
// Desde /config (userConfig del plugin.json) se pueden apagar, fijar la familia de un
// tipo con una asignación `tipo=familia` (prioridad sobre los patrones) y elegir la
// familia por defecto. Los patrones no se editan desde /config: una regex escrita a
// mano puede ser inválida o lentísima (ReDoS), y para cada caso basta una asignación.

type Fam = Exclude<Familia, 'otro'>
export const FAMILIAS: readonly Fam[] = ['fable', 'opus', 'sonnet', 'haiku']
const esFamilia = (x: string): x is Fam => (FAMILIAS as readonly string[]).includes(x)

export type ConfigReglas = {
  activas: boolean
  /** tipo en minúsculas → familia; sin prototipo, para que `constructor` no lea nada heredado */
  asignaciones: Record<string, Fam>
  porDefecto: Fam
  /** entradas mal escritas, para avisar en el registro */
  invalidas: string[]
}

export const REGLAS_POR_DEFECTO: ConfigReglas = { activas: true, asignaciones: {}, porDefecto: 'sonnet', invalidas: [] }

/** Las opciones de /config, validadas: lo mal escrito se ignora y se reporta, sin romper la carga. */
export const leerConfig = (options: Readonly<Record<string, unknown>> = {}): ConfigReglas => {
  // /config no dibuja campos de lista: es un texto separado por comas (se acepta también una lista)
  const crudo = options.asignaciones
  const lista = Array.isArray(crudo) ? crudo.map(String) : typeof crudo === 'string' ? [crudo] : []
  const asignaciones: Record<string, Fam> = Object.create(null)
  const invalidas: string[] = []
  for (const item of lista.flatMap(s => s.split(','))) {
    const texto = item.trim()
    if (texto === '') continue
    const m = /^([^=\s]+)\s*=\s*([a-z]+)$/i.exec(texto)
    const tipo = m?.[1]?.toLowerCase()
    const fam = m?.[2]?.toLowerCase()
    if (tipo !== undefined && fam !== undefined && esFamilia(fam)) asignaciones[tipo] = fam
    else invalidas.push(texto)
  }
  const pd = String(options.familia_por_defecto ?? 'sonnet').toLowerCase()
  return { activas: options.reglas_activas !== false, asignaciones, porDefecto: esFamilia(pd) ? pd : 'sonnet', invalidas }
}

const OPUS = /(^|[:_\s-])(plan|planner|planificador|architect|arquitecto|code-architect|reviewer|review|revisor|council|analy[sz]er|analista|evaluator|evaluador|auditor|spec-miner)([:_\s-]|$)/i
const HAIKU = /(^explore$|(^|[:_\s-])(explorer|explorador|web-fetch|claude-code-guide|docs-lookup|statusline-setup|search|buscador|lookup|reader|lector|scout)([:_\s-]|$))/i

export const familiaDeRegla = (tipo: string, porDefecto: Fam = 'sonnet'): Fam => {
  const nombre = tipo.includes(':') ? tipo.slice(tipo.indexOf(':') + 1) : tipo
  if (HAIKU.test(nombre)) return 'haiku'
  if (OPUS.test(nombre)) return 'opus'
  return porDefecto
}

/**
 * El aviso de las asignaciones mal escritas, que el panel dibuja tal cual: se calcula de
 * las opciones, sin escribir estado desde el dibujo. Vacío si no hay ninguna.
 */
export const avisoAjustes = (invalidas: readonly string[]) =>
  invalidas.length === 0 ? '' : `⚙ ${invalidas.length === 1 ? 'asignación ignorada' : `${invalidas.length} asignaciones ignoradas`}: ${invalidas.join(', ')}`

/** La familia que tocaría a un tipo: su asignación; si no hay, el patrón o la por defecto. */
export const familiaPrevista = (tipo: string, cfg: ConfigReglas = REGLAS_POR_DEFECTO): { familia: Fam; deAjuste: boolean } => {
  const asignada = cfg.asignaciones[tipo.toLowerCase()]
  return asignada !== undefined ? { familia: asignada, deAjuste: true } : { familia: familiaDeRegla(tipo, cfg.porDefecto), deAjuste: false }
}

export const familiaDeModelo = (model: string): Familia => {
  const m = model.toLowerCase()
  if (m.includes('fable')) return 'fable'
  if (m.includes('opus')) return 'opus'
  if (m.includes('sonnet')) return 'sonnet'
  if (m.includes('haiku')) return 'haiku'
  return 'otro'
}

/**
 * true si el motor resolvió otra familia que la pedida. Si alguna de las dos no es una
 * familia conocida (`inherit`, un modelo de otro proveedor) no se puede afirmar: false.
 * La misma familia con otra versión cuenta como respetada: el motor puede cambiar un
 * alias por el modelo del orquestador de esa familia.
 */
export const familiaNoRespetada = (pedido: string, resuelto: string): boolean => {
  const a = familiaDeModelo(pedido)
  const b = familiaDeModelo(resuelto)
  return a !== 'otro' && b !== 'otro' && a !== b
}

/** "claude-opus-5-5" → "Opus 5.5" */
export const modeloCorto = (m: string) => {
  const s = m
    .replace(/\[.*\]$/, '')
    .replace(/^claude-/, '')
    .replace(/-(\d+)-(\d+)$/, ' $1.$2')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
