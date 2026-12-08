// Calificación de línea (0–100) para el panel del gerente de línea.
//
// Mismo espíritu que el Health Score de la empresa, pero con lo que un gerente de
// producto controla: ventas, margen, rotación, inventario quieto y quiebres. Cada
// métrica sale del mismo cálculo que su página (Ventas, Márgenes, Rotación, Capital
// inmovilizado e Inventario), así el número del panel cuadra con el detalle.
//
// Corre con el alcance de la petición: un gerente de línea solo ve sus marcas; sin
// alcance (admin, Dirección) devuelve todas las líneas con venta o inventario.

const db = require('../../database/connection');
const M = require('./margen');
const { filasRotacion, resumirRot } = require('../routes/analisis');
const { analiticaInventario } = require('../routes/inventario');

const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v));
const r1 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 10) / 10);
const num = (x) => (x === null || x === undefined ? null : Number(x));

// Pesos y escalas (ver la leyenda calificacion_linea en el frontend)
const PESOS = { ventas: 0.25, margen: 0.25, rotacion: 0.20, inventario: 0.15, quiebres: 0.15 };

function puntajes(m) {
  const s = {};
  // Ventas: igual que el Health Score de la empresa. Igual que el año pasado = 50; +10% = 80.
  s.ventas = m.delta_ventas_pct === null ? null : clamp(50 + m.delta_ventas_pct * 3);
  // Margen: cada línea tiene su propia estructura de margen, así que se mide contra sí misma.
  // Mantenerlo = 70; cada punto porcentual que sube o baja mueve 8.
  s.margen = m.delta_margen_pp === null ? null : clamp(70 + m.delta_margen_pp * 8);
  // Rotación (días de inventario): ≤ 60 días = 100; 365 días o más = 0.
  s.rotacion = m.dias_inventario === null ? null : clamp(100 - (m.dias_inventario - 60) / 3.05);
  // Inventario quieto (lento + inmovilizado) sobre el valor en stock: ≤ 20% = 100; 90% o más = 0.
  // (Dic-2026: la empresa tiene ~60% quieto; Soplado 18%, Laminados 57%, Liners 84%.)
  s.inventario = m.pct_quieto === null ? null : clamp(100 - (m.pct_quieto - 20) / 0.7);
  // Quiebres: artículos de demanda recurrente que están en cero. 0% = 100; 33% o más = 0.
  s.quiebres = m.pct_quiebre === null ? null : clamp(100 - m.pct_quiebre * 3);
  for (const k of Object.keys(s)) if (s[k] !== null) s[k] = Math.round(s[k]);

  // Promedio ponderado de los que se pueden medir (una línea sin inventario no se castiga)
  const medibles = Object.keys(PESOS).filter(k => s[k] !== null);
  const peso = medibles.reduce((t, k) => t + PESOS[k], 0);
  const score = peso > 0 ? Math.round(medibles.reduce((t, k) => t + s[k] * PESOS[k], 0) / peso) : null;
  const grade = score === null ? null : score >= 80 ? 'excelente' : score >= 65 ? 'saludable' : score >= 50 ? 'atencion' : 'critico';
  return { score, grade, componentes: s };
}

// Métricas de inventario de un grupo de artículos (filas de analiticaInventario)
function inventarioDe(filas) {
  const conStock = filas.filter(f => f.stock > 0 && f.valor > 0);
  const valor = conStock.reduce((t, f) => t + f.valor, 0);
  const quieto = conStock.filter(f => f.estado === 'lento' || f.estado === 'inmovilizado').reduce((t, f) => t + f.valor, 0);
  const recurrentes = filas.filter(f => !f.no_inventario && f.meses_demanda_6m >= 3);
  const quiebres = filas.filter(f => f.quiebre).length;
  return {
    valor_inventario: Math.round(valor),
    valor_quieto: Math.round(quieto),
    pct_quieto: valor > 0 ? r1(quieto / valor * 100) : null,
    quiebres,
    articulos_recurrentes: recurrentes.length,
    pct_quiebre: recurrentes.length > 0 ? r1(quiebres / recurrentes.length * 100) : null,
  };
}

