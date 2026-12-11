// Detalle de una factura: qué se vendió (producto, categoría, unidades, precio y total sin IVA).
// Lo usan la ficha de cliente de CxC (/tesoreria/cxc/cliente/:id/factura/:doc) y las líneas de
// Ventas (/ventas/factura/:doc). Sale de v_ventas_costeadas, así que el alcance del usuario aplica.
const db = require('../../database/connection');

const num = (v) => (v === null || v === undefined ? null : Number(v));

// `cliente`: { id } (cliente_id) o { codigo } (codigo_cliente). `doc`: número de factura (dígitos).
// `margen`: incluir el margen % de cada línea (Ventas).
async function detalleFactura({ cliente, doc, margen = false }) {
  const filtroCliente = cliente.id !== undefined
    ? 'f.cliente_id = $1'
    : 'f.cliente_id = (SELECT cliente_id FROM thermoplastica.dim_cliente WHERE codigo_cliente = $1 LIMIT 1)';
  const rows = await db.allAsync(`
    SELECT a.codigo_articulo AS codigo, a.descripcion AS articulo, a.marca AS categoria,
      f.unidades, f.total_sin_iva AS total, f.total_con_iva, f.margen_bruto_pct,
      f.total_sin_iva / NULLIF(f.unidades, 0) AS precio,
      to_char(f.fecha_emision, 'YYYY-MM-DD') AS fecha, f.tipo_doc, f.fel, v.nombre AS vendedor, s.nombre AS sucursal
    FROM thermoplastica.v_ventas_costeadas f
    JOIN thermoplastica.dim_articulo a ON a.articulo_id = f.articulo_id
    LEFT JOIN thermoplastica.dim_vendedor v ON v.vendedor_id = f.vendedor_id
    LEFT JOIN thermoplastica.dim_sucursal s ON s.sucursal_id = f.sucursal_id
    WHERE ${filtroCliente} AND f.fact_num = $2::bigint
    ORDER BY f.total_sin_iva DESC NULLS LAST`, [cliente.id !== undefined ? cliente.id : cliente.codigo, doc]);
  const t = (k) => rows.reduce((s, r) => s + (num(r[k]) || 0), 0);
  const r0 = rows[0] || {};
  return {
    documento: doc,
    fecha: r0.fecha || null,
    fel: rows.find(r => r.fel)?.fel || null,
    vendedor: r0.vendedor || null,
    sucursal: r0.sucursal || null,
    total_sin_iva: t('total'),
    total_con_iva: t('total_con_iva'),
    lineas: rows.map(r => ({
      codigo: r.codigo, articulo: r.articulo, categoria: r.categoria,
      unidades: num(r.unidades), precio: num(r.precio), total: num(r.total),
      ...(margen ? { margen_bruto_pct: num(r.margen_bruto_pct) } : {}),
    })),
  };
}

const docValido = (doc) => /^\d{1,18}$/.test(String(doc || '').trim());

module.exports = { detalleFactura, docValido };
