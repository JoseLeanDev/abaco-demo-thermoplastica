import { Link } from 'react-router-dom'
import { ResponsiveContainer, RadialBarChart, RadialBar, PolarAngleAxis } from 'recharts'
import { useCalificacionLineas } from '../../hooks/useCfoData'
import { usePeriodo } from '../../context/PeriodoContext'
import { Leyenda } from '../common/leyendas'

// ============================================================
// Calificación 0–100 de las líneas del gerente de línea (mismo lenguaje visual que el
// Health Score del briefing ejecutivo). El backend calcula todo con sus marcas.
// ============================================================

const colorNota = (grade) => {
  if (grade === 'excelente') return { fill: '#10b981', text: 'text-emerald-300' }
  if (grade === 'saludable') return { fill: '#22c55e', text: 'text-emerald-300' }
  if (grade === 'atencion')  return { fill: '#f59e0b', text: 'text-amber-300' }
  return { fill: '#ef4444', text: 'text-rose-300' }
}
const NOMBRE_NOTA = { excelente: 'Excelente', saludable: 'Saludable', atencion: 'Atención', critico: 'Crítico' }
// Semáforo de cada puntaje (igual que los pips del Health Score)
const semaforo = (v) => (v === null || v === undefined ? 'bg-white/20' : v >= 75 ? 'bg-emerald-400' : v >= 55 ? 'bg-amber-400' : 'bg-rose-400')

const signo = (n, d = 1, suf = '%') => (n === null || n === undefined ? null : `${n > 0 ? '+' : ''}${Number(n).toFixed(d)}${suf}`)
const fmtM = (n) => {
  const v = Number(n) || 0
  if (Math.abs(v) >= 1e6) return `Q${(v / 1e6).toFixed(1)}M`
  if (Math.abs(v) >= 1e3) return `Q${Math.round(v / 1e3)}k`
  return `Q${Math.round(v)}`
}

// Qué se muestra debajo de cada puntaje: la cifra real que lo produce
const DIMENSIONES = [
  { k: 'ventas',     label: 'Ventas',      valor: m => signo(m.delta_ventas_pct), sub: () => 'vs año ant.', link: '/ventas' },
  { k: 'margen',     label: 'Margen',      valor: m => (m.margen_pct === null ? null : `${m.margen_pct.toFixed(1)}%`), sub: m => signo(m.delta_margen_pp, 1, 'pp'), link: '/margenes' },
  { k: 'rotacion',   label: 'Rotación',    valor: m => (m.dias_inventario === null ? null : `${Math.round(m.dias_inventario)} d`), sub: () => 'de inventario', link: '/analisis/rotacion-inventario' },
  { k: 'inventario', label: 'Inv. quieto', valor: m => (m.pct_quieto === null ? null : `${Math.round(m.pct_quieto)}%`), sub: m => (m.valor_quieto ? fmtM(m.valor_quieto) : null), link: '/analisis/capital-inmovilizado' },
  { k: 'quiebres',   label: 'Quiebres',    valor: m => (m.pct_quiebre === null ? null : `${m.quiebres}`), sub: m => (m.articulos_recurrentes ? `de ${m.articulos_recurrentes} art.` : null), link: '/inventario' },
]