async function calificarLineas(P, lineasAlcance) {
  const enP = `f.fecha_emision BETWEEN ${P.D} AND ${P.H}`;
  const enPrev = `f.fecha_emision BETWEEN ${P.prevD} AND ${P.prevH}`;
  const [ventas, rot, inv] = await Promise.all([
    db.allAsync(`
      SELECT CASE WHEN GROUPING(COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría')) = 1 THEN NULL
                  ELSE COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría') END AS linea,
             COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${enP}), 0)    AS ventas,
             COALESCE(SUM(f.total_sin_iva) FILTER (WHERE ${enPrev}), 0) AS ventas_prev,
             ${M.pct('f', enP)}    AS margen_pct,
             ${M.pct('f', enPrev)} AS margen_pct_prev
      FROM thermoplastica.v_ventas_costeadas f
      JOIN thermoplastica.dim_articulo a ON a.articulo_id = f.articulo_id
      WHERE f.tipo_doc = 'FACT' AND f.fecha_emision BETWEEN LEAST(${P.D}, ${P.prevD}) AND GREATEST(${P.H}, ${P.prevH})
      GROUP BY GROUPING SETS ((COALESCE(NULLIF(TRIM(a.marca), ''), 'Sin categoría')), ())`),
    filasRotacion(db, P),
    analiticaInventario(P),
  ]);
  const anual = 365 / P.dias;

  const metricas = (v, filasRot, filasInv) => {
    const ventasAct = Number(v?.ventas) || 0;
    const ventasPrev = Number(v?.ventas_prev) || 0;
    const mAct = num(v?.margen_pct), mPrev = num(v?.margen_pct_prev);
    const rotRes = filasRot.length ? resumirRot(filasRot, anual) : null;
    return {
      ventas: Math.round(ventasAct),
      ventas_prev: Math.round(ventasPrev),
      delta_ventas_pct: ventasPrev > 0 ? r1((ventasAct / ventasPrev - 1) * 100) : null,
      margen_pct: r1(mAct),
      margen_pct_prev: r1(mPrev),
      delta_margen_pp: mAct !== null && mPrev !== null && ventasPrev > 0 ? r1(mAct - mPrev) : null,
      dias_inventario: rotRes?.dias ?? null,
      rotacion: rotRes?.rotacion ?? null,
      ...inventarioDe(filasInv),
    };
  };

  // Líneas a calificar: las del alcance; sin alcance, las que tienen venta o inventario
  const ventasPorLinea = new Map(ventas.filter(v => v.linea !== null).map(v => [v.linea, v]));
  const nombres = lineasAlcance?.length
    ? lineasAlcance
    : [...new Set([...ventasPorLinea.keys(), ...inv.filas.filter(f => f.valor > 0 && !f.no_inventario).map(f => f.categoria)])]
        .filter(l => (Number(ventasPorLinea.get(l)?.ventas) || 0) > 0 || inv.filas.some(f => f.categoria === l && f.valor > 0 && !f.no_inventario));

  const lineas = nombres.map(nombre => {
    const m = metricas(ventasPorLinea.get(nombre), rot.filas.filter(r => r.categoria === nombre), inv.filas.filter(f => f.categoria === nombre));
    return { linea: nombre, ...m, ...puntajes(m) };
  })
    // Una línea sin venta ni inventario (p. ej. una marca casi vacía) no se muestra
    .filter(l => l.ventas > 0 || l.ventas_prev > 0 || l.valor_inventario > 0)
    .sort((a, b) => b.ventas - a.ventas);

  const enLineas = new Set(lineas.map(l => l.linea));
  const total = metricas(
    ventas.find(v => v.linea === null),
    rot.filas.filter(r => enLineas.has(r.categoria)),
    inv.filas.filter(f => enLineas.has(f.categoria)),
  );
  return {
    periodo: P.ventana(),
    pesos: PESOS,
    inventario_promedio: !rot.base.usa_inventario_hoy,
    total: { ...total, ...puntajes(total) },
    lineas,
  };
}

module.exports = { calificarLineas, puntajes, PESOS };
