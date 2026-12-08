// Producto: salida = costo de ventas. Materia prima y consumo: salida = consumo en producción + venta del
// kardex (migración 035). por_validar ya no se produce; se conserva por compatibilidad.
// Los días de inventario del grupo NO se calculan aquí: sumar las coberturas de producto
// (costo de ventas) y de materia prima (consumo) cuenta dos veces la materia prima, que ya
// está dentro del costo de ventas. Se usan los de resumirRot (routes/analisis.js).
const esQuieto = r => r.estado === 'lento' || r.estado === 'inmovilizado';

function resumirInv(filas) {
  const suma = f => filas.reduce((s, r) => s + (f(r) ? r.valor : 0), 0);
  const total = suma(() => true);
  const lento = suma(r => r.estado === 'lento');
  const inmovilizado = suma(r => r.estado === 'inmovilizado');
  const porValidar = suma(r => r.estado === 'por_validar');
  const evaluables = filas.filter(r => r.estado !== 'por_validar');
  const valorEvaluable = evaluables.reduce((s, r) => s + r.valor, 0);
  const r1 = x => Math.round(x * 10) / 10;
  const uds = f => Math.round(filas.reduce((s, r) => s + (f(r) ? (r.stock_actual || 0) : 0), 0));
  return {
    articulos: filas.length,
    unidades: uds(() => true),
    unidades_quietas: uds(esQuieto),
    articulos_quietos: filas.filter(esQuieto).length,
    articulos_por_validar: filas.filter(r => r.estado === 'por_validar').length,
    total: Math.round(total),
    activo: Math.round(suma(r => r.estado === 'activo')),
    lento: Math.round(lento),
    inmovilizado: Math.round(inmovilizado),
    por_validar: Math.round(porValidar),
    quieto: Math.round(lento + inmovilizado),
    pct_quieto: total > 0 ? r1((lento + inmovilizado) / total * 100) : 0,
    pct_inmovilizado: total > 0 ? r1(inmovilizado / total * 100) : 0,
    pct_por_validar: total > 0 ? r1(porValidar / total * 100) : 0,
    valor_evaluable: Math.round(valorEvaluable),
  };
}

module.exports = { resumirInv, esQuieto };
