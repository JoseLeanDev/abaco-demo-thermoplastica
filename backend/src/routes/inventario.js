const express = require('express');
const router = express.Router();
const db = require('../../database/connection');
const { parsePeriodo } = require('../services/periodo');
const M = require('../services/margen');

// Rentabilidad realizada de Laminados en el período; la valuación física del
// inventario sigue usando el costo del ERP. No mezclar ambas medidas.
function margenInventario(articulo, original, P) {
  return `(CASE WHEN EXISTS(SELECT 1 FROM thermoplastica.dim_articulo l WHERE l.articulo_id=${articulo} AND l.marca='Laminados')
    THEN (SELECT ${M.pct('mv')} FROM thermoplastica.v_ventas_costeadas mv WHERE mv.articulo_id=${articulo}
      AND mv.es_cpp AND mv.tipo_doc='FACT' AND mv.fecha_emision BETWEEN ${P.D} AND ${P.H})
    ELSE ${original} END)`;
}

// El stock es la foto más reciente del ERP (no hay historia de snapshots). El filtro
// de fechas aplica al MOVIMIENTO: ventas y compras del período, rotación y artículos
// con stock que no se vendieron en la ventana.

function grupoJSON(r, total, P) {
  const valor = parseFloat(r.valor) || 0;
  const cv = parseFloat(r.costo_vendido) || 0;
  return {
    nombre: r.grupo,
    articulos: parseInt(r.articulos) || 0,
    valor,
    porcentaje: total > 0 ? Math.round(valor / total * 1000) / 10 : 0,
    costo_vendido: cv,
    // Días de inventario al ritmo de venta del período (null si no se vendió nada)
    dias_inventario: cv > 0 ? Math.round(valor / (cv / P.dias)) : null,
    sin_venta_valor: parseFloat(r.sin_venta_valor) || 0,
  };
}

