const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resumirInv } = require('../src/services/inventarioSalud');
const fila = (clase, estado, valor, dias_cobertura = null) => ({ clase, estado, valor, dias_cobertura, stock_actual: 10 });

test('el insumo sin consumo no es capital quieto ni activo y conserva su valor', () => {
  const r = resumirInv([fila('materia_prima', 'por_validar', 1000), fila('sin_movimiento', 'por_validar', 500)]);
  assert.equal(r.total, 1500);
  assert.equal(r.por_validar, 1500);
  assert.equal(r.activo, 0);
  assert.equal(r.quieto, 0);
  assert.equal(r.articulos_quietos, 0);
  assert.equal(r.unidades_quietas, 0);
  assert.equal(r.dias_cobertura, undefined);        // los días salen de resumirRot
});

test('el inventario sin consumo no infla la cobertura ni se oculta del total', () => {
  const r = resumirInv([
    fila('materia_prima', 'por_validar', 1000000),
    fila('producto', 'activo', 1000, 100),
    fila('producto', 'lento', 2000, 200),
    fila('producto', 'inmovilizado', 500),
  ]);
  assert.equal(r.total, 1003500);
  assert.equal(r.activo, 1000);
  assert.equal(r.lento, 2000);
  assert.equal(r.inmovilizado, 500);
  assert.equal(r.quieto, 2500);
  assert.equal(r.por_validar, 1000000);
  assert.equal(r.valor_evaluable, 3500);
  assert.equal(r.articulos_quietos, 2);
  assert.equal(r.unidades_quietas, 20);
});

test('las alertas de exceso y rotación no usan las compras como consumo', async () => {
  const { excesoDe, resumir } = await import('../../frontend/src/components/inventario/metricas.mjs');
  const insumo = { clase: 'materia_prima', estado: 'por_validar', valor: 1000000,
    valor_transito: 200, compras: 50000, salida: null, cogs: 0, consumo_mp: null, quiebre: false };
  const producto = { clase: 'producto', estado: 'activo', valor: 1000,
    valor_transito: 0, salida: 1000, cogs: 1000, quiebre: false };
  assert.equal(excesoDe(insumo, 100, 90), null);
  const solo = resumir([insumo], 100, 90);
  assert.equal(solo.valor, 1000000);
  assert.equal(solo.por_validar, 1000000);
  assert.equal(solo.exceso, 0);
  assert.equal(solo.rotacion, null);
  assert.equal(solo.dias_inventario, null);
  const mixto = resumir([insumo, producto], 100, 90);
  assert.equal(mixto.valor, 1001000);
  assert.equal(mixto.dias_inventario, 100);
  assert.equal(mixto.exceso, 100);
  assert.equal(mixto.quieto, 0);
});

test('la materia prima con consumo del kardex se evalúa con su propia salida', async () => {
  const { excesoDe, resumir } = await import('../../frontend/src/components/inventario/metricas.mjs');
  // 1,000 de stock que se consume a 10 por día (1,000 en 100 días)
  const mp = { clase: 'materia_prima', estado: 'activo', valor: 1000, valor_transito: 0,
    compras: 50000, salida: 1000, cogs: 0, consumo_mp: 1000, quiebre: false };
  assert.equal(excesoDe(mp, 100, 90), 100);          // 100 días de cobertura vs objetivo 90
  const solo = resumir([mp], 100, 90);
  assert.equal(solo.base, 'consumo');
  assert.equal(solo.consumo, 1000);
  assert.equal(solo.dias_inventario, 100);           // no usa las compras (50,000)
  assert.equal(solo.por_validar, 0);
  // Con producto en la selección: costo de ventas ÷ todo el stock (DIO); el consumo no se suma al flujo
  const producto = { clase: 'producto', estado: 'activo', valor: 2000, valor_transito: 0, salida: 1000, cogs: 1000, quiebre: false };
  const mixto = resumir([mp, producto], 100, 90);
  assert.equal(mixto.base, 'costo_ventas');
  assert.equal(mixto.dias_inventario, 300);          // (1,000 + 2,000) ÷ 10 por día
  assert.equal(mixto.exceso, 100 + 1100);
});

test('capital inmovilizado clasifica la materia prima medida por el kardex', () => {
  const r = resumirInv([
    fila('materia_prima', 'lento', 3000, 300),
    fila('materia_prima', 'inmovilizado', 1000),
    fila('producto', 'activo', 1000, 100),
  ]);
  assert.equal(r.por_validar, 0);
  assert.equal(r.quieto, 4000);
  assert.equal(r.valor_evaluable, 5000);
  // Antes: 5,000 ÷ (10 + 10) = 250 días, sumando consumo de materia prima y costo de
  // ventas (doble conteo). Ya no se calcula aquí.
  assert.equal(r.dias_cobertura, undefined);
});

test('días de inventario: Inventario (metricas.mjs) y Rotación (resumirRot) dan lo mismo', async () => {
  const { resumir } = await import('../../frontend/src/components/inventario/metricas.mjs');
  const { resumirRot } = require('../src/routes/analisis');
  // Grupo con producto terminado y materia prima que además se vende directo
  const inv = [
    { clase: 'producto', estado: 'activo', valor: 2000, valor_transito: 0, salida: 1000, cogs: 1000, quiebre: false },
    { clase: 'materia_prima', estado: 'activo', valor: 3000, valor_transito: 0, salida: 900, cogs: 200, consumo_mp: 900, quiebre: false },
    { clase: 'producto', estado: 'sin_stock', valor: 0, valor_transito: 0, salida: 300, cogs: 300, quiebre: false },
  ];
  const rot = [
    { clase: 'producto', inventario: 2000, inventario_hoy: 2000, salida: 1000, cogs: 1000, cogs_prev: 0, consumo_mp: null },
    { clase: 'materia_prima', inventario: 3000, inventario_hoy: 3000, salida: 900, cogs: 200, cogs_prev: 0, consumo_mp: 900 },
    { clase: 'producto', inventario: 0, inventario_hoy: 0, salida: 300, cogs: 300, cogs_prev: 0, consumo_mp: null },
  ];
  const dias = 100;
  const a = resumir(inv, dias, 90);
  const b = resumirRot(rot, 365 / dias);
  // 5,000 ÷ (1,500 ÷ 100) = 333 días: costo de ventas de todo el grupo, sin sumar el consumo
  assert.equal(a.dias_inventario, 333);
  assert.equal(b.dias, 333);
  // Solo materia prima: su consumo del kardex
  assert.equal(resumir([inv[1]], dias, 90).dias_inventario, resumirRot([rot[1]], 365 / dias).dias);
});

test('"comprado y nunca usado" suma el material marcado sin alterar el inventario', async () => {
  const { resumir } = await import('../../frontend/src/components/inventario/metricas.mjs');
  const nuevo = { clase: 'materia_prima', estado: 'inmovilizado', valor: 400, valor_transito: 0, salida: 0, cogs: 0, nunca_usado: true, quiebre: false };
  const usado = { clase: 'materia_prima', estado: 'activo', valor: 600, valor_transito: 0, salida: 600, cogs: 0, nunca_usado: false, quiebre: false };
  const r = resumir([nuevo, usado], 100, 90);
  assert.equal(r.nunca_usado, 400);
  assert.equal(r.skus_nunca_usado, 1);
  assert.equal(r.valor, 1000);
  assert.equal(r.inmovilizado, 400);
});
