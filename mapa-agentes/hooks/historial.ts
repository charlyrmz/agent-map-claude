// Historial por proyecto, guardado en `$.store` (un archivo JSON local del plugin).
//
// Modelo de datos:
// - Grano: una EJECUCIÓN del proceso (sessionId + hora de inicio), no una sesión. Con
//   `claude --resume` el sessionId se repite pero los contadores vuelven a cero; con la
//   sesión como clave, la reanudación sobrescribiría lo anterior con números menores.
// - Clave: `historial:<ruta del proyecto normalizada>`; el store es global al plugin.
// - Se guarda el resumen de cada ejecución y se agrega al leer: otra métrica sale de los
//   mismos datos, sin migrar nada.
// - Solo conteos: ni descripciones, ni prompts, ni resultados.
// - Tope global: un índice guarda la última actividad de cada proyecto y solo se
//   conservan los MAX_PROYECTOS más recientes (30 × 50 ejecuciones × ~1 KB ≈ 1.5 MB,
//   lejos de los 4 MiB del store).
// - Límite conocido: la fila de guardados es por proceso; dos ventanas en el mismo
//   proyecto pueden pisarse un guardado, que se repara en el siguiente.
import type { Agregado, Historial, ResumenEjecucion } from '../types'

export const VERSION_HISTORIAL = 1
export const MAX_EJECUCIONES = 50
export const MAX_PROYECTOS = 30
/** no empieza con `historial:`, así que no choca con ninguna clave de proyecto */
export const CLAVE_INDICE = 'historial-indice'

/** "D:\\Workspace\\X\\" → "d:/workspace/x": en Windows es la misma carpeta */
export const normalizarRuta = (ruta: string) => {
  const r = ruta.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-zA-Z]:/.test(r) ? r.toLowerCase() : r
}

export const claveProyecto = (cwd: string) => `historial:${normalizarRuta(cwd)}`

export const vacio = (): Historial => ({ v: VERSION_HISTORIAL, ejecuciones: {} })

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const esConteo = (x: unknown): x is Record<string, number> =>
  typeof x === 'object' && x !== null && Object.values(x).every(num)

/** Una entrada con la forma esperada; sin `fin` numérico, la retención ordenaría mal. */
const entradaValida = (r: unknown): r is ResumenEjecucion => {
  if (typeof r !== 'object' || r === null) return false
  const e = r as Record<string, unknown>
  return typeof e.sesion === 'string' && typeof e.modelo === 'string' && num(e.inicio) && num(e.fin) &&
    num(e.fallidos) && num(e.advisor) && esConteo(e.herramientas) && esConteo(e.agentes)
}

/**
 * Lo que haya en el store, validado: una versión desconocida o basura cuentan como vacío,
 * y una entrada mal formada se descarta sola, sin perder las demás.
 */
export const leerHistorial = (valor: unknown): Historial => {
  if (typeof valor !== 'object' || valor === null) return vacio()
  const h = valor as Partial<Historial>
  if (h.v !== VERSION_HISTORIAL || typeof h.ejecuciones !== 'object' || h.ejecuciones === null) return vacio()
  return { v: VERSION_HISTORIAL, ejecuciones: Object.fromEntries(Object.entries(h.ejecuciones).filter(([, r]) => entradaValida(r))) }
}

/** El índice `{ clave de proyecto: última actividad }`, validado. */
export const leerIndice = (valor: unknown): Record<string, number> =>
  typeof valor === 'object' && valor !== null
    ? Object.fromEntries(Object.entries(valor).filter(([k, n]) => k.startsWith('historial:') && num(n)))
    : {}

/** Anota la actividad de un proyecto y dice qué proyectos sobran (los menos recientes). */
export const registrarEnIndice = (indice: Record<string, number>, clave: string, fin: number, max = MAX_PROYECTOS) => {
  const orden = Object.entries({ ...indice, [clave]: fin }).sort((a, b) => b[1] - a[1])
  return { indice: Object.fromEntries(orden.slice(0, max)), borrar: orden.slice(max).map(([k]) => k) }
}

/**
 * Inserta o reemplaza el resumen de una ejecución (idempotente: guardar dos veces el
 * mismo resumen no duplica nada) y conserva solo las `max` más recientes por `fin`.
 */
export const upsert = (h: Historial, id: string, r: ResumenEjecucion, max = MAX_EJECUCIONES): Historial => {
  const todas = Object.entries({ ...h.ejecuciones, [id]: r })
  const recientes = todas.sort((a, b) => b[1].fin - a[1].fin).slice(0, max)
  return { v: VERSION_HISTORIAL, ejecuciones: Object.fromEntries(recientes) }
}

const sumar = (destino: Record<string, number>, origen: Record<string, number>) => {
  // hasOwn: un nombre como `constructor` no debe leer lo heredado de Object.prototype
  for (const [k, n] of Object.entries(origen)) destino[k] = (Object.hasOwn(destino, k) ? (destino[k] ?? 0) : 0) + n
}

/** Totales del proyecto: el equivalente de un GROUP BY sobre las ejecuciones guardadas. */
export const agregar = (h: Historial): Agregado => {
  const lista = Object.values(h.ejecuciones)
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
