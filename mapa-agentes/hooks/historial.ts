// Historial por proyecto, guardado en `$.store` (un archivo JSON local del plugin).
//
// Modelo de datos (v2):
// - Grano: una EJECUCIÓN del proceso (sessionId + hora de inicio), no una sesión. Con
//   `claude --resume` el sessionId se repite pero los contadores vuelven a cero; con la
//   sesión como clave, la reanudación sobrescribiría lo anterior con números menores.
// - Una clave por ejecución: `ejec:<proyecto>|<sessionId>:<inicio>`. Cada proceso escribe
//   solo la suya, así que dos ventanas en el mismo proyecto no se pisan. En la v1 todas
//   compartían una clave por proyecto, con lectura, cambio y escritura sin bloqueo.
// - Proyecto: el repositorio de git, no la carpeta. Una subcarpeta y los worktrees suman
//   al mismo; fuera de git, es la carpeta.
// - La clave lleva el proyecto y la hora de inicio: la retención se decide con la lista de
//   claves, sin leer los valores ni mantener un índice compartido.
// - Se guarda el resumen de cada ejecución y se agrega al leer: otra métrica sale de los
//   mismos datos, sin migrar nada.
// - Solo conteos: ni descripciones, ni prompts, ni resultados.
import type { Agregado, ResumenEjecucion } from '../types'

export const VERSION_HISTORIAL = 2
export const MAX_EJECUCIONES = 50
export const MAX_PROYECTOS = 30
const PREFIJO = 'ejec:'

/** "D:\\Workspace\\X\\" → "d:/workspace/x": en Windows es la misma carpeta */
export const normalizarRuta = (ruta: string) => {
  const r = ruta.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-zA-Z]:/.test(r) ? r.toLowerCase() : r
}

/** Todos los worktrees de un repositorio comparten esta carpeta. */
export const ARGV_GIT = ['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'] as const

/**
 * Lo que respondió `ARGV_GIT` → el proyecto: "D:/x/.git" → "d:/x". En un submódulo o un
 * repositorio bare la carpeta no termina en "/.git"; se usa tal cual, porque también es
 * única por repositorio.
 */
export const proyectoDeGit = (salida: string): string | null => {
  const dir = normalizarRuta(salida.trim())
  return dir === '' ? null : dir.replace(/\/\.git$/, '')
}

export const claveEjecucion = (proyecto: string, id: string) => `${PREFIJO}${proyecto}|${id}`

/** Las partes de una clave; null si no es de una ejecución. Una ruta de Linux puede llevar "|"; el id, no. */
export const partesDeClave = (clave: string): { proyecto: string; inicio: number } | null => {
  const barra = clave.lastIndexOf('|')
  if (!clave.startsWith(PREFIJO) || barra < 0) return null
  const inicio = Number(clave.slice(clave.lastIndexOf(':') + 1))
  return Number.isFinite(inicio) ? { proyecto: clave.slice(PREFIJO.length, barra), inicio } : null
}

export const clavesDe = (claves: readonly string[], proyecto: string) =>
  claves.filter(k => partesDeClave(k)?.proyecto === proyecto)

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const esConteo = (x: unknown): x is Record<string, number> =>
  typeof x === 'object' && x !== null && Object.values(x).every(num)

const resumenValido = (r: unknown): r is ResumenEjecucion => {
  if (typeof r !== 'object' || r === null) return false
  const e = r as Record<string, unknown>
  return typeof e.sesion === 'string' && typeof e.modelo === 'string' && num(e.inicio) && num(e.fin) &&
    num(e.fallidos) && num(e.advisor) && esConteo(e.herramientas) && esConteo(e.agentes)
}

/** Lo que se guarda bajo cada clave; `v` es la versión del esquema. */
export const empaquetar = (resumen: ResumenEjecucion) => ({ v: VERSION_HISTORIAL, resumen })

/** Lo que haya en el store, validado: otra versión o basura cuentan como si no existiera. */
export const leerEjecucion = (valor: unknown): ResumenEjecucion | null => {
  if (typeof valor !== 'object' || valor === null) return null
  const { v, resumen } = valor as { v?: unknown; resumen?: unknown }
  return v === VERSION_HISTORIAL && resumenValido(resumen) ? resumen : null
}

/**
 * Qué claves sobran: las ejecuciones más viejas de cada proyecto y los proyectos que llevan
 * más tiempo sin abrirse. `propia` nunca sobra.
 */
export const sobrantes = (claves: readonly string[], propia: string, maxEjec = MAX_EJECUCIONES, maxProy = MAX_PROYECTOS): string[] => {
  const inicioDe = (k: string) => (k === propia ? Infinity : (partesDeClave(k)?.inicio ?? 0))
  const grupos = new Map<string, string[]>()
  for (const k of claves) {
    const p = partesDeClave(k)
    if (p !== null) grupos.set(p.proyecto, [...(grupos.get(p.proyecto) ?? []), k])
  }
  return [...grupos.values()]
    .map(ks => ks.sort((a, b) => inicioDe(b) - inicioDe(a)))
    .sort((a, b) => inicioDe(b[0] ?? '') - inicioDe(a[0] ?? ''))
    .flatMap((ks, i) => (i < maxProy ? ks.slice(maxEjec) : ks))
}

// ---------------------------------------------------------------- v1
// `historial:<carpeta>` → { v: 1, ejecuciones: { id: resumen } }, más un índice global.
export const INDICE_V1 = 'historial-indice'
const PREFIJO_V1 = 'historial:'
export const carpetaV1 = (clave: string) => (clave.startsWith(PREFIJO_V1) ? clave.slice(PREFIJO_V1.length) : null)

/** Las ejecuciones de una clave v1; una entrada mal formada se descarta sola. */
export const leerV1 = (valor: unknown): [string, ResumenEjecucion][] => {
  if (typeof valor !== 'object' || valor === null) return []
  const { v, ejecuciones } = valor as { v?: unknown; ejecuciones?: unknown }
  if (v !== 1 || typeof ejecuciones !== 'object' || ejecuciones === null) return []
  return Object.entries(ejecuciones).filter((par): par is [string, ResumenEjecucion] => resumenValido(par[1]))
}

// ---------------------------------------------------------------- totales
const sumar = (destino: Record<string, number>, origen: Record<string, number>) => {
  // hasOwn: un nombre como `constructor` no debe leer lo heredado de Object.prototype
  for (const [k, n] of Object.entries(origen)) destino[k] = (Object.hasOwn(destino, k) ? (destino[k] ?? 0) : 0) + n
}

/** Totales del proyecto: el equivalente de un GROUP BY sobre las ejecuciones guardadas. */
export const agregar = (lista: readonly ResumenEjecucion[]): Agregado => {
  const herramientas: Record<string, number> = {}
  const agentes: Record<string, number> = {}
  for (const r of lista) {
    sumar(herramientas, r.herramientas)
    sumar(agentes, r.agentes)
  }
  const sesiones = new Set(lista.map(r => r.sesion)).size
  const llamadas = Object.values(herramientas).reduce((s, n) => s + n, 0)
  return {
    sesiones,
    ejecuciones: lista.length,
    llamadas,
    porSesion: sesiones > 0 ? Math.round(llamadas / sesiones) : 0,
    subagentes: Object.values(agentes).reduce((s, n) => s + n, 0),
    fallidos: lista.reduce((s, r) => s + r.fallidos, 0),
    topAgentes: Object.entries(agentes).sort((a, b) => b[1] - a[1]).slice(0, 3),
    desde: lista.length > 0 ? Math.min(...lista.map(r => r.inicio)) : null,
  }
}
