import { useEffect, useState } from 'react'
import { useQuery } from 'react-query'
import { Link, useNavigate } from 'react-router-dom'
import { endpoints } from '../services/cfoApi'
import { usePeriodo } from '../context/PeriodoContext'
import { PeriodoActivo } from '../components/common/FiltroPeriodo'
import { Leyenda } from '../components/common/leyendas'
import ThOrden from '../components/common/ThOrden'
import {
  ArrowTrendingUpIcon,
  ArrowLeftIcon,
  ArrowDownTrayIcon,
  MagnifyingGlassIcon,
  ClockIcon,
  BuildingOfficeIcon,
  ExclamationCircleIcon,
  CheckCircleIcon,
  UserGroupIcon,
  ChartBarIcon,
  ChevronRightIcon
} from '@heroicons/react/24/outline'
import { exportarExcel, traerTodo } from '../services/excel'
import { dec2 } from '../components/analisis/formato'

const fmtQ = (n) => `Q${(Number(n) || 0).toLocaleString('es-GT', { maximumFractionDigits: 2 })}`
const fmtM = (n) => {
  const v = Number(n) || 0
  if (Math.abs(v) >= 1e6) return `Q${(v / 1e6).toFixed(1)}M`
  if (Math.abs(v) >= 1e3) return `Q${Math.round(v / 1e3)}k`
  return fmtQ(v)
}
// Montos en la moneda indicada ('US$' o Q). Con filtro de dólares el backend ya los manda en US$.
const fmtMon = (n, m) => (m === 'US$'
  ? `US$${(Number(n) || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : fmtQ(n))
const MONEDAS = [
  { id: '',    label: 'Todas' },
  { id: 'Q',   label: 'Quetzales' },
  { id: 'US$', label: 'Dólares' },
]
const fmtDate = (d) => {
  if (!d) return '—'
  const s = typeof d === 'string' ? d : String(d)
  return s.slice(0, 10)
}

const badgeForDias = (dias) => {
  if (dias <= 0) return { label: 'Al corriente', color: 'badge-success', icon: CheckCircleIcon }
  if (dias <= 30) return { label: `${dias}d`,      color: 'badge-warning', icon: ClockIcon }
  if (dias <= 60) return { label: `${dias}d`,      color: 'badge-warning', icon: ExclamationCircleIcon }
  return                       { label: `${dias}d`, color: 'badge-danger',  icon: ExclamationCircleIcon }
}

// Filtros de la vista por cliente
const FILTROS_CLI = [
  { id: 'todos',     label: 'Todos los clientes',        f: () => true },
  { id: 'saldo',     label: 'Con saldo',                 f: r => r.saldo > 0 },
  { id: 'vencido',   label: 'Con saldo vencido',         f: r => r.vencido > 0 },
  { id: 'sin_saldo', label: 'Sin saldo',                 f: r => !(r.saldo > 0) },
  { id: 'compras',   label: 'Con compras en el período', f: r => r.compras > 0 },
]

// Tramos de antigüedad: barras del aging y filtro de la tabla. En documentos filtra el
// backend; en clientes, los que tienen saldo en ese tramo.
const BUCKETS = [
  { key: 'al_corriente', label: 'Por vencer',         corto: 'Por vencer', campo: 'por_vencer', color: 'bg-emerald-500' },
  { key: '_30_dias',     label: '1-30 días vencido',  corto: '1-30 días',  campo: 'v1a30',      color: 'bg-amber-500' },
  { key: '_60_dias',     label: '31-60 días vencido', corto: '31-60 días', campo: 'v31a60',     color: 'bg-orange-500' },
  { key: '_90_dias',     label: '60+ días vencido',   corto: '60+ días',   campo: 'mas_60',     color: 'bg-rose-500' },
]

// Columnas del Excel
const COLUMNAS_CXC_CLIENTES = [
  { label: 'Código', get: r => r.codigo_cliente },
  { label: 'Cliente', get: r => r.cliente },
  { label: 'Sector', get: r => r.sector },
  { label: 'Documentos', get: r => r.documentos },
  { label: 'Saldo', get: r => Number(r.saldo).toFixed(2) },
  { label: 'Saldo en documentos US$ (US$)', get: r => Number(r.saldo_usd || 0).toFixed(2) },
  { label: 'Saldo en documentos US$ (equivalente Q)', get: r => Number(r.saldo_usd_q || 0).toFixed(2) },
  { label: '% del total', get: r => r.pct_saldo },
  { label: 'Vencido', get: r => Number(r.vencido).toFixed(2) },
  { label: 'Documentos vencidos', get: r => r.documentos_vencidos },
  { label: 'Atraso máximo (días)', get: r => r.atraso_max },
  { label: 'Días de crédito', get: r => r.dias_credito },
  { label: 'Días reales de pago', get: r => r.dias_pago },
  { label: '% pagado a tiempo', get: r => r.pct_a_tiempo },
  { label: 'Compras del período (sin IVA)', get: r => r.compras.toFixed(2) },
  { label: 'Compras año anterior (sin IVA)', get: r => r.compras_prev.toFixed(2) },
  { label: 'Última compra', get: r => r.ultima_compra },
]
const COLUMNAS_CXC_DOCS = [
  { label: 'Código cliente', get: r => r.codigo_cliente },
  { label: 'Cliente', get: r => r.cliente },
  { label: 'Forma de pago', get: r => r.forma_pago },
  { label: 'Sucursal', get: r => r.sucursal || r.codigo_sucursal },
  { label: 'Vendedor', get: r => r.vendedor },
  { label: 'Documento', get: r => `${r.tipo_documento} ${r.documento}` },
  { label: 'Emisión', get: r => r.fecha_emision && String(r.fecha_emision).slice(0, 10) },
  { label: 'Vencimiento', get: r => r.fecha_vencimiento && String(r.fecha_vencimiento).slice(0, 10) },
  { label: 'Días de atraso', get: r => r.dias_atraso },
  { label: 'Moneda', get: r => r.moneda },
  { label: 'Tasa', get: r => r.tasa },
  { label: 'Saldo en moneda del documento', get: r => r.saldo_original.toFixed(2) },
  { label: 'Saldo (Q)', get: r => r.saldo_total.toFixed(2) },
  { label: 'Por vencer', get: r => r.porvencer.toFixed(2) },
  { label: 'Vencido', get: r => r.vencido.toFixed(2) },
  { label: '1-30', get: r => r.v30.toFixed(2) },
  { label: '31-60', get: r => r.v31a60.toFixed(2) },
  { label: '61-90', get: r => r.v61a90.toFixed(2) },
  { label: '91-120', get: r => r.v91a120.toFixed(2) },
  { label: '+120', get: r => r.v120.toFixed(2) },
  { label: 'Días crédito (ficha)', get: r => r.dias_credito_ficha },
  { label: 'Días según facturas', get: r => r.dias_segun_facturas },
  { label: 'Estado', get: r => r.estado_cxc },
]

export default function CuentasPorCobrar() {
  const [busqueda, setBusqueda] = useState('')
  const [bucket, setBucket]     = useState('todos')
  const [vista, setVista]       = useState('clientes') // 'clientes' | 'documentos'
  const [filtroCli, setFiltroCli] = useState('todos')
  const [moneda, setMoneda]     = useState('') // '' = todas (en Q) | 'Q' | 'US$'
  const navigate = useNavigate()
  const irACliente = (id) => navigate(`/tesoreria/cuentas-por-cobrar/cliente/${id}`)

  const { params: periodo } = usePeriodo()
  const conMoneda = moneda ? { moneda } : {}
  const { data: cxcData, isLoading: loadingResumen } = useQuery(
    ['cxc', periodo, moneda], () => endpoints.tesoreria.cxc({ ...periodo, ...conMoneda }), { keepPreviousData: true }
  )

  const [orden, setOrden] = useState({ k: 'saldo', dir: 'desc' })
  const detalleParams = { limit: 500, offset: 0, busqueda, bucket, orden: orden.k, dir: orden.dir, ...periodo, ...conMoneda }
  const { data: detalleData, isLoading: loadingDetalle, isFetching } = useQuery(
    ['cxc-detalle', busqueda, bucket, orden, periodo, moneda],
    () => endpoints.tesoreria.cxcDetalle(detalleParams),
    { keepPreviousData: true, enabled: vista === 'documentos' }
  )
  const { data: clientesData, isLoading: loadingClientes, isFetching: fetchingClientes } = useQuery(
    ['cxc-clientes', busqueda, periodo, moneda],
    () => endpoints.tesoreria.cxcClientes({ busqueda, ...periodo, ...conMoneda }),
    { keepPreviousData: true, enabled: vista === 'clientes' }
  )
  const todosCli = clientesData?.data?.filas || []
  const tramo = BUCKETS.find(b => b.key === bucket) || null
  const clientes = todosCli.filter(FILTROS_CLI.find(f => f.id === filtroCli).f).filter(r => !tramo || r[tramo.campo] > 0)

  const resumen       = cxcData?.data || {}
  const distribucion  = resumen.distribucion_aging || {}
  const totalFacturas = resumen.facturas || 0
  // Moneda en que vienen los montos del resumen (la del filtro; sin filtro, quetzales)
  const unidad = resumen.moneda === 'US$' ? 'US$' : 'Q'
  const f = (n) => fmtMon(n, unidad)
  const porMoneda = resumen.por_moneda || []
  const totalQ = porMoneda.reduce((t, m) => t + m.saldo_q, 0)

  const ord = { orden, setOrden }
  const filas = detalleData?.data?.filas || []
  const totalFilas   = detalleData?.data?.total_filas || 0
  const sumaFiltrada = detalleData?.data?.suma_saldo || 0
  const sumaOriginal = detalleData?.data?.suma_saldo_original

  // Exporta la vista activa (clientes o documentos) con la búsqueda y el filtro de antigüedad
  const [exportando, setExportando] = useState(false)
  const exportar = async () => {
    setExportando(true)
    try {
      const corte = periodo.hasta || 'hoy'
      if (vista === 'clientes') {
        const cols = moneda ? COLUMNAS_CXC_CLIENTES.map(c => ['Saldo', 'Vencido'].includes(c.label) ? { ...c, label: `${c.label} (${moneda})` } : c) : COLUMNAS_CXC_CLIENTES
        await exportarExcel(`cxc_clientes${moneda ? `_${moneda === 'US$' ? 'usd' : 'q'}` : ''}_${corte}.xlsx`, cols, clientes, { hoja: 'Clientes' })
      } else {
        const docs = await traerTodo(endpoints.tesoreria.cxcDetalle, { busqueda, bucket, orden: orden.k, dir: orden.dir, ...periodo, ...conMoneda })
        await exportarExcel(`cxc_documentos${moneda ? `_${moneda === 'US$' ? 'usd' : 'q'}` : ''}_${corte}.xlsx`, COLUMNAS_CXC_DOCS, docs, { hoja: 'Documentos' })
      }
    } finally {
      setExportando(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Link
            to="/tesoreria"
            className="w-10 h-10 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-center transition-colors"
          >
            <ArrowLeftIcon className="w-5 h-5 text-[var(--text-muted)]" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#001639] flex items-center justify-center">
              <ArrowTrendingUpIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">Cuentas por Cobrar</h1>
              <p className="text-sm text-[var(--text-muted)]">
                {loadingResumen ? 'Cargando…' : <>{totalFacturas.toLocaleString()} documentos abiertos • atraso promedio {resumen.promedio_dias_cobro || 0} días <Leyenda k="atraso_promedio" /></>}
              </p>
              <PeriodoActivo nota="saldos de documentos emitidos en el período" className="mt-1" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap justify-end">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">Moneda <Leyenda k="cxc_moneda" /></span>
            <div className="flex rounded-lg border border-[var(--border-default)] overflow-hidden">
              {MONEDAS.map(m => (
                <button
                  key={m.id}
                  onClick={() => setMoneda(m.id)}
                  className={`px-3 py-1.5 text-sm font-medium ${moneda === m.id ? 'bg-[#001639] text-white' : 'hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)]'}`}
                >{m.label}</button>
              ))}
            </div>
          </div>
          <button onClick={exportar} disabled={exportando} className="btn-secondary flex items-center gap-2 disabled:opacity-60">
            <ArrowDownTrayIcon className="w-4 h-4" />
            {exportando ? 'Exportando…' : 'Exportar Excel'}
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card card-hover">
          <span className="kpi-label flex items-center gap-1">Total por Cobrar <Leyenda k="cxc_total" /></span>
          <p className="kpi-value">{f(resumen.total_cxc)}</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {totalFacturas.toLocaleString()} documentos
            {unidad === 'US$' && <> · ≈ {fmtQ(resumen.total_q)}</>}
          </p>
        </div>
        <div className="kpi-card card-hover">
          <span className="kpi-label flex items-center gap-1">Al Corriente (por vencer) <Leyenda k="por_vencer" /></span>
          <p className="kpi-value text-[var(--success)]">{f(distribucion.al_corriente?.monto)}</p>
          <p className="text-xs text-[var(--success)] mt-1">{distribucion.al_corriente?.porcentaje || 0}%</p>
        </div>
        <div className="kpi-card card-hover">
          <span className="kpi-label flex items-center gap-1">1-30 días vencido <Leyenda k="dias_vencido" /></span>
          <p className="kpi-value text-[var(--warning)]">{f(distribucion._30_dias?.monto)}</p>
          <p className="text-xs text-[var(--warning)] mt-1">{distribucion._30_dias?.porcentaje || 0}%</p>
        </div>
        <div className="kpi-card card-hover">
          <span className="kpi-label flex items-center gap-1">+60 días (riesgo) <Leyenda k="cxc_riesgo" /></span>
          <p className="kpi-value text-[var(--danger)]">{f(distribucion._90_dias?.monto)}</p>
          <p className="text-xs text-[var(--danger)] mt-1">Atención requerida</p>
        </div>
      </div>

      {/* Desglose por moneda: clic para filtrar */}
      {!moneda && porMoneda.length > 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {porMoneda.map(m => {
            const usd = m.moneda === 'US$'
            return (
              <button
                key={m.moneda}
                onClick={() => setMoneda(m.moneda)}
                className="card card-hover p-4 text-left flex items-start justify-between gap-4"
                title={`Ver solo documentos en ${usd ? 'dólares' : 'quetzales'}`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Documentos en {usd ? 'dólares (US$)' : 'quetzales (Q)'}
                  </p>
                  <p className="text-xl font-semibold tabular-nums mt-1">{fmtMon(m.saldo_original, m.moneda)}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {usd && <>≈ {fmtQ(m.saldo_q)} · </>}
                    {m.documentos.toLocaleString()} documentos · {m.clientes.toLocaleString()} clientes
                  </p>
                  {m.vencido_original > 0 && (
                    <p className="text-xs text-[var(--danger)] mt-0.5 tabular-nums">Vencido {fmtMon(m.vencido_original, m.moneda)}</p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-semibold tabular-nums text-[var(--text-secondary)]">
                    {totalQ > 0 ? Math.round(m.saldo_q / totalQ * 100) : 0}%
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">del total en Q</p>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Aging */}
      <div className="card">
        <div className="section-header">
          <ChartBarIcon className="w-5 h-5 text-[var(--text-muted)]" />
          <h2 className="font-semibold">Distribución por Antigüedad</h2>
          <Leyenda k="aging_cxc" />
          {moneda && <span className="text-xs text-[var(--text-muted)] ml-1">· solo documentos en {moneda === 'US$' ? 'dólares, montos en US$' : 'quetzales'}</span>}
        </div>
        <div className="p-5 pt-0 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pb-1">
            <span>Clic en un tramo para filtrar la tabla de abajo</span>
            {bucket !== 'todos' && (
              <button onClick={() => setBucket('todos')} className="text-[var(--accent-blue)] hover:underline">Quitar filtro</button>
            )}
          </div>
          {BUCKETS.map(r => {
            const val = distribucion[r.key]
            const activo = bucket === r.key
            const atenuado = bucket !== 'todos' && !activo
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => setBucket(activo ? 'todos' : r.key)}
                aria-pressed={activo}
                className={`w-full text-left space-y-2 rounded-lg px-3 py-2 -mx-3 transition-colors ${activo ? 'bg-[var(--bg-secondary)] ring-1 ring-[var(--border-default)]' : 'hover:bg-[var(--bg-secondary)]'} ${atenuado ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-sm ${activo ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>{r.label}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {f(val?.monto)} ({val?.porcentaje || 0}%)
                  </span>
                </div>
                <div className="h-3 bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${r.color} transition-all duration-700`}
                    style={{ width: `${val?.porcentaje || 0}%` }}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4">
        <div className="flex rounded-lg border border-[var(--border-default)] overflow-hidden shrink-0 self-start sm:self-auto">
          {[{ id: 'clientes', label: 'Por cliente' }, { id: 'documentos', label: 'Por documento' }].map(v => (
            <button
              key={v.id}
              onClick={() => setVista(v.id)}
              className={`px-4 py-2 text-sm font-medium ${vista === v.id ? 'bg-[#001639] text-white' : 'hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)]'}`}
            >{v.label}</button>
          ))}
        </div>
        <div className="relative flex-1 sm:min-w-[260px]">
          <MagnifyingGlassIcon className="w-5 h-5 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por cliente, código o número de documento…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="input w-full pl-12"
          />
        </div>
        {vista === 'clientes' && <select
          value={filtroCli}
          onChange={(e) => setFiltroCli(e.target.value)}
          className="input sm:w-auto shrink-0"
        >
          {FILTROS_CLI.map(f => (
            <option key={f.id} value={f.id}>{f.label} ({todosCli.filter(f.f).length})</option>
          ))}
        </select>}
        <select
          value={bucket}
          onChange={(e) => setBucket(e.target.value)}
          className="input sm:w-auto sm:min-w-[200px] shrink-0"
        >
          <option value="todos">Toda antigüedad</option>
          {BUCKETS.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}
        </select>
      </div>

      {vista === 'clientes' && (
        <TablaClientes
          filas={clientes}
          cargando={loadingClientes}
          actualizando={fetchingClientes && !loadingClientes}
          onClick={irACliente}
          moneda={clientesData?.data?.moneda || null}
          tramo={tramo}
        />
      )}

      {/* Tabla */}
      {vista === 'documentos' && <div className="card overflow-hidden">
        <div className="p-4 border-b border-[var(--border-default)] flex items-center justify-between bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2">
            <UserGroupIcon className="w-5 h-5 text-[var(--text-muted)]" />
            <span className="text-sm text-[var(--text-muted)]">
              {loadingDetalle ? 'Cargando…' : `${filas.length.toLocaleString()} de ${totalFilas.toLocaleString()} documentos`}
              {isFetching && !loadingDetalle && ' • actualizando…'}
            </span>
          </div>
          <span className="text-sm font-semibold tabular-nums">
            Total filtrado: {moneda === 'US$' && sumaOriginal !== null && sumaOriginal !== undefined
              ? <>{fmtMon(sumaOriginal, 'US$')} <span className="font-normal text-[var(--text-muted)]">≈ {fmtQ(sumaFiltrada)}</span></>
              : fmtQ(sumaFiltrada)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--bg-secondary)] border-b border-[var(--border-default)]">
              <tr>
                <ThOrden k="cliente" texto {...ord}>Cliente</ThOrden>
                <ThOrden k="sucursal" texto {...ord}>Sucursal</ThOrden>
                <ThOrden k="vendedor" texto {...ord}>Vendedor</ThOrden>
                <ThOrden k="documento" {...ord}>Documento</ThOrden>
                <ThOrden k="emision" {...ord}>Emisión</ThOrden>
                <ThOrden k="vencimiento" {...ord}>Vencimiento</ThOrden>
                <ThOrden k="credito" align="center" {...ord}>Crédito <Leyenda k="credito_ficha_factura" /><br /><span className="normal-case font-normal">ficha · factura</span></ThOrden>
                <ThOrden k="saldo" align="right" {...ord}>Saldo</ThOrden>
                <ThOrden k="dias" align="center" {...ord}>Días <Leyenda k="dias_vencido" /></ThOrden>
                <ThOrden k="estado" texto align="center" {...ord}>Estado</ThOrden>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {loadingDetalle && filas.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                    Cargando cartera desde el ERP…
                  </td>
                </tr>
              )}
              {!loadingDetalle && filas.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                    No hay documentos que coincidan con el filtro.
                  </td>
                </tr>
              )}
              {filas.map(row => {
                const badge = badgeForDias(row.dias_atraso)
                const BadgeIcon = badge.icon
                return (
                  <tr key={row.id} className="hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer" onClick={() => irACliente(row.cliente_id)} title="Ver ficha del cliente">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-[var(--bg-tertiary)] flex items-center justify-center">
                          <BuildingOfficeIcon className="w-4 h-4 text-[var(--text-muted)]" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--text-primary)] truncate max-w-[240px] hover:underline">{row.cliente}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {row.codigo_cliente}{row.forma_pago ? ` · ${row.forma_pago}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-[var(--text-secondary)]">{row.sucursal || row.codigo_sucursal}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-[var(--text-secondary)]">{row.vendedor || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium whitespace-nowrap">
                        {row.tipo_documento} {row.documento}
                        {row.moneda === 'US$' && <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--info-bg)] text-[var(--info)] align-middle">US$</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-[var(--text-secondary)] tabular-nums">{fmtDate(row.fecha_emision)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-[var(--text-secondary)] tabular-nums">{fmtDate(row.fecha_vencimiento)}</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.dias_credito_ficha !== null && row.dias_segun_facturas !== null ? (
                        <>
                          <p className="text-sm tabular-nums">
                            <span className="text-[var(--text-muted)]">{row.dias_credito_ficha}d</span>
                            <span className="mx-1 text-[var(--text-muted)]">·</span>
                            <span className={`font-semibold ${
                              (row.dias_segun_facturas - row.dias_credito_ficha) > 5 ? 'text-[var(--warning)]' :
                              (row.dias_segun_facturas - row.dias_credito_ficha) < -5 ? 'text-[var(--success)]' : ''
                            }`}>{row.dias_segun_facturas}d</span>
                          </p>
                          {Math.abs(row.dias_segun_facturas - row.dias_credito_ficha) > 5 && (
                            <p className={`text-xs tabular-nums ${
                              (row.dias_segun_facturas - row.dias_credito_ficha) > 0 ? 'text-[var(--warning)]' : 'text-[var(--success)]'
                            }`}>
                              {(row.dias_segun_facturas - row.dias_credito_ficha) > 0 ? '+' : ''}
                              {row.dias_segun_facturas - row.dias_credito_ficha}d
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {row.moneda === 'US$' ? (
                        <>
                          <span className="font-bold tabular-nums">{fmtMon(row.saldo_original, 'US$')}</span>
                          <p className="text-xs text-[var(--text-muted)] tabular-nums" title={row.tasa ? `Tasa del documento: ${row.tasa}` : undefined}>≈ {fmtQ(row.saldo_total)}</p>
                          {row.vencido > 0 && (
                            <p className="text-xs text-[var(--danger)] tabular-nums">Vencido {fmtMon(row.vencido_original, 'US$')}</p>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="font-bold tabular-nums">{fmtQ(row.saldo_total)}</span>
                          {row.vencido > 0 && (
                            <p className="text-xs text-[var(--danger)] tabular-nums">Vencido {fmtQ(row.vencido)}</p>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`text-sm font-semibold ${
                        row.dias_atraso > 60 ? 'text-[var(--danger)]' :
                        row.dias_atraso > 30 ? 'text-[var(--warning)]' : 'text-[var(--text-secondary)]'
                      }`}>
                        {row.dias_atraso}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-flex items-center gap-1.5 ${badge.color}`}>
                        <BadgeIcon className="w-3.5 h-3.5" />
                        {row.estado_cxc || badge.label}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>}
    </div>
  )
}

// Todos los clientes con su resumen (mismas cifras que la ficha); cada fila abre la ficha
function TablaClientes({ filas, cargando, actualizando, onClick, moneda, tramo }) {
  // Con filtro de dólares, saldo / por vencer / vencido vienen en US$; compras siempre en Q (ventas)
  const unidad = moneda === 'US$' ? 'US$' : 'Q'
  const f = (n) => fmtMon(n, unidad)
  const [orden, setOrden] = useState({ k: 'saldo', dir: -1 })
  // Al elegir un tramo vencido se muestra su columna y se ordena por ella; al quitarlo, por saldo
  const colTramo = tramo && tramo.campo !== 'por_vencer' ? tramo : null
  useEffect(() => { setOrden({ k: tramo ? tramo.campo : 'saldo', dir: -1 }) }, [tramo?.campo])
  // Los vacíos (sin pagos o sin compras) siempre al final
  const ordenadas = [...filas].sort((a, b) => {
    const x = a[orden.k], y = b[orden.k]
    if (x === null || x === undefined) return (y === null || y === undefined) ? 0 : 1
    if (y === null || y === undefined) return -1
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * orden.dir
  })
  const conSaldo = filas.filter(r => r.saldo > 0).length
  const total = filas.reduce((t, r) => t + r.saldo, 0)
  const Th = ({ k, children, align = 'right', leyenda }) => (
    <th
      onClick={() => setOrden(o => ({ k, dir: o.k === k ? -o.dir : (align === 'left' ? 1 : -1) }))}
      className={`px-4 py-3 text-${align} text-xs font-semibold text-[var(--text-muted)] uppercase cursor-pointer select-none whitespace-nowrap hover:text-[var(--text-secondary)]`}
    >
      {children}{orden.k === k ? (orden.dir < 0 ? ' ↓' : ' ↑') : ''} {leyenda && <Leyenda k={leyenda} />}
    </th>
  )
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2 flex-wrap bg-[var(--bg-secondary)]">
        <div className="flex items-center gap-2">
          <UserGroupIcon className="w-5 h-5 text-[var(--text-muted)]" />
          <span className="text-sm text-[var(--text-muted)]">
            {cargando ? 'Cargando…' : `${filas.length.toLocaleString()} clientes · ${conSaldo.toLocaleString()} con saldo · clic para ver su ficha`}
            {actualizando && ' • actualizando…'}
          </span>
          <Leyenda k="cxc_por_cliente" />
        </div>
        <span className="text-sm font-semibold tabular-nums">
          Nos deben: {f(total)}
          {colTramo && <span className="text-[var(--danger)]"> · {colTramo.corto}: {f(filas.reduce((t, r) => t + (r[colTramo.campo] || 0), 0))}</span>}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-[var(--bg-secondary)] border-b border-[var(--border-default)]">
            <tr>
              <Th k="cliente" align="left">Cliente</Th>
              <Th k="saldo">Saldo</Th>
              <Th k="por_vencer" leyenda="por_vencer">Por vencer</Th>
              <Th k="vencido" leyenda="dias_vencido">Vencido</Th>
              {colTramo && <Th k={colTramo.campo}>{colTramo.corto}</Th>}
              <Th k="atraso_max">Atraso máx.</Th>
              <Th k="dias_credito" leyenda="dias_credito">Crédito</Th>
              <Th k="dias_pago" leyenda="dias_pago_real">Paga en</Th>
              <Th k="pct_a_tiempo" leyenda="pct_a_tiempo">A tiempo</Th>
              <Th k="compras" leyenda="compras_cliente">Compras</Th>
              <Th k="ultima_compra">Última compra</Th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-default)]">
            {cargando && filas.length === 0 && (
              <tr><td colSpan={colTramo ? 12 : 11} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">Cargando clientes…</td></tr>
            )}
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={colTramo ? 12 : 11} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">No hay clientes que coincidan.</td></tr>
            )}
            {ordenadas.map(r => {
              const lento = r.dias_pago !== null && r.dias_credito !== null && r.dias_pago > r.dias_credito + 5
              return (
                <tr key={r.cliente_id} onClick={() => onClick(r.cliente_id)} className="hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer group">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[var(--text-primary)] truncate max-w-[280px] group-hover:underline">{r.cliente}</p>
                    <p className="text-xs text-[var(--text-muted)]">{r.codigo_cliente}{r.sector ? ` · ${r.sector}` : ''}{r.documentos > 0 && ` · ${r.documentos} doc${r.documentos === 1 ? '' : 's'}`}</p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.saldo > 0 ? <>
                      <p className="font-bold tabular-nums">{f(r.saldo)}</p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">{dec2(r.pct_saldo)}% del total</p>
                      {!moneda && r.saldo_usd > 0 && (
                        <p className="text-xs text-[var(--info)] tabular-nums" title={`≈ ${fmtQ(r.saldo_usd_q)} de este saldo está en documentos en dólares`}>
                          {r.saldo_usd_q >= r.saldo - 0.01 ? 'todo en' : 'incl.'} {fmtMon(r.saldo_usd, 'US$')}
                        </p>
                      )}
                    </> : <span className="text-sm text-[var(--text-muted)]">—</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sm text-[var(--text-secondary)]">{r.por_vencer > 0 ? f(r.por_vencer) : <span className="text-[var(--text-muted)]">—</span>}</td>
                  <td className={`px-4 py-3 text-right tabular-nums text-sm ${r.vencido > 0 ? 'text-[var(--danger)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                    {r.vencido > 0 ? f(r.vencido) : '—'}
                    {r.documentos_vencidos > 0 && <p className="text-xs font-normal">{r.documentos_vencidos} doc{r.documentos_vencidos === 1 ? '' : 's'}</p>}
                  </td>
                  {colTramo && <td className="px-4 py-3 text-right tabular-nums text-sm font-bold text-[var(--danger)] bg-[var(--bg-secondary)]">{f(r[colTramo.campo])}</td>}
                  <td className={`px-4 py-3 text-right tabular-nums text-sm ${r.atraso_max > 60 ? 'text-[var(--danger)] font-semibold' : r.atraso_max > 0 ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`}>
                    {r.atraso_max > 0 ? `${r.atraso_max} d` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sm text-[var(--text-secondary)]">{r.dias_credito !== null ? `${r.dias_credito} d` : '—'}</td>
                  <td className={`px-4 py-3 text-right tabular-nums text-sm ${lento ? 'text-[var(--warning)] font-semibold' : 'text-[var(--text-secondary)]'}`}>
                    {r.dias_pago !== null ? `${r.dias_pago} d` : '—'}
                  </td>
                  <td className={`px-4 py-3 text-right tabular-nums text-sm ${r.pct_a_tiempo === null ? 'text-[var(--text-muted)]' : r.pct_a_tiempo >= 80 ? 'text-[var(--success)]' : r.pct_a_tiempo >= 50 ? 'text-[var(--warning)]' : 'text-[var(--danger)]'}`}>
                    {r.pct_a_tiempo !== null ? `${dec2(r.pct_a_tiempo)}%` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sm">
                    {r.compras > 0 ? fmtM(r.compras) : <span className="text-[var(--text-muted)]">—</span>}
                    {r.variacion_compras_pct !== null && (
                      <p className="text-xs text-[var(--text-muted)]">{r.variacion_compras_pct > 0 ? '+' : ''}{r.variacion_compras_pct.toFixed(1)}% vs año ant.</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sm text-[var(--text-secondary)] whitespace-nowrap">{fmtDate(r.ultima_compra)}</td>
                  <td className="pr-3"><ChevronRightIcon className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]" /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