export default function CalificacionLineas({ lineas = [] }) {
  const { etiqueta } = usePeriodo()
  const { data, isLoading, error } = useCalificacionLineas()
  const d = data?.data
  const t = d?.total
  const color = colorNota(t?.grade)

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#001639] via-[#001a45] to-[#003a7a] p-6 text-white relative overflow-hidden">
      <div className="absolute inset-0 opacity-10 pointer-events-none"
           style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(255,255,255,0.4) 0%, transparent 40%), radial-gradient(circle at 80% 70%, rgba(59,130,246,0.3) 0%, transparent 50%)' }} />
      <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-medium flex items-center gap-1">
            Calificación de tus líneas <Leyenda k="calificacion_linea" claro />
          </p>
          <h2 className={`${lineas.length > 1 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'} font-bold mt-1 tracking-tight text-white`}>
            {lineas.length ? lineas.join(' · ') : 'Tus líneas'}
          </h2>
          <p className="text-sm text-white/60 mt-1">{etiqueta} · vs. mismo período del año anterior</p>
        </div>

        {isLoading && !d ? (
          <div className="flex items-center gap-4 animate-pulse">
            <div className="w-24 h-24 rounded-full border-8 border-white/10" />
            <p className="text-sm text-white/50">Calculando la calificación…</p>
          </div>
        ) : error || !t ? (
          <p className="text-sm text-rose-300">No se pudo calcular la calificación.</p>
        ) : (
          <div className="flex items-center flex-wrap gap-x-8 gap-y-4 xl:justify-end">
            <div className="flex items-center gap-4">
              <div className="relative w-24 h-24 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ value: t.score || 0, fill: color.fill }]} startAngle={90} endAngle={-270}>
                    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                    <RadialBar dataKey="value" cornerRadius={12} background={{ fill: 'rgba(255,255,255,0.1)' }} />
                  </RadialBarChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className={`text-2xl font-bold tabular-nums ${color.text}`}>{t.score ?? '—'}</span>
                  <span className="text-[9px] uppercase tracking-wider text-white/50">/100</span>
                </div>
              </div>
              <div>
                <p className={`text-lg font-semibold ${color.text}`}>{NOMBRE_NOTA[t.grade] || '—'}</p>
                <p className="text-xs text-white/50 mt-1 whitespace-nowrap flex items-center gap-1">Compuesto de 5 dimensiones <Leyenda k="calificacion_componentes" claro /></p>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-x-6 gap-y-3 shrink-0">
              {DIMENSIONES.map(dim => <Pip key={dim.k} dim={dim} m={t} v={t.componentes?.[dim.k]} />)}
            </div>
          </div>
        )}
      </div>

      {/* Una fila por línea cuando el gerente tiene varias */}
      {d?.lineas?.length > 1 && (
        <div className="relative mt-6 border-t border-white/10 pt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-white/40">
                <th className="text-left font-medium py-1.5 pr-3">Línea</th>
                <th className="text-right font-medium py-1.5 px-3">Ventas</th>
                <th className="text-center font-medium py-1.5 px-3">Calificación</th>
                {DIMENSIONES.map(dim => <th key={dim.k} className="text-left font-medium py-1.5 px-3">{dim.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {d.lineas.map(l => {
                const c = colorNota(l.grade)
                return (
                  <tr key={l.linea} className="border-t border-white/5">
                    <td className="py-2 pr-3 font-semibold text-white/90 whitespace-nowrap">{l.linea}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-white/70 whitespace-nowrap">{fmtM(l.ventas)}</td>
                    <td className="py-2 px-3 text-center">
                      <span className={`inline-block min-w-[2.5rem] px-2 py-0.5 rounded-md font-bold tabular-nums bg-white/10 ${c.text}`}>{l.score ?? '—'}</span>
                    </td>
                    {DIMENSIONES.map(dim => {
                      const v = l.componentes?.[dim.k]
                      return (
                        <td key={dim.k} className="py-2 px-3 whitespace-nowrap">
                          <span className="flex items-center gap-1.5 tabular-nums text-white/80">
                            <span className={`w-2 h-2 rounded-full ${semaforo(v)}`} />
                            {v === null || v === undefined ? <span className="text-white/30">N/D</span> : dim.valor(l)}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Pip({ dim, m, v }) {
  const sinDato = v === null || v === undefined
  const alto = sinDato ? 0 : v
  const sub = sinDato ? null : dim.sub(m)
  return (
    <Link to={dim.link} className="flex items-start gap-2 text-[10px] min-w-[4.5rem] group">
      <div className="w-1.5 h-8 bg-white/10 rounded overflow-hidden mt-0.5 shrink-0">
        <div className={`w-full ${semaforo(v)}`} style={{ height: `${alto}%`, marginTop: `${100 - alto}%` }} />
      </div>
      <div>
        <p className="text-white/80 tabular-nums font-semibold text-xs">{sinDato ? '—' : v}</p>
        <p className="text-white/40 uppercase tracking-wide group-hover:text-white/70">{dim.label}</p>
        <p className="text-white/70 tabular-nums mt-0.5">{sinDato ? 'N/D' : (dim.valor(m) ?? '—')}</p>
        {sub && <p className="text-white/40 tabular-nums">{sub}</p>}
      </div>
    </Link>
  )
}
