import { useQuery } from 'react-query'
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline'

// Detalle de una factura (qué se vendió), desplegable debajo de una fila. Lo usan la ficha de
// cliente de CxC y las tablas de líneas de Ventas.

const fmtQ2 = (n) => `Q${(Number(n) || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const tonoMargen = (pct) => (pct === null || pct === undefined ? 'text-[var(--text-muted)]'
  : pct >= 40 ? 'text-[var(--success)]' : pct >= 25 ? 'text-[var(--warning)]' : 'text-[var(--danger)]')

// Tabla de productos de una factura (líneas de venta, sin IVA). Si las líneas traen
// margen_bruto_pct (Ventas), se agrega la columna de margen (oculta para roles sin margen).
export function LineasFactura({ lineas }) {
  if (!lineas.length) {
    return <p className="text-xs text-[var(--text-muted)] py-2">No hay líneas de venta para este documento (puede ser una nota de débito u otro cargo que no es venta de producto).</p>
  }
  const conMargen = lineas.some(l => 'margen_bruto_pct' in l)
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-[var(--text-muted)]">
          <th className="text-left font-semibold py-1.5">Producto</th>
          <th className="text-left font-semibold py-1.5 pl-4">Categoría</th>
          <th className="text-right font-semibold py-1.5 pl-4 whitespace-nowrap">Unidades</th>
          <th className="text-right font-semibold py-1.5 pl-4 whitespace-nowrap">Precio unit.</th>
          <th className="text-right font-semibold py-1.5 pl-4 whitespace-nowrap">Total sin IVA</th>
          {conMargen && <th className="text-right font-semibold py-1.5 pl-4 whitespace-nowrap col-margen">Margen%</th>}
        </tr>
      </thead>
      <tbody>
        {lineas.map((l, i) => (
          <tr key={i} className="border-t border-[var(--border-default)]">
            <td className="py-1.5 pr-3">{l.articulo} <span className="text-[var(--text-muted)]">({l.codigo})</span></td>
            <td className="py-1.5 pl-4 whitespace-nowrap text-[var(--text-secondary)]">{l.categoria || '—'}</td>
            <td className="py-1.5 pl-4 text-right tabular-nums whitespace-nowrap">{(l.unidades ?? 0).toLocaleString('es-GT')}</td>
            <td className="py-1.5 pl-4 text-right tabular-nums whitespace-nowrap">{l.precio !== null ? fmtQ2(l.precio) : '—'}</td>
            <td className="py-1.5 pl-4 text-right tabular-nums whitespace-nowrap font-medium">{fmtQ2(l.total)}</td>
            {conMargen && (
              <td className={`py-1.5 pl-4 text-right tabular-nums whitespace-nowrap font-medium col-margen ${tonoMargen(l.margen_bruto_pct)}`}>
                {l.margen_bruto_pct !== null && l.margen_bruto_pct !== undefined ? `${l.margen_bruto_pct.toFixed(1)}%` : <span className="font-normal">sin costo</span>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Fila desplegada con el detalle de una factura, que se pide al abrirla.
// `clave`: llave de caché de react-query; `cargar`: función que trae { data: detalle }.
export function FilaDetalleFactura({ clave, cargar, moneda, colSpan, encabezado }) {
  const { data, isLoading, isError } = useQuery(clave, cargar, { staleTime: 10 * 60 * 1000 })
  const f = data?.data
  return (
    <tr className="bg-[var(--bg-secondary)]">
      <td colSpan={colSpan} className="px-4 pb-3 pt-1">
        <div className="sticky left-4 max-w-[760px] whitespace-normal">
          {isLoading && <p className="text-xs text-[var(--text-muted)] py-2">Cargando detalle…</p>}
          {isError && <p className="text-xs text-[var(--danger)] py-2">No se pudo cargar el detalle de la factura.</p>}
          {f && (
            <>
              {encabezado && <p className="text-xs font-semibold text-[var(--text-secondary)] pt-1">{encabezado(f)}</p>}
              <LineasFactura lineas={f.lineas} />
              {f.lineas.length > 0 && (
                <p className="text-xs text-[var(--text-muted)] mt-2">
                  Total sin IVA {fmtQ2(f.total_sin_iva)} · con IVA {fmtQ2(f.total_con_iva)}
                  {f.fel && ` · FEL ${f.fel}`}{f.sucursal && ` · ${f.sucursal}`}
                  {moneda === 'US$' && ' · factura en dólares: las líneas se muestran en quetzales, convertidas con la tasa de la factura'}
                </p>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

export const Chevron = ({ abierto }) => (abierto
  ? <ChevronDownIcon className="w-3.5 h-3.5 text-[var(--text-muted)] inline -mt-0.5 mr-1" />
  : <ChevronRightIcon className="w-3.5 h-3.5 text-[var(--text-muted)] inline -mt-0.5 mr-1" />)
