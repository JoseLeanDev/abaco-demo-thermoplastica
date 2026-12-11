import { Fragment, useMemo, useState } from 'react'
import { useQuery } from 'react-query'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine } from 'recharts'
import { ArrowDownTrayIcon, ArrowsRightLeftIcon, ChevronRightIcon, ListBulletIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { endpoints } from '../../services/cfoApi'
import { Seccion, exportarExcel, fmtInt, fmtM, fmtMes, fmtQ, td, tooltipStyle } from '../compras/comun'
import { CLASE, fmtUnid, normalizar } from './datos'

// Movimiento del inventario mes a mes (kardex del ERP): con qué se abrió el mes, qué entró
// (compras, producción), qué salió (ventas, consumo en producción), ajustes y con qué cerró.

const CONCEPTOS = [
  { id: 'compra',  label: 'Compras',                 signo: +1, color: '#3b82f6' },
  { id: 'prod',    label: 'Producción',              signo: +1, color: '#06b6d4' },
  { id: 'venta',   label: 'Ventas',                  signo: -1, color: '#001639' },
  { id: 'consumo', label: 'Consumo en producción',   signo: -1, color: '#f59e0b' },
  { id: 'ajuste',  label: 'Ajustes (conteo, merma)', signo: 0,  color: '#94a3b8' },
  { id: 'otro',    label: 'Traslados y otros',       signo: 0,  color: '#cbd5e1' },
]

// Qué se muestra por artículo en la tabla de meses
const METRICAS = [
  { id: 'salidas',  label: 'Salidas (ventas + consumo)',   get: m => m.venta + m.consumo },
  { id: 'entradas', label: 'Entradas (compras + producción)', get: m => m.compra + m.prod },
  { id: 'compra',   label: 'Compras',                      get: m => m.compra },
  { id: 'venta',    label: 'Ventas',                       get: m => m.venta },
  { id: 'consumo',  label: 'Consumo en producción',        get: m => m.consumo },
  { id: 'saldo',    label: 'Saldo al cierre',              get: m => m.fin, saldo: true },
]

const PAGINA = 50
const vacio = () => ({ ini: 0, compra: 0, prod: 0, venta: 0, consumo: 0, ajuste: 0, otro: 0, neto: 0, fin: 0 })

// Meses de un artículo en una medida (u = unidades, q = quetzales). El saldo al cierre se
// reconstruye hacia atrás desde la existencia de hoy: cierre del último mes = hoy − lo que se
// movió después; cierre del mes anterior = cierre − neto del mes.
function mesesArticulo(f, movs, post, nMeses, med) {
  const ms = Array.from({ length: nMeses }, vacio)
  for (const r of movs || []) {
    const m = ms[r.mes]
    m.compra = r[`compra_${med}`]; m.prod = r[`prod_${med}`]
    m.venta = r[`venta_${med}`];   m.consumo = r[`consumo_${med}`]
    m.ajuste = r[`ajuste_${med}`]; m.neto = r[`neto_${med}`]
    m.otro = m.neto - (m.compra + m.prod - m.venta - m.consumo + m.ajuste)
    if (Math.abs(m.otro) < 0.01) m.otro = 0
  }
  const hoy = med === 'u' ? f.stock : (f.valor || f.stock * f.costo || 0)
  let fin = hoy - (post?.[med === 'u' ? 0 : 1] || 0)
  for (let i = nMeses - 1; i >= 0; i--) {
    ms[i].fin = fin
    ms[i].ini = fin - ms[i].neto
    fin = ms[i].ini
  }
  return ms
}

function sumarMeses(lista, nMeses) {
  const tot = Array.from({ length: nMeses }, vacio)
  for (const ms of lista) {
    for (let i = 0; i < nMeses; i++) for (const k in tot[i]) tot[i][k] += ms[i][k]
  }
  return tot
}

// Total del período: ventas, compras… se suman; el saldo inicial es el del primer mes y el final el del último
function totalPeriodo(ms) {
  const t = vacio()
  for (const m of ms) for (const k of ['compra', 'prod', 'venta', 'consumo', 'ajuste', 'otro', 'neto']) t[k] += m[k]
  t.ini = ms[0]?.ini || 0
  t.fin = ms[ms.length - 1]?.fin || 0
  return t
}

export default function TabMovimiento({ filas, rango }) {
  const [med, setMed] = useState('q')
  const [metrica, setMetrica] = useState('salidas')
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState(null)
  const [mostrar, setMostrar] = useState(PAGINA)

  const { data, isLoading, isError } = useQuery(
    ['inventario-movimiento', rango?.desde, rango?.hasta],
    () => endpoints.inventario.movimientoMensual(rango),
    { keepPreviousData: true, staleTime: 5 * 60 * 1000 }
  )
  const d = data?.data
  const meses = d?.meses || []
  const nMeses = meses.length

  // codigo → [{ mes, compra_u, … }]
  const porCodigo = useMemo(() => {
    const m = new Map()
    if (!d?.columnas) return m
    const cols = d.columnas
    for (const arr of d.filas) {
      const o = {}
      for (let i = 0; i < cols.length; i++) o[cols[i]] = arr[i]
      if (!m.has(o.codigo)) m.set(o.codigo, [])
      m.get(o.codigo).push(o)
    }
    return m
  }, [d])

  // Artículos del filtro de la página con sus meses en la medida elegida
  const articulos = useMemo(() => {
    if (!nMeses) return []
    return filas
      .filter(f => !f.solo_costo)
      .map(f => {
        const movs = porCodigo.get(f.codigo)
        const ms = mesesArticulo(f, movs, d.post?.[f.codigo], nMeses, med)
        return { f, ms, tot: totalPeriodo(ms), conMov: !!movs }
      })
  }, [filas, porCodigo, d, nMeses, med])

  const total = useMemo(() => sumarMeses(articulos.map(a => a.ms), nMeses), [articulos, nMeses])
  const totPeriodo = useMemo(() => totalPeriodo(total), [total])

  const fmt = med === 'q' ? fmtM : (n) => fmtUnid(n)
  const cero = med === 'q' ? 0.5 : 0.005 // por debajo de esto se muestra '—'
  const fmtLargo = med === 'q' ? fmtQ : (n) => `${fmtUnid(n)} u.`
  const serie = total.map((m, i) => ({
    mes: meses[i], compra: m.compra, prod: m.prod, venta: -m.venta, consumo: -m.consumo, fin: m.fin,
  }))

  const met = METRICAS.find(x => x.id === metrica)
  const lista = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    return articulos
      .filter(a => !palabras.length || palabras.every(p => normalizar(`${a.f.codigo} ${a.f.descripcion} ${a.f.proveedor || ''} ${a.f.sublinea}`).includes(p)))
      .map(a => {
        const vals = a.ms.map(met.get)
        return { ...a, vals, suma: met.saldo ? vals[vals.length - 1] : vals.reduce((s, v) => s + v, 0) }
      })
      .filter(a => a.vals.some(v => Math.abs(v) >= cero))
      .sort((x, y) => Math.abs(y.suma) - Math.abs(x.suma))
  }, [articulos, met, busqueda, cero])

  const exportar = () => {
    const filasX = []
    for (const a of articulos.filter(x => x.conMov || x.f.stock !== 0)) {
      const msU = mesesArticulo(a.f, porCodigo.get(a.f.codigo), d.post?.[a.f.codigo], nMeses, 'u')
      const msQ = mesesArticulo(a.f, porCodigo.get(a.f.codigo), d.post?.[a.f.codigo], nMeses, 'q')
      meses.forEach((mes, i) => filasX.push({ f: a.f, mes, u: msU[i], q: msQ[i] }))
    }
    const cols = [
      { label: 'Código', get: r => r.f.codigo },
      { label: 'Artículo', get: r => r.f.descripcion },
      { label: 'Categoría', get: r => r.f.categoria },
      { label: 'Subcategoría', get: r => r.f.subcategoria },
      { label: 'Sublínea', get: r => r.f.sublinea },
      { label: 'Tipo', get: r => CLASE[r.f.clase]?.label },
      { label: 'Mes', get: r => r.mes },
      ...[['u', 'unidades'], ['q', 'Q']].flatMap(([k, n]) => [
        { label: `Saldo inicial (${n})`, get: r => +r[k].ini.toFixed(2) },
        ...CONCEPTOS.map(c => ({ label: `${c.label} (${n})`, get: r => +r[k][c.id].toFixed(2) })),
        { label: `Saldo al cierre (${n})`, get: r => +r[k].fin.toFixed(2) },
      ]),
    ]
    exportarExcel(`inventario_movimiento_mensual_${rango?.desde || ''}_${rango?.hasta || ''}.xlsx`, cols, filasX)
  }

  if (isLoading) return <div className="card h-96 animate-pulse bg-[var(--bg-secondary)]" />
  if (isError || !d) return <div className="card p-10 text-center text-sm text-[var(--text-muted)]">No se pudo cargar el movimiento mensual.</div>

  const selectorMedida = (
    <div className="flex items-center gap-2">
      <div className="inline-flex rounded-lg border border-[var(--border-default)] p-0.5 text-xs">
        {[['q', 'Quetzales'], ['u', 'Unidades']].map(([k, l]) => (
          <button key={k} onClick={() => setMed(k)}
            className={`px-3 py-1 rounded-md font-medium ${med === k ? 'bg-[#001639] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
            {l}
          </button>
        ))}
      </div>
      <button onClick={exportar} className="btn-secondary py-1.5 text-xs flex items-center gap-1"><ArrowDownTrayIcon className="w-4 h-4" /> Excel</button>
    </div>
  )

  return (
    <div className="space-y-6">
      <Seccion
        icon={ArrowsRightLeftIcon}
        titulo="Movimiento mensual"
        leyenda="inv_movimiento"
        subtitulo={`${fmtInt(articulos.filter(a => a.conMov).length)} artículos con movimiento · ${med === 'q' ? 'en quetzales a costo' : 'en unidades (suma simple: puede mezclar metros, kilos o rollos)'}`}
        extra={selectorMedida}
      >
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={serie} stackOffset="sign" margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
            <XAxis dataKey="mes" tickFormatter={fmtMes} tick={{ fontSize: 12 }} stroke="var(--text-muted)" />
            <YAxis yAxisId="mov" tickFormatter={(v) => fmt(v)} tick={{ fontSize: 12 }} stroke="var(--text-muted)" width={64} />
            <YAxis yAxisId="saldo" orientation="right" tickFormatter={(v) => fmt(v)} tick={{ fontSize: 12 }} stroke="var(--text-muted)" width={64} />
            <ReferenceLine yAxisId="mov" y={0} stroke="var(--text-muted)" />
            <Tooltip
              contentStyle={tooltipStyle}
              labelFormatter={fmtMes}
              formatter={(v, name) => [fmtLargo(Math.abs(v)), name]}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {CONCEPTOS.slice(0, 4).map(c => (
              <Bar key={c.id} yAxisId="mov" dataKey={c.id} name={c.label} stackId="m" fill={c.color} />
            ))}
            <Line yAxisId="saldo" dataKey="fin" name="Saldo al cierre (eje derecho)" type="monotone" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="text-xs text-[var(--text-muted)] mt-1">Arriba de cero lo que entró, abajo lo que salió.</p>

        <div className="overflow-x-auto -mx-5 mt-4">
          <TablaMeses meses={meses} ms={total} tot={totPeriodo} fmt={fmt} cero={cero} />
        </div>
      </Seccion>

      <Seccion
        icon={ListBulletIcon}
        titulo="Por artículo"
        subtitulo={`${fmtInt(lista.length)} artículos · clic en uno para ver su movimiento completo`}
        sinPadding
      >
        <div className="px-5 pb-4 flex items-center gap-2 flex-wrap">
          <div className="relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text" value={busqueda}
              onChange={(e) => { setBusqueda(e.target.value); setMostrar(PAGINA) }}
              onKeyDown={(e) => e.key === 'Escape' && setBusqueda('')}
              placeholder="Código, artículo, proveedor o sublínea…"
              className="input py-1.5 pl-8 text-sm w-72 max-w-full"
            />
          </div>
          <select value={metrica} onChange={(e) => { setMetrica(e.target.value); setMostrar(PAGINA) }} className="input py-1.5 text-sm w-auto max-w-full">
            {METRICAS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--bg-secondary)] border-y border-[var(--border-default)]">
              <tr className="text-xs uppercase text-[var(--text-muted)]">
                <th className="px-3 py-2 text-left font-medium sticky left-0 bg-[var(--bg-secondary)] z-10">Artículo</th>
                {meses.map(m => <th key={m} className="px-3 py-2 text-right font-medium whitespace-nowrap">{fmtMes(m)}</th>)}
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{met.saldo ? 'Al cierre' : 'Total'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {lista.length === 0 && (
                <tr><td colSpan={nMeses + 2} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                  {busqueda ? `Ningún artículo coincide con "${busqueda}".` : 'Sin movimiento en el filtro.'}
                </td></tr>
              )}
              {lista.slice(0, mostrar).map(a => {
                const open = abierto === a.f.codigo
                return (
                  <Fragment key={a.f.codigo}>
                    <tr onClick={() => setAbierto(open ? null : a.f.codigo)} className={`cursor-pointer hover:bg-[var(--bg-secondary)] ${open ? 'bg-[var(--bg-secondary)]' : ''}`}>
                      <td className={`${td} max-w-[300px] sticky left-0 bg-[var(--bg-primary)] z-10`}>
                        <div className="flex items-start gap-1.5">
                          <ChevronRightIcon className={`w-3.5 h-3.5 mt-1 shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-90' : ''}`} />
                          <div className="min-w-0">
                            <p className="font-medium truncate" title={a.f.descripcion}>{a.f.descripcion}</p>
                            <p className="text-xs text-[var(--text-muted)] truncate">{a.f.codigo} · {CLASE[a.f.clase]?.corto} · {a.f.sublinea}</p>
                          </div>
                        </div>
                      </td>
                      {a.vals.map((v, i) => (
                        <td key={i} className={`${td} text-right tabular-nums ${Math.abs(v) < cero ? 'text-[var(--text-muted)]' : ''}`}>
                          {Math.abs(v) < cero ? '—' : fmt(v)}
                        </td>
                      ))}
                      <td className={`${td} text-right tabular-nums font-semibold`}>{fmt(a.suma)}</td>
                    </tr>
                    {open && (
                      <tr className="bg-[var(--bg-secondary)]">
                        <td colSpan={nMeses + 2} className="p-0">
                          <div className="sticky left-0 max-w-[min(100vw-6rem,1100px)] py-2 overflow-x-auto">
                            <TablaMeses meses={meses} ms={a.ms} tot={a.tot} fmt={fmt} cero={cero} compacta />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        {lista.length > mostrar && (
          <div className="px-5 py-3 border-t border-[var(--border-default)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Mostrando {fmtInt(mostrar)} de {fmtInt(lista.length)}</span>
            <button onClick={() => setMostrar(m => m + PAGINA * 2)} className="text-[var(--accent-blue)] hover:underline">Mostrar más</button>
          </div>
        )}
      </Seccion>
    </div>
  )
}

// Saldo inicial → entradas → salidas → ajustes → saldo al cierre, un mes por columna
function TablaMeses({ meses, ms, tot, fmt, cero, compacta }) {
  const hayOtro = ms.some(m => Math.abs(m.otro) >= cero)
  const filasT = [
    { k: 'ini', label: 'Saldo inicial', fuerte: true },
    ...CONCEPTOS.filter(c => c.id !== 'otro' || hayOtro).map(c => ({ k: c.id, label: c.label, signo: c.signo, color: c.color })),
    { k: 'fin', label: 'Saldo al cierre', fuerte: true },
  ]
  const cel = compacta ? 'px-3 py-1 text-xs whitespace-nowrap' : 'px-3 py-1.5 text-sm whitespace-nowrap'
  // Efecto sobre la existencia: + entró, − salió (ventas y consumo vienen positivos = salió)
  const efecto = (r, v) => {
    const e = r.signo === -1 ? -v : v
    return `${e > 0 ? '+' : '−'}${fmt(Math.abs(e))}`
  }
  return (
    <table className="w-full">
      <thead>
        <tr className="text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-default)]">
          <th className={`${cel} text-left font-medium`}></th>
          {meses.map(m => <th key={m} className={`${cel} text-right font-medium`}>{fmtMes(m)}</th>)}
          <th className={`${cel} text-right font-medium`}>Período</th>
        </tr>
      </thead>
      <tbody>
        {filasT.map(r => (
          <tr key={r.k} className={r.fuerte ? 'font-semibold' : ''}>
            <td className={`${cel} text-left ${r.fuerte ? '' : 'text-[var(--text-secondary)]'}`}>
              <span className="inline-flex items-center gap-1.5">
                {r.color && <span className="w-2 h-2 rounded-sm" style={{ background: r.color }} />}
                {r.label}
              </span>
            </td>
            {[...ms, tot].map((m, i) => {
              const v = m[r.k]
              return (
                <td key={i} className={`${cel} text-right tabular-nums ${i === ms.length ? 'border-l border-[var(--border-default)]' : ''} ${!r.fuerte && Math.abs(v) < cero ? 'text-[var(--text-muted)]' : ''}`}>
                  {r.fuerte ? fmt(v) : Math.abs(v) < cero ? '—' : efecto(r, v)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
