import type { Familia } from '../types'

// Reglas de modelo por tipo de subagente:
//   opus   → pensar, analizar, planificar, revisar
//   sonnet → programar (todo lo que no cae en las otras dos)
//   haiku  → leer textos y explorar
// El orquestador no pasa por aquí: sigue con el modelo de la sesión.

const OPUS = /(^|[:_\s-])(plan|planner|planificador|architect|arquitecto|code-architect|reviewer|review|revisor|council|analy[sz]er|analista|evaluator|evaluador|auditor|spec-miner)([:_\s-]|$)/i
const HAIKU = /(^explore$|(^|[:_\s-])(explorer|explorador|web-fetch|claude-code-guide|docs-lookup|statusline-setup|search|buscador|lookup|reader|lector|scout)([:_\s-]|$))/i

export const familiaDeRegla = (tipo: string): Exclude<Familia, 'otro'> => {
  const nombre = tipo.includes(':') ? tipo.slice(tipo.indexOf(':') + 1) : tipo
  if (HAIKU.test(nombre)) return 'haiku'
  if (OPUS.test(nombre)) return 'opus'
  return 'sonnet'
}

export const familiaDeModelo = (model: string): Familia => {
  const m = model.toLowerCase()
  if (m.includes('opus')) return 'opus'
  if (m.includes('sonnet')) return 'sonnet'
  if (m.includes('haiku')) return 'haiku'
  return 'otro'
}

/** "claude-opus-5-5" → "Opus 5.5" */
export const modeloCorto = (m: string) => {
  const s = m
    .replace(/\[.*\]$/, '')
    .replace(/^claude-/, '')
    .replace(/-(\d+)-(\d+)$/, ' $1.$2')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
