// Salida: producto = costo de ventas; materia prima y consumo = consumo en producción + venta del
// kardex. Las compras nunca son salida. Sin salida medida (por_validar o null) no hay exceso medible.
const sinMedida = f => f.estado === 'por_validar' || f.salida === null || f.salida === undefined
export const excesoDe = (f, dias, objetivo) =>
  sinMedida(f)
    ? null
    : f.valor > 0 ? Math.max(0, f.valor - (f.salida / dias) * objetivo) : 0

export function resumir(rs, dias, objetivo) {
  let valor = 0, transito = 0, unidades = 0, unidades_transito = 0, cogs = 0, salida = 0, inmovilizado = 0, lento = 0, por_validar = 0
  let exceso = 0, skus = 0, skus_evaluables = 0, valorEvaluable = 0, quiebres = 0, salidaQuiebres = 0, skusExceso = 0
  let consumo = 0, cogsProducto = 0, valorProducto = 0, valorNoProducto = 0, nuncaUsado = 0, skusNuncaUsado = 0
  for (const f of rs) {
    valor += f.valor
    transito += f.valor_transito
    if (f.stock > 0) unidades += f.stock
    if (f.transito > 0) unidades_transito += f.transito
    if (f.valor > 0) skus++
    if (f.estado === 'por_validar') por_validar += f.valor
    if (f.estado === 'lento') lento += f.valor
    if (f.estado === 'inmovilizado') inmovilizado += f.valor
    if (f.nunca_usado) { nuncaUsado += f.valor; skusNuncaUsado++ }
    // Costo de ventas de todo el grupo (incluye materia prima vendida directo), como Rotación
    cogs += f.cogs || 0
    if (f.clase === 'producto') cogsProducto += f.cogs || 0
    // Servicio sin stock (solo_costo): ya aportó su costo de ventas; nada más
    if (f.solo_costo || sinMedida(f)) continue
    if (f.clase === 'producto') valorProducto += f.valor
    else { consumo += f.salida || 0; valorNoProducto += f.valor }
    salida += f.salida || 0
    valorEvaluable += f.valor
    if (f.valor > 0) skus_evaluables++
    const e = excesoDe(f, dias, objetivo)
    exceso += e
    if (e > 0) skusExceso++
    if (f.quiebre) { quiebres++; salidaQuiebres += f.salida }
  }
  const quieto = lento + inmovilizado
  // Días de inventario: LA MISMA REGLA que resumirRot (backend/src/routes/analisis.js), para que
  // Inventario, Rotación, Capital inmovilizado y el panel muestren el mismo número.
  // Con producto en la selección: valor al corte ÷ costo de ventas diario de todo el grupo (DIO:
  // la materia prima termina en el costo de ventas). Solo materia prima: valor ÷ consumo diario
  // del kardex. Los flujos nunca se suman (sería contar la materia prima dos veces).
  const base = cogsProducto > 0 || valorProducto > 0 ? 'costo_ventas' : consumo > 0 ? 'consumo' : null
  const [flujo, valorBase] = base === 'consumo' ? [consumo, valorNoProducto] : [cogs, valorEvaluable]
  const diasInv = flujo > 0 && valorBase > 0 ? Math.round(valorBase / (flujo / dias)) : null
  return {
    articulos: rs.filter(f => !f.solo_costo).length, skus, skus_evaluables, valor, transito, unidades, unidades_transito, cogs, consumo, salida,
    base,
    dias_inventario: diasInv,
    rotacion: diasInv ? Math.round(365 / diasInv * 10) / 10 : null,
    lento, inmovilizado, quieto, por_validar,
    pct_quieto: valor > 0 ? Math.round(quieto / valor * 1000) / 10 : 0,
    exceso, skus_exceso: skusExceso,
    pct_exceso: valor > 0 ? Math.round(exceso / valor * 1000) / 10 : 0,
    quiebres, salida_quiebres: salidaQuiebres,
    nunca_usado: nuncaUsado, skus_nunca_usado: skusNuncaUsado,
  }
}