// GET /api/inventario   Resumen: KPIs + top artículos + distribución por línea
router.get('/', async (req, res) => {
  try {
    const P = parsePeriodo(req);

    const mov = await db.getAsync(`
      WITH vend AS (
        SELECT articulo_id, SUM(unidades) AS unidades, ${M.costo()} AS costo
        FROM thermoplastica.v_ventas_costeadas
        WHERE tipo_doc = 'FACT' AND fecha_emision BETWEEN ${P.D} AND ${P.H}
        GROUP BY articulo_id
      )
      SELECT
        (SELECT COALESCE(SUM(costo), 0) FROM vend)                                        AS costo_vendido,
        (SELECT COALESCE(SUM(f.total_sin_iva), 0)
           FROM thermoplastica.fact_compras_linea f
           JOIN thermoplastica.dim_articulo a ON a.articulo_id = f.articulo_id
          WHERE f.fecha_emision BETWEEN ${P.D} AND ${P.H}
            AND COALESCE(a.es_gasto_operativo, FALSE) = FALSE)                             AS compras,
        COUNT(*) FILTER (WHERE i.stock_actual > 0 AND v.articulo_id IS NULL)                AS sin_venta_articulos,
        COALESCE(SUM(i.valor_inventario) FILTER (WHERE i.stock_actual > 0 AND v.articulo_id IS NULL), 0) AS sin_venta_valor
      FROM thermoplastica.fact_inventario_snapshot i
      LEFT JOIN vend v ON v.articulo_id = i.articulo_id
    `);

    // KPIs generales
    const kpis = await db.getAsync(`
      SELECT
        COUNT(*)                                                                     AS total_articulos,
        COUNT(*) FILTER (WHERE stock_actual > 0)                                      AS articulos_con_stock,
        COUNT(*) FILTER (WHERE stock_actual = 0)                                      AS articulos_sin_stock,
        COALESCE(SUM(valor_inventario), 0)                                            AS valor_total,
        COALESCE(SUM(stock_en_transito * COALESCE(costo_promedio, 0)), 0)             AS valor_transito,
        COUNT(*) FILTER (WHERE margen_periodo IS NOT NULL AND margen_periodo > 0) AS articulos_con_margen,
        AVG(margen_periodo) FILTER (WHERE margen_periodo > 0)                     AS margen_bruto_promedio
      FROM (SELECT inv.*, ${margenInventario('inv.articulo_id','inv.margen_bruto_pct',P)} AS margen_periodo
        FROM thermoplastica.fact_inventario_snapshot inv) x
    `);

    // Distribución por categoría y subcategoría, con el movimiento del período.
    // Categoría = campo "marca" del ERP, subcategoría = "linea" (igual que en Ventas).
    const categoriaSel = (req.query.categoria || '').trim();
    const porGrupo = (expr, filtroSql, params) => db.allAsync(`
      WITH vend AS (
        SELECT articulo_id, ${M.costo()} AS costo
        FROM thermoplastica.v_ventas_costeadas
        WHERE tipo_doc = 'FACT' AND fecha_emision BETWEEN ${P.D} AND ${P.H}
        GROUP BY articulo_id
      )
      SELECT ${expr}                                           AS grupo,
             COUNT(*) FILTER (WHERE i.stock_actual > 0)        AS articulos,
             COALESCE(SUM(i.valor_inventario), 0)              AS valor,
             COALESCE(SUM(v.costo), 0)                         AS costo_vendido,
             COALESCE(SUM(i.valor_inventario) FILTER (WHERE i.stock_actual > 0 AND v.articulo_id IS NULL), 0) AS sin_venta_valor
      FROM thermoplastica.fact_inventario_snapshot i
      JOIN thermoplastica.dim_articulo a ON a.articulo_id = i.articulo_id
      LEFT JOIN vend v ON v.articulo_id = i.articulo_id
      ${filtroSql}
      GROUP BY 1
      HAVING SUM(i.valor_inventario) > 0
      ORDER BY valor DESC
    `, params);
    const porCategoria = await porGrupo(`COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría')`, '', []);
    const porLinea = await porGrupo(
      `COALESCE(NULLIF(TRIM(a.linea), ''), 'Sin subcategoría')`,
      categoriaSel ? `WHERE COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría') = ?` : '',
      categoriaSel ? [categoriaSel] : []
    );

    // Top 10 artículos por valor de inventario
    const topValor = await db.allAsync(`
      SELECT a.codigo_articulo AS codigo,
             a.descripcion,
             a.linea, a.sublinea,
             p.nombre AS proveedor,
             i.stock_actual, i.stock_en_transito,
             i.costo_promedio, i.precio_venta_1,
             i.valor_inventario, ${margenInventario('i.articulo_id','i.margen_bruto_pct',P)} AS margen_bruto_pct
      FROM thermoplastica.fact_inventario_snapshot i
      JOIN thermoplastica.dim_articulo a ON a.articulo_id = i.articulo_id
      LEFT JOIN thermoplastica.dim_proveedor p ON p.proveedor_id = i.proveedor_id
      WHERE i.valor_inventario > 0
      ORDER BY i.valor_inventario DESC
      LIMIT 10
    `);

    // Top proveedores por valor de inventario (a quién le compramos más stock)
    const topProveedores = await db.allAsync(`
      SELECT p.nombre AS proveedor, p.codigo_proveedor AS codigo,
             COUNT(*)                                    AS articulos,
             COALESCE(SUM(i.valor_inventario), 0)        AS valor
      FROM thermoplastica.fact_inventario_snapshot i
      JOIN thermoplastica.dim_proveedor p ON p.proveedor_id = i.proveedor_id
      WHERE i.stock_actual > 0
      GROUP BY p.nombre, p.codigo_proveedor
      ORDER BY valor DESC
      LIMIT 10
    `);

    const total = parseFloat(kpis.valor_total) || 0;
    const costoVendido = parseFloat(mov.costo_vendido) || 0;

    res.json({
      status: 'success',
      timestamp: new Date().toISOString(),
      data: {
        periodo: P.ventana(),
        movimiento: {
          costo_vendido: costoVendido,
          compras: parseFloat(mov.compras) || 0,
          // Veces que el inventario actual "gira" en un año al ritmo de venta del período.
          rotacion_anual: total > 0 ? Math.round(costoVendido * 365 / P.dias / total * 10) / 10 : null,
          dias_inventario: costoVendido > 0 ? Math.round(total / (costoVendido / P.dias)) : null,
          sin_venta_articulos: parseInt(mov.sin_venta_articulos) || 0,
          sin_venta_valor: parseFloat(mov.sin_venta_valor) || 0,
        },
        kpis: {
          total_articulos: parseInt(kpis.total_articulos) || 0,
          articulos_con_stock: parseInt(kpis.articulos_con_stock) || 0,
          articulos_sin_stock: parseInt(kpis.articulos_sin_stock) || 0,
          valor_total: total,
          valor_transito: parseFloat(kpis.valor_transito) || 0,
          margen_bruto_promedio: kpis.margen_bruto_promedio === null ? null : parseFloat(kpis.margen_bruto_promedio),
          articulos_con_margen: parseInt(kpis.articulos_con_margen) || 0,
        },
        categoria_sel: categoriaSel || null,
        por_categoria: porCategoria.map(r => grupoJSON(r, total, P)),
        // Subcategorías (de la categoría seleccionada, si hay)
        por_linea: porLinea.map(r => {
          const g = grupoJSON(r, porLinea.reduce((s, x) => s + (parseFloat(x.valor) || 0), 0), P);
          return { ...g, linea: g.nombre };
        }),
        top_valor: topValor.map(r => ({
          codigo: r.codigo,
          descripcion: r.descripcion,
          linea: r.linea,
          sublinea: r.sublinea,
          proveedor: r.proveedor,
          stock_actual: parseFloat(r.stock_actual) || 0,
          stock_en_transito: parseFloat(r.stock_en_transito) || 0,
          costo_promedio: parseFloat(r.costo_promedio) || 0,
          precio_venta_1: parseFloat(r.precio_venta_1) || 0,
          valor_inventario: parseFloat(r.valor_inventario) || 0,
          margen_bruto_pct: r.margen_bruto_pct === null ? null : parseFloat(r.margen_bruto_pct),
        })),
        top_proveedores: topProveedores.map(r => ({
          codigo: r.codigo, proveedor: r.proveedor,
          articulos: parseInt(r.articulos) || 0,
          valor: parseFloat(r.valor) || 0,
          porcentaje: total > 0 ? Math.round(parseFloat(r.valor) / total * 1000) / 10 : 0,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// GET /api/inventario/detalle   Listado paginado con filtros
router.get('/detalle', async (req, res) => {
  try {
    const limit    = Math.min(parseInt(req.query.limit) || 200, 1000);
    const offset   = parseInt(req.query.offset) || 0;
    const busqueda = (req.query.busqueda || '').trim();
    const linea    = (req.query.linea || '').trim();
    const categoria = (req.query.categoria || '').trim();
    const filtro   = (req.query.filtro || 'todos').trim();   // 'todos' | 'con_stock' | 'sin_stock' | 'sin_precio' | 'con_transito' | 'sin_venta_periodo'
    const P = parsePeriodo(req);
    // Ventas por artículo en el período del filtro global
    const vendCte = `
      WITH vend AS (
        SELECT articulo_id, SUM(unidades) AS unidades, SUM(total_sin_iva) AS ventas
        FROM thermoplastica.v_ventas_costeadas
        WHERE tipo_doc = 'FACT' AND fecha_emision BETWEEN ${P.D} AND ${P.H}
        GROUP BY articulo_id
      )`;

    const where = ['1=1'];
    const params = [];

    if (busqueda) {
      params.push(`%${busqueda}%`);
      const p = `$${params.length}`;
      where.push(`(a.codigo_articulo ILIKE ${p} OR a.descripcion ILIKE ${p} OR p.nombre ILIKE ${p})`);
    }
    if (categoria) {
      params.push(categoria);
      where.push(`COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría') = $${params.length}`);
    }
    if (linea) {
      params.push(linea);
      where.push(`COALESCE(NULLIF(TRIM(a.linea), ''), 'Sin subcategoría') = $${params.length}`);
    }
    if (filtro === 'con_stock')     where.push(`i.stock_actual > 0`);
    else if (filtro === 'sin_stock')   where.push(`(i.stock_actual IS NULL OR i.stock_actual = 0)`);
    else if (filtro === 'sin_precio')  where.push(`(i.precio_venta_1 IS NULL OR i.precio_venta_1 = 0)`);
    else if (filtro === 'con_transito') where.push(`i.stock_en_transito > 0`);
    else if (filtro === 'sin_venta_periodo') where.push(`i.stock_actual > 0 AND v.articulo_id IS NULL`);

    const whereSql = where.join(' AND ');

    const rows = await db.allAsync(`${vendCte}
      SELECT
        i.inv_id                       AS id,
        a.codigo_articulo              AS codigo,
        a.descripcion,
        a.linea, a.sublinea, a.marca,
        p.nombre                       AS proveedor,
        p.codigo_proveedor,
        i.stock_actual, i.stock_en_transito,
        i.costo_promedio, i.costo_ultimo,
        i.precio_venta_1, i.precio_venta_2, i.precio_venta_3, i.precio_venta_4, i.precio_venta_5,
        i.valor_inventario, ${margenInventario('i.articulo_id','i.margen_bruto_pct',P)} AS margen_bruto_pct,
        COALESCE(v.unidades, 0) AS unidades_vendidas_periodo,
        COALESCE(v.ventas, 0)   AS ventas_periodo
      FROM thermoplastica.fact_inventario_snapshot i
      JOIN thermoplastica.dim_articulo a ON a.articulo_id = i.articulo_id
      LEFT JOIN thermoplastica.dim_proveedor p ON p.proveedor_id = i.proveedor_id
      LEFT JOIN vend v ON v.articulo_id = i.articulo_id
      WHERE ${whereSql}
      ORDER BY i.valor_inventario DESC NULLS LAST, a.codigo_articulo ASC
      LIMIT ${limit} OFFSET ${offset}
    `, params);

    const totalRow = await db.getAsync(`${vendCte}
      SELECT COUNT(*) AS total, COALESCE(SUM(i.valor_inventario), 0) AS suma_valor
      FROM thermoplastica.fact_inventario_snapshot i
      JOIN thermoplastica.dim_articulo a ON a.articulo_id = i.articulo_id
      LEFT JOIN thermoplastica.dim_proveedor p ON p.proveedor_id = i.proveedor_id
      LEFT JOIN vend v ON v.articulo_id = i.articulo_id
      WHERE ${whereSql}
    `, params);

    res.json({
      status: 'success',
      timestamp: new Date().toISOString(),
      data: {
        periodo: P.ventana(),
        total_filas: parseInt(totalRow.total) || 0,
        suma_valor: parseFloat(totalRow.suma_valor) || 0,
        filas: rows.map(r => ({
          id: parseInt(r.id),
          codigo: r.codigo,
          descripcion: r.descripcion,
          linea: r.linea,
          sublinea: r.sublinea,
          marca: r.marca,
          proveedor: r.proveedor,
          codigo_proveedor: r.codigo_proveedor,
          stock_actual: parseFloat(r.stock_actual) || 0,
          stock_en_transito: parseFloat(r.stock_en_transito) || 0,
          costo_promedio: parseFloat(r.costo_promedio) || 0,
          costo_ultimo: parseFloat(r.costo_ultimo) || 0,
          precio_venta_1: parseFloat(r.precio_venta_1) || 0,
          precio_venta_2: parseFloat(r.precio_venta_2) || 0,
          precio_venta_3: parseFloat(r.precio_venta_3) || 0,
          precio_venta_4: parseFloat(r.precio_venta_4) || 0,
          precio_venta_5: parseFloat(r.precio_venta_5) || 0,
          valor_inventario: parseFloat(r.valor_inventario) || 0,
          margen_bruto_pct: r.margen_bruto_pct !== null ? parseFloat(r.margen_bruto_pct) : null,
          unidades_vendidas_periodo: parseFloat(r.unidades_vendidas_periodo) || 0,
          ventas_periodo: parseFloat(r.ventas_periodo) || 0,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// =========================================================================
// GET /api/inventario/analitica?desde=&hasta=
// Una fila por artículo relevante para inventario (con stock, en tránsito, o con
// salida en el período). El frontend agrega y filtra en el navegador para que
// el drill-down por categoría › subcategoría › sublínea sea instantáneo.
//
//   - Stock y valor: foto más reciente del ERP.
//   - Salida del período: producto → costo de ventas (mismo criterio de margen
//     que el resto del sitio); materia prima → consumo en producción + venta del
//     kardex. Igual que Rotación de inventarios.
//   - Cobertura = valor ÷ salida diaria del período.
//   - Días de inventario de un grupo: metricas.mjs, misma regla que resumirRot (analisis.js).
//   - ABC por salida: A = artículos que suman el 80% de la salida, B = siguiente
//     15%, C = último 5%, N = sin salida en el período. Se calcula sobre todo el
//     universo (la clase de un artículo no cambia al filtrar).
//   - Quiebre: sin stock ni tránsito, con demanda recurrente (≥ 3 de los últimos 6
//     meses) y salida en los últimos 90 días.
//   - Clase y estado (activo / lento / inmovilizado): vista analitica.v_inventario_salud,
//     igual que Capital inmovilizado.
//   - Salida: producto = costo de ventas; materia prima y consumo = consumo en producción +
//     venta del kardex (analitica.v_kardex_salida). Las compras nunca cuentan como salida.
// Caché 5 min por rango de fechas.
// =========================================================================
const NOMBRE_PROV = `REGEXP_REPLACE(p.nombre, '^[A-Za-z]*[0-9][0-9A-Za-z]*-', '')`;
// Líneas que no son inventario físico (servicios, gastos, fletes, activo fijo)
const NO_INVENTARIO = `(COALESCE(a.es_gasto_operativo, FALSE)
  OR a.linea IN ('Gastos de Operación', 'Costos Administrativos', 'No Aplica')
  OR a.linea ILIKE 'activo fijo%' OR a.linea ILIKE 'gastos de importaci%' OR a.linea ILIKE 'costo% de producci%'
  OR a.marca IN ('Contable', 'Articulos de Servicio', 'Maquila')
  OR a.codigo_articulo IN ('GENARTICULO', 'GENARTICULOEXENTO', 'GENSERV', 'GENSERVICIO'))`;
const { claveAlcance } = require('../services/alcance');
const cacheAnalitica = new Map();

// Artículo por artículo (stock, salida, quiebre, ABC…) del período, con el alcance de la
// petición. La usan esta página y la calificación de línea del panel (dashboard.js).
async function analiticaInventario(P) {
  const key = `${P.desde}|${P.hasta}${claveAlcance()}`;
  const hit = cacheAnalitica.get(key);
  if (hit && Date.now() - hit.t < 5 * 60 * 1000) return hit;

  const enP = `f.fecha_emision BETWEEN ${P.D} AND ${P.H}`;
  const en90 = `f.fecha_emision > CURRENT_DATE - 90`;
  const limpio = (e, vacio) => `COALESCE(NULLIF(TRIM(${e}), ''), '${vacio}')`;
  const [rows, meta] = await Promise.all([
    db.allAsync(`
      WITH snap AS (
        SELECT * FROM thermoplastica.fact_inventario_snapshot
        WHERE fecha_snapshot = (SELECT MAX(fecha_snapshot) FROM thermoplastica.fact_inventario_snapshot)
      ), g AS (
        SELECT ${M.pct('f', enP)} AS pct FROM thermoplastica.v_ventas_costeadas f WHERE f.tipo_doc = 'FACT'
      ), v AS (
        SELECT f.articulo_id,
               COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${enP}), 0)  AS ventas,
               COALESCE(SUM(f.unidades) FILTER (WHERE ${enP}), 0)       AS unidades,
               COALESCE(${M.costo('f', enP)},
                        CASE WHEN BOOL_OR(f.es_cpp) THEN NULL ELSE SUM(f.total_sin_iva) FILTER (WHERE ${enP}) * (1 - (SELECT pct FROM g) / 100) END, 0) AS cogs,
               COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${en90}), 0) AS ventas_90,
               COUNT(DISTINCT DATE_TRUNC('month', f.fecha_emision))
                 FILTER (WHERE f.fecha_emision > CURRENT_DATE - 180)    AS meses_venta_6m,
               MAX(f.fecha_emision)                                     AS ultima_venta
        FROM thermoplastica.v_ventas_costeadas f
        WHERE f.tipo_doc = 'FACT'
        GROUP BY f.articulo_id
      ), c AS (
        SELECT f.articulo_id,
               COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${enP}), 0)  AS compras,
               COALESCE(SUM(f.unidades) FILTER (WHERE ${enP}), 0)       AS unidades,
               COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${en90}), 0) AS compras_90,
               COUNT(DISTINCT DATE_TRUNC('month', f.fecha_emision))
                 FILTER (WHERE f.fecha_emision > CURRENT_DATE - 180)    AS meses_compra_6m,
               MAX(f.fecha_emision)                                     AS ultima_compra
        FROM thermoplastica.fact_compras_linea f
        WHERE f.tipo_doc = 'FACT' AND NOT COALESCE(f.es_outlier_fecha, false)
          AND NOT COALESCE(f.es_gasto_operativo, false) AND f.fecha_emision <= CURRENT_DATE
        GROUP BY f.articulo_id
      ), k AS (
        SELECT codigo_articulo,
               COALESCE(SUM(salida) FILTER (WHERE fecha BETWEEN ${P.D} AND ${P.H}), 0) AS consumo,
               COALESCE(SUM(salida_cantidad) FILTER (WHERE fecha BETWEEN ${P.D} AND ${P.H}), 0) AS consumo_unidades,
               COALESCE(SUM(salida) FILTER (WHERE fecha > CURRENT_DATE - 90), 0)       AS consumo_90,
               COUNT(DISTINCT DATE_TRUNC('month', fecha))
                 FILTER (WHERE fecha > CURRENT_DATE - 180 AND es_salida)               AS meses_consumo_6m,
               MAX(fecha) FILTER (WHERE es_salida)                                     AS ultima_salida,
               -- Entró como resultado de una orden de transformación (corte, laminado…)
               BOOL_OR(grupo = 'produccion' AND NOT es_salida AND fecha > CURRENT_DATE - 180) AS se_produce
        FROM analitica.v_kardex_salida
        WHERE grupo IN ('produccion', 'venta')
        GROUP BY codigo_articulo
      ), kc AS (
        -- Compras registradas en el kardex (desde 2023), para "comprado y nunca usado"
        SELECT codigo_articulo, COUNT(DISTINCT numero) AS veces_comprado, MIN(fecha) AS primera_compra_kardex
        FROM thermoplastica.fact_kardex_movimiento
        WHERE tipo = 'COMP' AND cantidad > 0 AND fecha <= CURRENT_DATE
        GROUP BY codigo_articulo
      ),
      -- La foto del ERP no trae proveedor: se toma el de mayor monto comprado en 24 meses
      prov AS (
        SELECT DISTINCT ON (articulo_id) articulo_id, proveedor_id
        FROM (
          SELECT articulo_id, proveedor_id, SUM(total_sin_iva) AS monto
          FROM thermoplastica.fact_compras_linea
          WHERE tipo_doc = 'FACT' AND fecha_emision > CURRENT_DATE - INTERVAL '24 months'
          GROUP BY 1, 2
        ) x
        ORDER BY articulo_id, monto DESC
      )
      SELECT a.codigo_articulo AS codigo, a.descripcion,
             ${limpio('a.marca', 'Sin categoría')}    AS categoria,
             ${limpio('a.linea', 'Sin subcategoría')} AS subcategoria,
             ${limpio('a.sublinea', 'Sin sublínea')}  AS sublinea,
             p.codigo_proveedor AS proveedor_codigo, ${NOMBRE_PROV} AS proveedor,
             COALESCE(s.stock_actual, 0) AS stock, COALESCE(s.stock_en_transito, 0) AS transito,
             COALESCE(s.costo_promedio, 0) AS costo, COALESCE(s.costo_ultimo, 0) AS costo_ultimo,
             COALESCE(s.precio_venta_1, 0) AS precio,
             CASE WHEN s.stock_actual > 0 THEN COALESCE(s.valor_inventario, 0) ELSE 0 END AS valor,
             ${margenInventario('s.articulo_id','s.margen_bruto_pct',P)} AS margen,
             sa.clase, sa.estado, thermoplastica.clase_tipo_uso(a.tipo_uso) AS clase_erp,
             COALESCE(v.ventas, 0) AS ventas, COALESCE(v.unidades, 0) AS unidades_vendidas, COALESCE(v.cogs, 0) AS cogs,
             COALESCE(v.ventas_90, 0) AS ventas_90, COALESCE(v.meses_venta_6m, 0) AS meses_venta_6m, v.ultima_venta,
             COALESCE(c.compras, 0) AS compras, COALESCE(c.unidades, 0) AS unidades_compradas,
             COALESCE(c.compras_90, 0) AS compras_90, COALESCE(c.meses_compra_6m, 0) AS meses_compra_6m, c.ultima_compra,
             COALESCE(k.consumo, 0) AS consumo, COALESCE(k.consumo_unidades, 0) AS consumo_unidades, COALESCE(k.consumo_90, 0) AS consumo_90,
             COALESCE(k.meses_consumo_6m, 0) AS meses_consumo_6m, k.ultima_salida, COALESCE(k.se_produce, false) AS se_produce,
             COALESCE(kc.veces_comprado, 0) AS veces_comprado, kc.primera_compra_kardex,
             ${NO_INVENTARIO} AS no_inventario
      FROM thermoplastica.dim_articulo a
      LEFT JOIN snap s ON s.articulo_id = a.articulo_id
      LEFT JOIN analitica.v_inventario_salud sa ON sa.articulo_id = a.articulo_id
      LEFT JOIN prov pv ON pv.articulo_id = a.articulo_id
      LEFT JOIN thermoplastica.dim_proveedor p ON p.proveedor_id = COALESCE(s.proveedor_id, pv.proveedor_id)
      LEFT JOIN v ON v.articulo_id = a.articulo_id
      LEFT JOIN c ON c.articulo_id = a.articulo_id
      LEFT JOIN k ON k.codigo_articulo = a.codigo_articulo
      LEFT JOIN kc ON kc.codigo_articulo = a.codigo_articulo
      WHERE s.stock_actual > 0 OR s.stock_en_transito > 0
         -- Todo lo que tuvo costo de ventas o consumo en el período, para que los días de
         -- inventario de cada grupo usen el mismo flujo que Rotación (servicios incluidos)
         OR COALESCE(v.cogs, 0) > 0 OR COALESCE(k.consumo, 0) > 0
         OR (NOT ${NO_INVENTARIO} AND (COALESCE(v.ventas, 0) > 0 OR COALESCE(c.compras, 0) > 0
                                       OR COALESCE(v.ventas_90, 0) > 0 OR COALESCE(c.compras_90, 0) > 0
                                       OR COALESCE(k.consumo_90, 0) > 0))
    `),
    db.getAsync(`
      SELECT (SELECT COUNT(*) FROM thermoplastica.fact_inventario_snapshot
               WHERE fecha_snapshot = (SELECT MAX(fecha_snapshot) FROM thermoplastica.fact_inventario_snapshot)) AS catalogo,
             (SELECT MAX(fecha_snapshot)::date::text FROM thermoplastica.fact_inventario_snapshot) AS corte
    `),
  ]);

  const num = (x) => parseFloat(x) || 0;
  const fecha = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
  const hoy = Date.now();
  const diasDesde = (d) => (d ? Math.floor((hoy - new Date(d).getTime()) / 86400000) : null);
  const filas = rows.map(r => {
    const ventas = num(r.ventas), compras = num(r.compras);
    // Sin stock hoy la vista de salud no trae clase: Tipo Uso del ERP; sin él, se deduce de la historia
    const clase = r.clase || r.clase_erp || (r.ultima_venta ? 'producto' : r.ultima_compra ? 'materia_prima' : 'sin_movimiento');
    const esProducto = clase === 'producto';
    // Materia prima y consumo: salida = consumo en producción + venta del kardex
    const consumo = esProducto ? null : Math.max(num(r.consumo), 0);
    const salida = esProducto ? num(r.cogs) : consumo;
    // Las mismas salidas en unidades: producto = unidades facturadas del período (la base del
    // costo de ventas); materia prima = cantidad del kardex (v_kardex_salida.salida_cantidad, 036).
    const salidaUnidades = esProducto ? num(r.unidades_vendidas) : Math.max(num(r.consumo_unidades), 0);
    const salida90 = esProducto ? num(r.ventas_90) : num(r.consumo_90);
    const meses6m = parseInt(esProducto ? r.meses_venta_6m : r.meses_consumo_6m) || 0;
    const valor = num(r.valor);
    const stock = num(r.stock);
    const ultimaMov = esProducto ? r.ultima_venta : r.ultima_salida;
    return {
      codigo: r.codigo, descripcion: r.descripcion,
      categoria: r.categoria, subcategoria: r.subcategoria, sublinea: r.sublinea,
      proveedor_codigo: r.proveedor_codigo || null, proveedor: r.proveedor || null,
      clase, estado: stock > 0 ? (r.estado || 'por_validar') : 'sin_stock',
      stock, transito: num(r.transito), costo: num(r.costo), costo_ultimo: num(r.costo_ultimo), precio: num(r.precio),
      margen: r.margen !== null && r.margen !== undefined ? Math.round(num(r.margen) * 10) / 10 : null,
      valor: Math.round(valor * 100) / 100,
      valor_transito: Math.round(num(r.transito) * num(r.costo) * 100) / 100,
      ventas: Math.round(ventas), unidades_vendidas: num(r.unidades_vendidas),
      compras: Math.round(compras), unidades_compradas: num(r.unidades_compradas),
      salida: salida === null ? null : Math.round(salida * 100) / 100,
      salida_unidades: Math.round(salidaUnidades * 100) / 100,
      // Costo de ventas del período de CUALQUIER clase (la materia prima que se vende directo
      // también es costo de ventas): entra en los días de inventario del grupo, igual que en
      // Rotación. La salida del artículo de materia prima sigue siendo su consumo del kardex.
      cogs: Math.round(num(r.cogs) * 100) / 100,
      consumo_mp: consumo === null ? null : Math.round(consumo),
      meses_demanda_6m: meses6m,
      dias_cobertura: salida > 0 ? Math.round(valor / (salida / P.dias)) : null,
      // Mucho se fabrica contra pedido (stock 0 es normal): solo cuenta como quiebre si la
      // demanda es recurrente (≥ 3 de los últimos 6 meses), hubo salida en 90 días y no hay tránsito.
      // Materia prima que se produce en planta (cortes, intermedios) no cuenta: se hace al consumirla.
      quiebre: stock <= 0 && num(r.transito) <= 0 && salida90 > 0 && meses6m >= 3 && !r.no_inventario
        && (esProducto || !r.se_produce),
      ultima_venta: fecha(r.ultima_venta), ultima_compra: fecha(r.ultima_compra),
      // Materia prima con stock que se ha comprado (kardex, desde 2023) y nunca ha salido a
      // producción ni se ha vendido: ¿para qué se compra? ¿se recibe con otro código?
      nunca_usado: !esProducto && stock > 0 && parseInt(r.veces_comprado) > 0 && !r.ultima_salida,
      veces_comprado: parseInt(r.veces_comprado) || 0,
      primera_compra: fecha(r.primera_compra_kardex),
      dias_sin_mov: diasDesde(ultimaMov),
      no_inventario: !!r.no_inventario,
      // Servicio / no inventariable sin stock: solo aporta su costo de ventas a los días de
      // inventario del grupo; no se lista ni entra al ABC.
      solo_costo: !!r.no_inventario && stock <= 0 && num(r.transito) <= 0,
    };
  });

  const COLS = Object.keys(filas[0] || {}).concat('abc');
  // ABC por salida del período
  const conSalida = filas.filter(f => f.salida > 0 && !f.solo_costo).sort((a, b) => b.salida - a.salida);
  const totalSalida = conSalida.reduce((s, f) => s + f.salida, 0);
  let acum = 0;
  for (const f of conSalida) {
    const antes = acum / totalSalida;
    acum += f.salida;
    f.abc = antes < 0.80 ? 'A' : antes < 0.95 ? 'B' : 'C';
  }
  for (const f of filas) if (!f.abc) f.abc = 'N';

  const r = { t: Date.now(), filas, COLS, corte: meta?.corte || null, catalogo: parseInt(meta?.catalogo) || 0 };
  cacheAnalitica.set(key, r);
  if (cacheAnalitica.size > 20) cacheAnalitica.delete(cacheAnalitica.keys().next().value);
  return r;
}

router.get('/analitica', async (req, res) => {
  try {
    const P = parsePeriodo(req);
    const { filas, COLS, corte, catalogo } = await analiticaInventario(P);
    res.json({
      status: 'success',
      timestamp: new Date().toISOString(),
      data: {
        periodo: P.ventana(),
        fecha_corte: corte,
        catalogo,
        // Formato compacto (columnas + filas como arreglos): ~2,000 artículos sin repetir claves
        columnas: COLS,
        filas: filas.map(f => COLS.map(c => f[c])),
      },
    });
  } catch (error) {
    console.error('inventario analitica error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// =========================================================================
// GET /api/inventario/movimiento-mensual?desde=&hasta=
// Movimiento de cada artículo mes a mes según el kardex del ERP (fact_kardex_movimiento, desde 2023),
// en unidades y en quetzales a costo. Conceptos:
//   compra     COMP (+ NREC) menos devoluciones a proveedor (DPRO)
//   produccion entrada neta de órdenes de transformación (AJUS+AJUE del mismo documento) y GCOM/RGEN:
//              neto por artículo dentro de cada documento; si el neto es entrada, se produjo
//   venta      FACT, NENT menos devoluciones de clientes (DCLI); positiva = salió
//   consumo    salida neta en esas mismas órdenes (materia prima que entró a producción)
//   ajuste     ajuste de un solo sentido (conteo, merma), con signo: positivo = entró
//   neto       todo lo anterior + lo demás (traslados se cancelan por artículo)
// Saldo al cierre de cada mes = existencia de hoy (foto del ERP) − movimientos posteriores; lo arma
// el navegador con `post` (movimiento neto después del último mes del período).
// El recorte por alcance lo hace alcance.js sobre fact_kardex_movimiento.
// =========================================================================
const cacheMovimiento = new Map();
router.get('/movimiento-mensual', async (req, res) => {
  try {
    const P = parsePeriodo(req);
    const key = `${P.desde}|${P.hasta}${claveAlcance()}`;
    const hit = cacheMovimiento.get(key);
    if (hit && Date.now() - hit.t < 5 * 60 * 1000) return res.json(hit.body);

    const FIN = `(DATE_TRUNC('month', ${P.H}) + INTERVAL '1 month')::date`; // primer día después del último mes
    const [rows, post] = await Promise.all([
      db.allAsync(`
        WITH doc_prod AS (
          SELECT numero FROM thermoplastica.fact_kardex_movimiento
          WHERE tipo IN ('AJUS', 'AJUE') GROUP BY numero HAVING COUNT(DISTINCT tipo) = 2
        ), m AS (
          SELECT m.codigo_articulo, m.fecha, m.numero, m.cantidad, m.valor,
                 CASE WHEN m.tipo IN ('RGEN', 'GCOM') THEN 'GEN' ELSE 'AJU' END AS familia,
                 CASE
                   WHEN m.tipo IN ('COMP', 'NREC', 'DPRO') THEN 'compra'
                   WHEN m.tipo IN ('FACT', 'NENT', 'DCLI') THEN 'venta'
                   WHEN m.tipo IN ('RGEN', 'GCOM') OR (m.tipo IN ('AJUS', 'AJUE') AND d.numero IS NOT NULL) THEN 'produccion'
                   WHEN m.tipo IN ('AJUS', 'AJUE') THEN 'ajuste'
                   ELSE 'otro'
                 END AS grupo
          FROM thermoplastica.fact_kardex_movimiento m
          LEFT JOIN doc_prod d ON d.numero = m.numero AND m.tipo IN ('AJUS', 'AJUE')
          WHERE m.fecha >= DATE_TRUNC('month', ${P.D})::date AND m.fecha < ${FIN} AND m.fecha <= CURRENT_DATE
        ), prod AS (
          -- Orden de producción: neto por artículo dentro del documento
          SELECT codigo_articulo, DATE_TRUNC('month', MAX(fecha))::date AS mes,
                 SUM(cantidad) AS cant, SUM(valor) AS val
          FROM m WHERE grupo = 'produccion'
          GROUP BY codigo_articulo, familia, numero
        ), u AS (
          SELECT codigo_articulo, DATE_TRUNC('month', fecha)::date AS mes, grupo, cantidad AS cant, valor AS val
          FROM m WHERE grupo <> 'produccion'
          UNION ALL
          SELECT codigo_articulo, mes, CASE WHEN val < 0 OR (val = 0 AND cant < 0) THEN 'consumo' ELSE 'produccion' END, cant, val
          FROM prod
        )
        SELECT codigo_articulo AS codigo, TO_CHAR(mes, 'YYYY-MM') AS mes,
               SUM(cant) FILTER (WHERE grupo = 'compra')      AS compra_u,  SUM(val) FILTER (WHERE grupo = 'compra')      AS compra_q,
               SUM(cant) FILTER (WHERE grupo = 'produccion')  AS prod_u,    SUM(val) FILTER (WHERE grupo = 'produccion')  AS prod_q,
               -SUM(cant) FILTER (WHERE grupo = 'venta')      AS venta_u,   -SUM(val) FILTER (WHERE grupo = 'venta')      AS venta_q,
               -SUM(cant) FILTER (WHERE grupo = 'consumo')    AS consumo_u, -SUM(val) FILTER (WHERE grupo = 'consumo')    AS consumo_q,
               SUM(cant) FILTER (WHERE grupo = 'ajuste')      AS ajuste_u,  SUM(val) FILTER (WHERE grupo = 'ajuste')      AS ajuste_q,
               SUM(cant) AS neto_u, SUM(val) AS neto_q
        FROM u
        GROUP BY 1, 2
        HAVING SUM(ABS(cant)) > 0 OR SUM(ABS(val)) > 0
      `),
      db.allAsync(`
        SELECT codigo_articulo AS codigo, SUM(cantidad) AS u, SUM(valor) AS q
        FROM thermoplastica.fact_kardex_movimiento
        WHERE fecha >= ${FIN} AND fecha <= CURRENT_DATE
        GROUP BY 1
        HAVING SUM(ABS(cantidad)) > 0 OR SUM(ABS(valor)) > 0
      `),
    ]);

    // Meses del período (aunque alguno no tenga movimiento)
    const meses = [];
    const d0 = new Date(`${P.desde.slice(0, 7)}-01T00:00:00Z`), d1 = new Date(`${P.hasta.slice(0, 7)}-01T00:00:00Z`);
    for (let d = d0; d <= d1; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) meses.push(d.toISOString().slice(0, 7));
    const iMes = Object.fromEntries(meses.map((m, i) => [m, i]));
    const r2 = (x) => Math.round((parseFloat(x) || 0) * 100) / 100;
    const CAMPOS = ['compra_u', 'compra_q', 'prod_u', 'prod_q', 'venta_u', 'venta_q', 'consumo_u', 'consumo_q', 'ajuste_u', 'ajuste_q', 'neto_u', 'neto_q'];

    const body = {
      status: 'success',
      data: {
        periodo: P.ventana(),
        meses,
        // [codigo, índice de mes, ...CAMPOS]
        columnas: ['codigo', 'mes', ...CAMPOS],
        filas: rows.filter(r => iMes[r.mes] !== undefined).map(r => [r.codigo, iMes[r.mes], ...CAMPOS.map(c => r2(r[c]))]),
        // Movimiento neto después del período, para reconstruir el saldo al cierre de cada mes
        post: Object.fromEntries(post.map(r => [r.codigo, [r2(r.u), r2(r.q)]])),
      },
    };
    cacheMovimiento.set(key, { t: Date.now(), body });
    if (cacheMovimiento.size > 20) cacheMovimiento.delete(cacheMovimiento.keys().next().value);
    res.json(body);
  } catch (error) {
    console.error('inventario movimiento-mensual error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

module.exports = router;
module.exports.analiticaInventario = analiticaInventario;
