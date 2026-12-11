import ComoSeCalcula from './ComoSeCalcula'

// ---------------------------------------------------------------------------
// Glosario de métricas: cómo se calcula cada número de la plataforma.
// Uso: <Leyenda k="margen_bruto" />  → ⓘ discreto con la explicación.
//
// Los textos describen la lógica REAL del backend (rutas en backend/src/routes y
// vistas analitica.*). Si cambia un cálculo, actualizar aquí.
// ---------------------------------------------------------------------------

const L = ({ children }) => <ul className="list-disc pl-4 mt-1 space-y-0.5">{children}</ul>
const Nota = ({ children }) => <span className="block mt-1.5 text-[var(--text-muted)]">{children}</span>

export const LEYENDAS = {
  // ======================= Generales / Ventas =======================
  ventas: {
    titulo: 'Ventas (sin IVA)',
    texto: <>Suma sin IVA de las líneas de factura (tipo FACT) emitidas en el período. Las notas de crédito casi no se registran en el ERP, así que no se restan.</>,
  },
  vs_anio_anterior: {
    titulo: 'Comparación con el año anterior',
    texto: <>Se compara con el mismo rango de fechas un año antes. Si el período elegido dura más de un año, se compara con el período inmediatamente anterior de igual largo.</>,
  },
  cambio: {
    titulo: 'Cambio',
    texto: <>(Ventas del período − ventas del año anterior) ÷ ventas del año anterior. “Nuevo” = no tuvo ventas en el período anterior. Debajo, la diferencia en Q.</>,
  },
  margen_bruto: {
    titulo: 'Margen bruto',
    texto: <>
      Laminados usa CPP de materia prima en kilos. Empaques, Tapas y válvulas e Inyectables usan el costo ponderado de las compras del mismo producto, en millares.
      Liners usa unidades × costo promedio actual del artículo en inventario (no el costo guardado en cada factura).
      Las otras líneas conservan unidades × costo promedio facturado del ERP.
      <Nota>El total suma los márgenes de ambos métodos. Las ventas sin CPP se excluyen del numerador y denominador; no se les estima utilidad.</Nota>
    </>,
  },
  margen_mp: {
    titulo: 'Margen sobre costo de compras',
    texto: <>Ventas sin IVA menos cantidad vendida por el costo promedio ponderado de compras. Laminados usa kilos, con los fletes y respaldos de su metodología. Empaques, Tapas y válvulas e Inyectables usan millares y compras del mismo producto, incluidas las anteriores disponibles. El porcentaje usa únicamente ventas con CPP disponible; a las ventas sin CPP no se les estima utilidad.</>,
  },
  costo_cpp: {
    titulo: 'Costo promedio ponderado de compras',
    texto: <>Importe de compras sin IVA dividido entre la cantidad comprada. Laminados usa kilos, flete y respaldos por categoría, sublínea y color. Empaques, Tapas y válvulas e Inyectables usan millares y solo compras del mismo código: primero el año de venta y luego sus compras anteriores disponibles. Se utilizan compras de meses cerrados.</>,
  },
  margen_pts: {
    titulo: 'Puntos de margen',
    texto: <>Diferencia en puntos porcentuales entre el margen % del período y el del mismo período del año anterior (p. ej. 35% → 38% = +3 pts).</>,
  },
  pct_sin_costo: {
    titulo: 'Ventas sin costo',
    texto: <>% de ventas sin costo disponible: CPP pendiente en las cuatro líneas comerciales o costo 0 del ERP en las otras líneas. No se cuentan como 100% de margen.</>,
  },
  clientes_compraron: {
    titulo: 'Clientes que compraron',
    texto: <>Clientes distintos con al menos una factura en el período.</>,
  },
  ticket_promedio: {
    titulo: 'Ticket promedio',
    texto: <>Ventas sin IVA ÷ número de facturas del período.</>,
  },
  participacion: {
    titulo: '% del total',
    texto: <>Ventas de la fila ÷ ventas totales de la selección actual (respeta los filtros de período y producto).</>,
  },
  unidades: {
    titulo: 'Unidades',
    texto: <>Unidades facturadas en la unidad de medida de cada artículo (pueden ser piezas, kilos, yardas…), por eso sumar artículos distintos solo sirve como referencia.</>,
  },
  precio_promedio: {
    titulo: 'Precio promedio',
    texto: <>Ventas sin IVA ÷ unidades facturadas del artículo en el período.</>,
  },
  productos_skus: {
    titulo: 'Productos',
    texto: <>Códigos de artículo distintos con ventas en el período.</>,
  },
  efecto_precio: {
    titulo: 'Por precio',
    texto: <>Cambio de ventas por vender los <strong>mismos</strong> artículos más caros o más baratos: (precio promedio actual − precio promedio del año anterior) × unidades actuales. Se calcula artículo por artículo y se suma.</>,
  },
  efecto_cantidad: {
    titulo: 'Por cantidad',
    texto: <>Cambio de ventas por vender más o menos unidades de los <strong>mismos</strong> artículos: (unidades actuales − unidades del año anterior) × precio promedio del año anterior.</>,
  },
  productos_nuevos: {
    titulo: 'Productos nuevos',
    texto: <>Ventas de códigos que no se vendieron en el período anterior.</>,
  },
  productos_perdidos: {
    titulo: 'Ya no se venden',
    texto: <>Ventas del año anterior de códigos que no tuvieron venta este período. En producto a la medida, muchas veces un código nuevo reemplaza a uno viejo, así que este efecto y el de productos nuevos tienden a compensarse.</>,
  },
  puente: {
    titulo: 'Puente de variación',
    texto: <>
      Parte de las ventas del año anterior y suma o resta cada efecto hasta llegar a las de este período.
      Precio + cantidad + nuevos + ya no se venden (+ otros) = cambio total exacto.
      <Nota>“Otros” son líneas sin unidades, como servicios o ajustes.</Nota>
    </>,
  },
  venta_perdida: {
    titulo: 'Venta perdida',
    texto: <>Lo que vendieron el año anterior los elementos que este período no tuvieron ninguna venta.</>,
  },
  clientes_nuevos: {
    titulo: 'Clientes nuevos',
    texto: <>Clientes con ventas en el período que no compraron nada en el mismo período del año anterior.</>,
  },
  clientes_perdidos: {
    titulo: 'Clientes perdidos',
    texto: <>Clientes que compraron en el período del año anterior y en este no tienen ninguna factura. El monto es lo que compraron el año anterior.</>,
  },
  clientes_activos: {
    titulo: 'Clientes activos',
    texto: <>Clientes distintos con ventas en el período (respeta el filtro de producto).</>,
  },
  concentracion_top: {
    titulo: 'Concentración',
    texto: <>Ventas acumuladas de los N clientes más grandes ÷ ventas totales del período. Arriba de 50% en el top 10 se marca como concentración alta.</>,
  },
  pareto: {
    titulo: 'Curva de Pareto',
    texto: <>Barras: ventas de cada cliente ordenadas de mayor a menor. Línea: % acumulado de las ventas totales.</>,
  },
  vendedor_top: {
    titulo: 'Concentración por vendedor',
    texto: <>% de las ventas de la selección que factura el vendedor principal. Desde 40% se marca como concentración alta.</>,
  },
  posicion_vendedor: {
    titulo: 'Posición en el ranking',
    texto: <>Lugar del vendedor al ordenar a todos los vendedores con ventas en el período de mayor a menor (respeta el filtro de producto). No cuenta las ventas “Sin vendedor”.</>,
  },
  historial_vendedor: {
    titulo: 'Historial de 24 meses',
    texto: <>
      Ventas sin IVA del vendedor por mes, en los 24 meses que terminan en el mes final del período (respeta el filtro de producto).
      Las barras oscuras caen dentro del período elegido. La línea es su margen % del mes.
      <Nota>En el detalle de cada mes: % de la empresa = ventas del vendedor ÷ ventas totales de ese mes.</Nota>
    </>,
  },
  senales_vendedor: {
    titulo: 'Señales del vendedor',
    texto: <>
      Avisos automáticos con los números de la ficha:
      <L>
        <li>Ventas ±10% o más vs el año anterior.</li>
        <li>Margen 5 pts o más arriba/abajo del margen del equipo.</li>
        <li>Top 10 clientes ≥ 70% de lo que vende (con más de 10 clientes).</li>
        <li>Clientes que le compraron el año anterior y este período no.</li>
        <li>Cartera asignada con más de 60 días vencida.</li>
        <li>Más de 30 días sin facturar.</li>
      </L>
    </>,
  },
  historial_cliente: {
    titulo: 'Historial de 24 meses',
    texto: <>
      Compras sin IVA del cliente por mes (facturas del ERP), en los 24 meses que terminan en el mes final del período (respeta el filtro de producto).
      Las barras oscuras caen dentro del período elegido. La línea es el margen % de lo que compró ese mes.
    </>,
  },
  senales_cliente: {
    titulo: 'Señales del cliente',
    texto: <>
      Avisos automáticos con los números de la ficha:
      <L>
        <li>Cliente nuevo (sin compras en el mismo período del año anterior).</li>
        <li>Compras ±10% o más vs el año anterior.</li>
        <li>Margen 5 pts o más arriba/abajo del margen de la empresa.</li>
        <li>Más de 30 días sin comprar y más de 1.5 veces su frecuencia habitual.</li>
        <li>Productos que compró el año anterior y este período no.</li>
        <li>Un solo producto ≥ 50% de lo que compra.</li>
      </L>
    </>,
  },
  frecuencia_compra: {
    titulo: 'Frecuencia de compra',
    texto: <>
      Días promedio entre una compra y la siguiente dentro del período: (última compra − primera compra) ÷ (días con compra − 1).
      Varias facturas del mismo día cuentan como una compra.
    </>,
  },
  vendedores_cliente: {
    titulo: 'Quién le vende',
    texto: <>Vendedores que le facturaron al cliente en el período o en el mismo período del año anterior, con su parte de lo que compró el cliente.</>,
  },
  productos_dejo_comprar: {
    titulo: 'Productos que dejó de comprar',
    texto: <>Artículos que el cliente compró en el mismo período del año anterior y en este período no. Ordenados por lo que compró el año anterior.</>,
  },
  cartera_vendedor: {
    titulo: 'Cartera del vendedor',
    texto: <>
      Saldo por cobrar del último corte diario de CxC de los documentos que el ERP tiene asignados a este vendedor. No depende del período elegido.
      <Nota>El vendedor de la cartera es el que trae el ERP en cuentas por cobrar; puede no coincidir con quien facturó cada venta.</Nota>
    </>,
  },
  matriz: {
    titulo: 'Matriz de ventas',
    texto: <>
      Ventas sin IVA del período cruzadas entre dos dimensiones. Modos:
      <L>
        <li><strong>% de la fila:</strong> celda ÷ total de su fila.</li>
        <li><strong>% de la columna:</strong> celda ÷ total de su columna.</li>
        <li><strong>Margen %:</strong> con el criterio de margen de la plataforma (s/c = sin costo).</li>
      </L>
      <Nota>Hasta 40 filas y 10 columnas; el resto se agrupa en “Otros”.</Nota>
    </>,
  },
  jerarquia_producto: {
    titulo: 'Categoría › Subcategoría › Sublínea',
    texto: <>Agrupación del catálogo del ERP: categoría = campo “marca” (Laminados, Liners…), subcategoría = “línea” y sublínea = “sublínea”.</>,
  },
  serie_mensual: {
    titulo: 'Serie mensual',
    texto: <>Ventas sin IVA por mes calendario dentro del período. El último mes puede estar incompleto si el período termina hoy.</>,
  },

  // ======================= Márgenes =======================
  semaforo_margen: {
    titulo: 'Semáforo de margen',
    texto: <>
      Margen % del período vs el mismo período del año anterior:
      <L>
        <li><strong>Verde:</strong> subió o bajó menos de 1 punto.</li>
        <li><strong>Ámbar:</strong> bajó entre 1 y 5 puntos.</li>
        <li><strong>Rojo:</strong> bajó más de 5 puntos.</li>
      </L>
      <Nota>La lista trae todos los productos con ventas en el período. Quedan sin semáforo (pero visibles y en la búsqueda) los que vendieron menos de Q1,000, los que no tienen costo (margen N/D) y los que en el año anterior tuvieron un margen mayor a 90% o menor a −10% (suele ser un costo mal cargado en el ERP; se muestra N/C).</Nota>
    </>,
  },
  semaforo_categoria: {
    titulo: 'Semáforo por categoría',
    texto: <>
      <L>
        <li><strong>Rojo:</strong> margen menor a 20% o cayó 5 puntos o más vs el año anterior.</li>
        <li><strong>Ámbar:</strong> margen menor a 30% o cayó 2 puntos o más.</li>
        <li><strong>Verde:</strong> el resto.</li>
      </L>
    </>,
  },
  necesitan_ajuste: {
    titulo: 'Necesitan ajuste de precio',
    texto: <>Productos en rojo (perdieron más de 5 puntos de margen vs el año anterior) y en ámbar (entre 1 y 5), entre los que vendieron Q1,000 o más en el período. Respeta el filtro de producto.</>,
  },
  precio_sugerido: {
    titulo: 'Precio sugerido',
    texto: <>Costo unitario actual ÷ (1 − margen del año anterior), es decir, el precio que recupera el margen anterior. Tope: +30% sobre el precio actual.</>,
  },
  costo_unitario: {
    titulo: 'Costo unitario',
    texto: <>Costo de ventas del período ÷ unidades vendidas. El costo de ventas sigue el criterio de margen: ventas − margen bruto.</>,
  },
  aporte_margen: {
    titulo: 'Aporte al margen',
    texto: <>Margen en Q de la fila ÷ margen en Q total de la selección.</>,
  },

  // ======================= Panel =======================
  health_score: {
    titulo: 'Health Score (0–100)',
    texto: <>
      Promedio ponderado de 7 puntajes, cada uno de 0 a 100:
      <L>
        <li>Crecimiento de ventas 20% · margen bruto 20% · EBITDA % 15%</li>
        <li>Cobertura CxC/CxP 15% · cartera vencida 10%</li>
        <li>Concentración del cliente #1 10% · disciplina de crédito 10%</li>
      </L>
      <Nota>80+ excelente · 65–79 saludable · 50–64 atención · menos de 50 crítico.</Nota>
    </>,
  },
  score_componentes: {
    titulo: 'Puntajes del Health Score',
    texto: <>
      <L>
        <li><strong>Crec.:</strong> 50 + 3 × variación % de ventas.</li>
        <li><strong>Margen:</strong> (margen % − 15) × 4.</li>
        <li><strong>EBITDA:</strong> (EBITDA % − 5) × 6.</li>
        <li><strong>WC:</strong> (cobertura CxC/CxP − 0.5) × 100.</li>
        <li><strong>Cobros:</strong> 100 − 2 × % de la cartera vencida.</li>
        <li><strong>Concent.:</strong> 100 − 2 × % de ventas del cliente #1.</li>
        <li><strong>Disc.:</strong> 100 − 3 × % de facturas con más días que el crédito pactado.</li>
      </L>
      <Nota>Cada puntaje se limita entre 0 y 100.</Nota>
    </>,
  },
  ebitda: {
    titulo: 'EBITDA estimado',
    texto: <>
      Margen bruto − gastos operativos del período. Margen % EBITDA = EBITDA ÷ ventas.
      <Nota>Es una aproximación: solo incluye los gastos que se registran como compras de “Gastos de Operación” en el ERP. Nómina y otros gastos fuera del ERP no están.</Nota>
    </>,
  },
  posicion_neta_wc: {
    titulo: 'Posición neta de capital de trabajo',
    texto: <>Saldo por cobrar − saldo por pagar, de documentos emitidos en el período. Cobertura = CxC ÷ CxP: arriba de 1× se cobra más de lo que se debe.</>,
  },
  dso_panel: {
    titulo: 'DSO · días cobrando',
    texto: <>
      Lo que los clientes deben hoy ÷ lo que se vende en un día (con IVA, promedio del período).
      <Nota>No cuenta facturas vencidas hace más de 90 días: se tratan como cobro dudoso y distorsionarían el número. Mismo cálculo que Análisis.</Nota>
    </>,
  },
  dio_panel: {
    titulo: 'DIO · días de inventario',
    texto: <>Inventario a costo hoy ÷ costo de venta diario del período. Mismo cálculo que Análisis.</>,
  },
  dpo_panel: {
    titulo: 'DPO · días pagando',
    texto: <>
      Lo que se debe hoy a proveedores ÷ lo que se compra en un día (con IVA, promedio del período).
      <Nota>No cuenta facturas de proveedor vencidas hace más de 90 días: casi siempre son saldos viejos sin depurar en el ERP, no deudas reales. Mismo cálculo que Análisis.</Nota>
    </>,
  },
  ccc_panel: {
    titulo: 'Ciclo de conversión de efectivo',
    texto: <>DSO + DIO − DPO: días que el efectivo queda atrapado entre pagar a proveedores y cobrar a clientes. Es el mismo número que en Análisis.</>,
  },
  cascada_pl: {
    titulo: 'Cascada P&L',
    texto: <>
      Ventas sin IVA − costo de ventas (COGS) = margen bruto − gastos operativos = EBITDA estimado.
      <Nota>Cada barra mide exactamente su monto: los totales parten de cero y las restas bajan desde el subtotal anterior. Si hay ventas de productos que aún no tienen costo, aparecen como paso gris «Sin costo»: no entran al margen bruto, así que Ventas − COGS − Sin costo = Margen bruto.</Nota>
    </>,
  },
  aging_cxc: {
    titulo: 'Antigüedad de CxC',
    texto: <>Saldo por cobrar del último corte del reporte de cartera del ERP, separado por días desde el vencimiento de cada documento. Solo documentos emitidos en el período.</>,
  },
  aging_cxp: {
    titulo: 'Antigüedad de CxP',
    texto: <>Saldo por pagar separado por días desde la fecha de vencimiento real de cada factura de proveedor. Solo facturas emitidas en el período.</>,
  },
  facturacion_yoy: {
    titulo: 'Facturación mensual',
    texto: <>Barras: ventas sin IVA de cada mes y del mismo mes del año anterior. Línea: margen % del mes. La línea punteada es el promedio mensual del período.</>,
  },
  calificacion_linea: {
    titulo: 'Calificación de tus líneas (0–100)',
    texto: <>
      Promedio ponderado de 5 puntajes, cada uno de 0 a 100, calculado solo con los productos de tus líneas en el período elegido arriba:
      <L>
        <li>Ventas 25% · margen 25% · rotación 20%</li>
        <li>Inventario quieto 15% · quiebres de stock 15%</li>
      </L>
      Si una dimensión no se puede medir (p. ej. una línea sin ventas el año anterior o sin inventario), se omite y se reparten sus pesos entre las demás.
      <Nota>80+ excelente · 65–79 saludable · 50–64 atención · menos de 50 crítico.</Nota>
    </>,
  },
  calificacion_componentes: {
    titulo: 'Puntajes de la calificación',
    texto: <>
      <L>
        <li><strong>Ventas:</strong> 50 + 3 × variación % de ventas contra el mismo período del año anterior (igual que el Health Score).</li>
        <li><strong>Margen:</strong> 70 + 8 × cambio del margen bruto en puntos contra el año anterior. Se mide contra la misma línea porque cada una tiene su propio nivel de margen.</li>
        <li><strong>Rotación:</strong> días de inventario de la línea, el mismo de Rotación, Inventario y Capital inmovilizado (inventario al corte ÷ costo de ventas diario). 60 días o menos = 100; 365 o más = 0.</li>
        <li><strong>Inv. quieto:</strong> % del valor en stock lento o inmovilizado (mismo criterio que Capital inmovilizado). 20% o menos = 100; 90% o más = 0.</li>
        <li><strong>Quiebres:</strong> % de los artículos con demanda recurrente (salida en 3 de los últimos 6 meses) que están en cero y sin tránsito. 0% = 100; 33% o más = 0.</li>
      </L>
      <Nota>Cada puntaje se limita entre 0 y 100. Verde 75+, amarillo 55–74, rojo menos de 55.</Nota>
    </>,
  },
  facturacion_lineas: {
    titulo: 'Facturación de tus líneas',
    texto: <>
      Suma sin IVA de las líneas de factura (tipo FACT) emitidas en el período elegido arriba, solo de los productos de tus líneas (marca del ERP).
      Es la misma cifra que muestra Ventas para ti en el mismo período. Las notas de crédito casi no se registran en el ERP, así que no se restan.
      <Nota>Debajo: la misma suma en el mismo rango de fechas un año antes, cuántas facturas distintas y cuántos clientes distintos la componen.</Nota>
    </>,
  },
  facturacion_yoy_sin_margen: {
    titulo: 'Facturación mensual',
    texto: <>Barras: ventas sin IVA de cada mes y del mismo mes del año anterior. La línea punteada es el promedio mensual del período.</>,
  },
  compras_mp: {
    titulo: 'Compras de materia prima',
    texto: <>Compras sin IVA del período de artículos que no son gasto operativo. % = compras ÷ ventas del período.</>,
  },
  gastos_operativos: {
    titulo: 'Gastos operativos',
    texto: <>Compras sin IVA del período de artículos con categoría “Gastos de Operación” en el ERP. % = gastos ÷ ventas del período.</>,
  },
  rotacion_inventario_ventas: {
    titulo: 'Rotación de inventarios',
    texto: <>Costo vendido anualizado ÷ inventario al corte (producto terminado + materia prima: la materia prima termina convertida en costo de ventas). Si la selección es solo materia prima, se usa su consumo en producción anualizado ÷ su inventario, medido con el kardex del ERP. Las compras nunca se usan como consumo.</>,
  },
  mix_lineas: {
    titulo: 'Mix de líneas',
    texto: <>Las 6 subcategorías (líneas) con más ventas del período, con su margen %. No incluye artículos genéricos del ERP (GENARTICULO, GENSERV…).</>,
  },
  mix_categorias: {
    titulo: 'Mix de categorías',
    texto: <>Las 8 categorías (campo marca del ERP: Laminados, Liners, Soplado…) con más ventas del período, con su margen %. No incluye artículos genéricos del ERP (GENARTICULO, GENSERV…).</>,
  },
  mix_categorias_sin_margen: {
    titulo: 'Mix de categorías',
    texto: <>Las 8 categorías (campo marca del ERP: Laminados, Liners, Soplado…) con más ventas del período. No incluye artículos genéricos del ERP (GENARTICULO, GENSERV…).</>,
  },
  mix_lineas_sin_margen: {
    titulo: 'Mix de líneas',
    texto: <>Las 6 subcategorías (líneas) con más ventas del período. No incluye artículos genéricos del ERP (GENARTICULO, GENSERV…).</>,
  },
  top_deudores: {
    titulo: 'Top clientes deudores',
    texto: <>Clientes con mayor saldo por cobrar de documentos emitidos en el período.</>,
  },
  top_proveedores_cxp: {
    titulo: 'Top proveedores por pagar',
    texto: <>Proveedores con mayor saldo pendiente en facturas emitidas en el período.</>,
  },
  cxc_criticas: {
    titulo: 'CxC con +60 días de atraso',
    texto: <>Documentos con saldo pendiente cuyo vencimiento fue hace más de 60 días, ordenados por saldo.</>,
  },

  // ======================= Compras / Gastos =======================
  gasto_compras: {
    titulo: 'Compras (sin IVA)',
    texto: <>
      Suma sin IVA de las líneas de factura de proveedor emitidas en el período, con los filtros de arriba
      (tipo de compra, producto y proveedor). Se compara con el mismo rango de fechas del año anterior.
      <Nota>Incluye todo lo que se factura como compra en el ERP: materiales, servicios, gastos y activo fijo. Usá “Tipo de compra” para separarlos.</Nota>
    </>,
  },
  tipo_compra: {
    titulo: 'Tipo de compra',
    texto: <>
      Cada línea se clasifica por la jerarquía del artículo en el ERP:
      <L>
        <li><strong>Materiales e insumos:</strong> artículos que entran al inventario (laminados, liners, resinas, tapas…).</li>
        <li><strong>Costos de producción:</strong> servicios, repuestos, mantenimiento y materiales cargados al costo (categoría contable “Costo de Producción”).</li>
        <li><strong>Gastos de importación:</strong> fletes, aduana y demás costos de traer mercadería.</li>
        <li><strong>Gastos de operación:</strong> categoría contable “Gastos de Operación” y costos administrativos.</li>
        <li><strong>Activo fijo:</strong> mobiliario y equipo.</li>
      </L>
    </>,
  },
  compras_mensual: {
    titulo: 'Compras por mes',
    texto: <>Compras sin IVA de cada mes del período, apiladas por tipo de compra. La línea punteada es el mismo mes del año anterior (con los mismos filtros).</>,
  },
  inflacion_compras: {
    titulo: 'Variación de precios',
    texto: <>
      Cuánto cambió el precio unitario de los <strong>mismos artículos</strong> comprados en ambos períodos.
      <L>
        <li>Precio de cada período = compras sin IVA ÷ unidades.</li>
        <li>Promedio ponderado = Σ (precio actual − precio anterior) × unidades actuales ÷ Σ precio anterior × unidades actuales.</li>
      </L>
      <Nota>Solo materiales e insumos: los servicios y gastos no tienen un precio unitario comparable. Rojo = se paga más caro.</Nota>
    </>,
  },
  sobrecosto_precio: {
    titulo: 'Impacto del precio',
    texto: <>(Precio actual − precio del año anterior) × unidades compradas en el período. Es lo que se pagó de más (o de menos) solo por el cambio de precio. Sobrecosto = suma de los artículos que subieron; ahorro = de los que bajaron.</>,
  },
  cobertura_precios: {
    titulo: 'Cobertura de la comparación',
    texto: <>Qué parte de las compras de materiales del período corresponde a artículos que también se compraron el año anterior (valorados a precio anterior). El resto son artículos nuevos y no tienen contra qué compararse.</>,
  },
  precio_unitario_compra: {
    titulo: 'Precio unitario',
    texto: <>Compras sin IVA ÷ unidades compradas en el período. El “último precio” es el de la factura más reciente; el rango es el mínimo y máximo pagado en el período.</>,
  },
  compras_moneda: {
    titulo: 'Moneda de la factura de compra',
    texto: <>
      Cada factura de proveedor se registra en Profit en quetzales, dólares o euros. Los montos de Compras
      van siempre en Q: el ERP convierte cada factura con su propia tasa de cambio (la que trae la factura).
      <L>
        <li><strong>En azul:</strong> lo facturado en dólares (US$) o euros (€), tal como lo cobró el proveedor (total sin IVA en la moneda original, del ERP).</li>
        <li><strong>Etiqueta US$ / €:</strong> el proveedor, artículo o factura se compró en esa moneda; “Q + ext.” = parte en quetzales y parte en otra moneda.</li>
      </L>
      <Nota>El monto en Q ya incluye lo facturado en otra moneda (no se suma dos veces). Es la misma moneda y tasa que muestra Cuentas por Pagar para esas facturas.</Nota>
    </>,
  },
  precio_moneda_original: {
    titulo: 'Precio en moneda original',
    texto: <>
      Para artículos que el proveedor factura en dólares o euros: precio = compras sin IVA en esa moneda ÷ unidades
      del período. La variación “en US$” o “en €” compara el precio en esa moneda contra el año anterior, sin el efecto
      del tipo de cambio; la diferencia con la variación en Q es lo que movió la tasa.
      <Nota>Solo se muestra si el artículo se compró en una sola moneda en el período (y en la misma el año anterior, para la variación).</Nota>
    </>,
  },
  puente_compras: {
    titulo: '¿Por qué cambió el gasto?',
    texto: <>
      Descompone la diferencia contra el año anterior, artículo por artículo:
      <L>
        <li><strong>Precio:</strong> (precio actual − anterior) × unidades actuales.</li>
        <li><strong>Volumen:</strong> (unidades actuales − anteriores) × precio anterior.</li>
        <li><strong>Nuevos / ya no se compraron:</strong> artículos comprados solo en uno de los dos períodos.</li>
        <li><strong>Servicios y gastos:</strong> diferencia de todo lo que no es material de inventario.</li>
      </L>
    </>,
  },
  top_categorias_compras: {
    titulo: 'Categorías de compra',
    texto: <>Compras sin IVA agrupadas por la jerarquía de producto: categoría (marca en el ERP) › subcategoría (línea) › sublínea.</>,
  },
  categorias_compras: {
    titulo: 'Compras por categoría',
    texto: <>
      Compras sin IVA agrupadas por el siguiente nivel de la jerarquía según el filtro de producto:
      categoría (marca en el ERP) › subcategoría (línea) › sublínea › artículo.
      <Nota>“Var. precio” es la variación de precios de los artículos de ese grupo comprados en ambos períodos.</Nota>
    </>,
  },
  top_proveedores: {
    titulo: 'Proveedores',
    texto: <>Proveedores ordenados por compras sin IVA del período. % = compras al proveedor ÷ compras totales con los mismos filtros.</>,
  },
  concentracion_proveedores: {
    titulo: 'Concentración de proveedores',
    texto: <>Cuántos proveedores, de mayor a menor, suman el 80% de las compras del período, y qué % suman los 5 más grandes. Mucha concentración = más riesgo si uno falla o sube precios.</>,
  },
  acumulado_pct: {
    titulo: '% acumulado',
    texto: <>Suma del % de este proveedor y de todos los que están arriba de él en el ranking por compras (curva de Pareto).</>,
  },
  proveedores_nuevos: {
    titulo: 'Proveedores nuevos',
    texto: <>Proveedores con compras en el período a los que no se les compró nada en el mismo período del año anterior.</>,
  },
  proveedores_dejados: {
    titulo: 'Ya no se les compró',
    texto: <>Proveedores con compras en el mismo período del año anterior y ninguna en el período actual.</>,
  },
  dias_pago_proveedor: {
    titulo: 'Días de pago',
    texto: <>
      Días reales entre la emisión de la factura y su último pago, promedio ponderado por monto, de las facturas
      por pagar del período que ya están pagadas. Debajo, el crédito que tiene el proveedor en su ficha del ERP.
    </>,
  },
  saldo_proveedor: {
    titulo: 'Por pagar',
    texto: <>Saldo pendiente hoy de todas las facturas por pagar del proveedor (sin importar la fecha de emisión).</>,
  },
  factura_promedio: {
    titulo: 'Factura promedio',
    texto: <>Compras sin IVA ÷ número de facturas del período. Debajo, el promedio mensual = compras ÷ meses del período.</>,
  },
  gasto_admin: {
    titulo: 'Gasto de administración',
    texto: <>
      Suma sin IVA de las facturas de compra con artículos de “Gastos de Operación” cuyo centro de costo
      (sublínea en el ERP) es “Administración”, emitidas en el período. Se compara con el mismo rango del año anterior.
      <Nota>Rojo = se gastó más que el año anterior.</Nota>
    </>,
  },
  pct_operativo_admin: {
    titulo: '% del gasto operativo',
    texto: <>Gasto de administración ÷ todo el gasto operativo del período (todos los centros de costo: administración, laminados, impresión, etc.).</>,
  },
  gasto_mensual_admin: {
    titulo: 'Gasto por mes',
    texto: <>Promedio mensual = gasto del período ÷ meses del período (días ÷ 30.4). La proyección anual multiplica ese promedio por 12. En la gráfica, el mes en curso está incompleto.</>,
  },
  rubro_admin: {
    titulo: 'Rubros',
    texto: <>
      Agrupación de la plataforma para leer los conceptos contables más fácil:
      <L>
        <li><strong>Instalaciones:</strong> alquileres, agua y energía, mantenimiento.</li>
        <li><strong>Servicios y tecnología:</strong> otros servicios, teléfono, software, equipo electrónico, suscripciones, honorarios.</li>
        <li><strong>Fletes e importación:</strong> pasajes, fletes y acarreos, gastos de importación.</li>
        <li><strong>Vehículos y viajes:</strong> gastos de vehículos, combustible, hospedaje, viáticos.</li>
        <li><strong>Personal:</strong> atención al personal, capacitación, uniformes y equipo SSO, gastos médicos.</li>
        <li><strong>Seguros y fianzas</strong> · <strong>Oficina y suministros</strong> · <strong>Otros</strong> (diversos, no deducibles, impuestos, multas, representación, publicidad).</li>
      </L>
    </>,
  },
  concepto_gasto: {
    titulo: 'Concepto de gasto',
    texto: <>
      En el ERP cada gasto se registra con un artículo cuyo nombre es el concepto contable; el código trae la cuenta
      (02GOA51106 → 5.1.1.06 Alquileres). Por mes = gasto del concepto ÷ meses del período. Proveedor principal = al que
      más se le pagó por ese concepto.
    </>,
  },
  recurrentes_admin: {
    titulo: 'Cargos que se repiten cada mes',
    texto: <>
      Mismo concepto y mismo proveedor facturado en al menos el 75% de los meses completos del período (mínimo 3).
      <L>
        <li><strong>Monto típico:</strong> la mediana de lo facturado en los meses con cargo.</li>
        <li><strong>Fijo:</strong> varía menos de 15% entre meses (contratos: alquiler, servicios fijos). <strong>Variable:</strong> depende del consumo (energía, combustible).</li>
      </L>
      <Nota>No se cuenta “El Portador” (proveedor genérico para compras sin proveedor identificado).</Nota>
    </>,
  },
  proveedores_admin: {
    titulo: 'Proveedores de administración',
    texto: <>Proveedores ordenados por gasto de administración del período. “Qué se le paga” lista los conceptos facturados por ese proveedor.</>,
  },
  iva_acreditable: {
    titulo: 'IVA acreditable',
    texto: <>IVA de las facturas de compra del período. El % es IVA ÷ base sin IVA.</>,
  },
  gasto_operativo: {
    titulo: 'Gasto operativo',
    texto: <>
      Suma sin IVA de las facturas de compra del período con artículos de “Gastos de Operación” en el ERP
      (con los filtros de centro, rubro y proveedor). Se compara con el mismo rango del año anterior; rojo = se gastó más.
    </>,
  },
  centros_costo: {
    titulo: 'Centros de costo',
    texto: <>
      El ERP registra el centro de costo en la sublínea del artículo de gasto (Administración, Laminados, Impresión…).
      La barra de cada centro está dividida por rubro; debajo, sus conceptos más grandes.
    </>,
  },
  gasto_vs_ventas: {
    titulo: 'Gasto contra ventas',
    texto: <>
      Gasto operativo ÷ ventas sin IVA del mismo período (o del mismo mes). “Por cada Q100 vendidos” = cuántos quetzales
      se fueron en gasto operativo. La comparación es en puntos contra el mismo período del año anterior.
      <Nota>Un mes alto puede ser un mes de ventas bajas, no necesariamente de más gasto.</Nota>
    </>,
  },
  reposicion: {
    titulo: 'Recomendación de reposición',
    texto: <>
      <L>
        <li><strong>Consumo</strong> = unidades compradas en los últimos N meses ÷ N.</li>
        <li><strong>Cobertura</strong> = (stock + en tránsito) ÷ consumo diario.</li>
        <li><strong>Cantidad sugerida</strong> = consumo del horizonte + stock de seguridad (30% del consumo durante el lead time) − stock − en tránsito.</li>
        <li><strong>Valor</strong> = cantidad × último costo. Proveedor sugerido = al que más se le compró en 12 meses.</li>
      </L>
    </>,
  },
  prioridad_reposicion: {
    titulo: 'Prioridad',
    texto: <>
      Según cobertura vs lead time (tiempo de entrega del proveedor):
      <L>
        <li><strong>Urgente:</strong> alcanza para menos que el lead time.</li>
        <li><strong>Alta:</strong> menos de 1.5× el lead time.</li>
        <li><strong>Media:</strong> menos de 2.5×.</li>
        <li><strong>OK:</strong> 2.5× o más.</li>
      </L>
    </>,
  },

  // ======================= Inventario =======================
  valor_stock: {
    titulo: 'Valor en stock',
    texto: <>Existencia × costo promedio del ERP, en la foto más reciente del inventario.</>,
  },
  articulos_con_stock: {
    titulo: 'Artículos con stock',
    texto: <>Códigos con existencia mayor a cero en la última foto del inventario.</>,
  },
  margen_teorico: {
    titulo: 'Margen bruto teórico',
    texto: <>
      Promedio simple del margen de lista de cada artículo: (precio de venta 1 − costo promedio) ÷ precio de venta 1, solo de los que tienen margen positivo.
      <Nota>No pondera por volumen ni usa precios reales de venta; para el margen real ver Ventas o Márgenes.</Nota>
    </>,
  },
  transito: {
    titulo: 'Stock en tránsito',
    texto: <>Unidades pedidas que aún no llegan × costo promedio.</>,
  },
  lead_time_reposicion: {
    titulo: 'Lead time',
    texto: <>
      Días entre emitir el pedido y recibir la mercadería. Define la prioridad (cobertura menor al lead time = urgente; menor a 1.5× = alta; menor a 2.5× = media) y el stock de seguridad (30% de la demanda durante el lead time).
      <Nota>Se usa el lead time general (selector de arriba) salvo que la línea tenga uno propio, que se cambia en la tarjeta de la línea (pestaña “Por línea”) o junto al filtro de línea. El lead propio se recuerda en este navegador.</Nota>
    </>,
  },
  // ======================= Análisis › Ventas vs compras =======================
  vc_vendido: {
    titulo: 'Vendido',
    texto: <>Suma sin IVA de las facturas de venta (FACT) del tramo. Debajo, el cambio contra el mismo tramo del año anterior.</>,
  },
  vc_comprado: {
    titulo: 'Comprado',
    texto: <>Suma sin IVA de las facturas de compra del tramo. Con “Materiales e insumos” solo cuenta material de inventario; con “Todas” incluye gastos, fletes, importación y activo fijo. Debajo, el cambio contra el año anterior.</>,
  },
  vc_diferencia: {
    titulo: 'Diferencia',
    texto: <>Vendido − comprado, en quetzales. Negativo (rojo) = se compró más de lo que se vendió en ese grupo.</>,
  },
  vc_compra_venta: {
    titulo: 'Compra / venta',
    texto: <>Comprado ÷ vendido. Arriba de 100% (rojo) se compró más de lo que se vendió. “Solo compras” = el grupo no tuvo ventas.</>,
  },
  vc_delta_uds: {
    titulo: 'Δ inventario (unidades)',
    texto: <>
      Unidades compradas − unidades vendidas en el tramo, en la unidad de medida del ERP de cada artículo.
      <L>
        <li><strong>Positivo:</strong> entraron más unidades de las que salieron vendidas; el inventario creció.</li>
        <li><strong>Negativo:</strong> se vendió más de lo que se compró; salió de inventario o de producción propia.</li>
      </L>
      Debajo, las unidades compradas y vendidas, y el delta del mismo tramo del año anterior.
      <Nota>“Incluye materia prima” = más de la mitad de lo comprado es materia prima según el Tipo Uso del ERP (resina, rollos madre), así que compara unidades distintas (p. ej. kilos contra piezas). Úsalo como referencia, no como existencia exacta.</Nota>
    </>,
  },
  costo_vendido: {
    titulo: 'Costo vendido',
    texto: <>Costo de las facturas de venta del período, con el mismo criterio que el margen (ventas − margen bruto).</>,
  },
  compras_periodo: {
    titulo: 'Compras del período',
    texto: <>Compras sin IVA de materia prima y mercadería en el período, sin gastos operativos.</>,
  },
  rotacion_anual: {
    titulo: 'Rotación anual',
    texto: <>Costo vendido del período anualizado ÷ valor del inventario hoy. Días de inventario = inventario ÷ costo vendido diario.</>,
  },
  sin_venta_periodo: {
    titulo: 'Con stock y sin venta',
    texto: <>
      Valor de los artículos con existencia que no tuvieron ninguna factura de venta en el período.
      <Nota>Incluye materia prima, que no se vende directamente; para distinguirla ver Análisis › Capital inmovilizado.</Nota>
    </>,
  },
  dias_inventario_grupo: {
    titulo: 'Días de inventario',
    texto: <>Valor del stock del grupo ÷ su costo vendido diario en el período. “Sin venta en el período” = sin costo vendido.</>,
  },
  inv_tipo_articulo: {
    titulo: 'Tipo de artículo',
    texto: <>
      Según el campo “Tipo Uso” de la ficha del artículo en el ERP: <strong>Materia prima</strong>, <strong>Producto terminado</strong> o <strong>Consumo / gasto</strong> (servicios y consumibles).
      <Nota>Si un artículo no tiene Tipo Uso, se deduce: producto si se ha vendido, materia prima si solo se ha comprado, sin trazabilidad si no tiene compras ni ventas.</Nota>
    </>,
  },
  inv_movimiento: {
    titulo: 'Movimiento mensual',
    texto: <>
      Kardex del ERP, mes a mes, en quetzales a costo o en unidades del artículo. <strong>Compras</strong>: entradas por compra menos devoluciones a proveedor.
      <strong> Producción</strong>: lo que entró por órdenes de transformación (ajuste de salida y de entrada en el mismo documento) o generación de compuesto.
      <strong> Ventas</strong>: facturas y notas de entrega menos devoluciones de clientes. <strong>Consumo en producción</strong>: materia prima que salió en esas mismas órdenes.
      <strong> Ajustes</strong>: ajustes de un solo sentido (conteo, merma). Los traslados entre bodegas no cambian el total. Solo artículos de inventario: servicios, fletes y artículos de gasto no entran.
      <Nota>Saldo al cierre = existencia de hoy (foto del ERP) menos lo que se movió después de ese mes; el saldo inicial es el cierre del mes anterior. En quetzales es aproximado: los cambios de costo promedio no pasan por el kardex.</Nota>
    </>,
  },
  inv_salida: {
    titulo: 'Salida mensual del período',
    texto: <>En quetzales a costo y, debajo, en unidades del artículo. Producto terminado: costo de ventas y unidades facturadas. Materia prima y consumo: consumo en producción más venta, según el kardex del ERP (valor y cantidad de las mismas salidas). Las compras no cuentan como salida. Salida mensual = salida del período ÷ días del período × 30.</>,
  },
  inv_dias: {
    titulo: 'Días de inventario',
    texto: <>
      Valor del stock a costo al corte ÷ costo de ventas diario del período (costo de ventas del período ÷ días del período) de todos los artículos del grupo, incluida la materia prima que se vende directo y los que hoy no tienen stock. Si el grupo es solo materia prima: su valor ÷ su consumo diario en producción + venta del kardex del ERP. Los dos flujos nunca se suman: la materia prima consumida ya está dentro del costo de ventas.
      <Nota>Es el mismo número en Inventario, Rotación de inventarios, Capital inmovilizado y la calificación de línea del panel. Rotación = 365 ÷ días.</Nota>
    </>,
  },
  inv_cobertura: {
    titulo: 'Cobertura por artículo',
    texto: <>Días de inventario de cada artículo (el mismo número que en Rotación y Capital inmovilizado): valor en stock al corte ÷ salida diaria del período. Producto terminado: costo vendido. Materia prima: consumo en producción + venta directa, según el kardex del ERP (salidas de bodega a producción menos el sobrante que regresa, más venta directa).</>,
  },
  inv_objetivo: {
    titulo: 'Cobertura objetivo',
    texto: <>Días de inventario que se consideran sanos para tener en bodega. Lo que pase de ese nivel cuenta como exceso. Cámbialo para ver cuánto capital se liberaría con una política más o menos holgada (con importaciones de ~45 días, 90 es razonable).</>,
  },
  inv_quieto: {
    titulo: 'Capital quieto',
    texto: <>Suma de estados lento e inmovilizado. Producto terminado se mide con su costo vendido; materia prima, con su consumo en producción del kardex del ERP.</>,
  },
  inv_exceso: {
    titulo: 'Exceso de inventario',
    texto: <>Valor en stock − salida diaria × objetivo, si es positivo. La salida es el costo vendido (producto terminado) o el consumo en producción + venta del kardex (materia prima). Las compras no cuentan como salida.</>,
  },
  inv_nunca_usado: {
    titulo: 'Comprado y nunca usado',
    texto: <>Materia prima con stock que tiene compras registradas en el kardex del ERP (desde 2023) y nunca ha salido a producción ni se ha vendido. Puede ser material para un pedido próximo, o recibido con un código distinto al que consume producción. Se calcula con todo el inventario (no depende del período).</>,
  },
  inv_quiebre: {
    titulo: 'Quiebre de stock',
    texto: <>Artículo en cero, sin tránsito, con demanda recurrente: salida en al menos 3 de los últimos 6 meses y alguna en los últimos 90 días. Producto terminado: ventas. Materia prima: consumo en producción del kardex del ERP (las compras no cuentan); no incluye material que se produce en planta (cortes e intermedios), que se fabrica al consumirse.</>,
  },
  inv_abc: {
    titulo: 'Clasificación ABC',
    texto: <>Pareto por salida del período: A suma el primer 80%, B el siguiente 15% y C el resto. La salida es el costo vendido (producto terminado) o el consumo en producción + venta del kardex (materia prima). Sin salida medida = no salió nada en el período.</>,
  },
  inv_matriz_abc: {
    titulo: 'Matriz ABC × cobertura',
    texto: <>Valor en stock cruzando la clase ABC con los días de cobertura de cada artículo. Bordes rojos: artículos A con menos de 30 días (riesgo de quiebre) y C o sin salida con más de 180 días (capital estancado).</>,
  },
  inv_unidades: {
    titulo: 'Existencia en unidades',
    texto: <>Unidades físicas en bodega según la foto más reciente del ERP (stock actual), en la unidad de cada artículo; debajo, las que vienen en tránsito. En grupos (categoría, proveedor, clase ABC) es la suma simple de unidades: el ERP no trae unidad de medida, así que puede mezclar metros, kilos o rollos.</>,
  },
  inv_composicion: {
    titulo: 'Inventario por grupo',
    texto: <>Valor en stock, días de inventario, % en estado lento o inmovilizado, exceso sobre la cobertura objetivo y quiebres de cada grupo de la jerarquía Categoría › Subcategoría › Sublínea.</>,
  },
  inv_dias_sin_mov: {
    titulo: 'Tiempo desde la última venta directa',
    texto: <>Días desde la última venta del artículo. Para materias primas o registros sin trazabilidad de salida, queda pendiente. La última compra se muestra por separado y no demuestra consumo.</>,
  },
  inv_proveedor: {
    titulo: 'Proveedor principal',
    texto: <>
      La foto de inventario del ERP no trae proveedor, así que a cada artículo se le asigna el proveedor al que más se le compró (monto sin IVA) en los últimos 24 meses.
      <Nota>“Sin compras registradas”: artículos fabricados o que no se compraron en 24 meses.</Nota>
    </>,
  },
  top_proveedores_stock: {
    titulo: 'Proveedores por valor en stock',
    texto: <>Valor del stock con existencia, agrupado por el proveedor asignado al artículo en el ERP.</>,
  },

  // ======================= Tesorería =======================
  efectivo_bancos: {
    titulo: 'Efectivo en bancos',
    texto: <>
      Saldo en libros de las cuentas bancarias al corte (fin del período): entradas − salidas de todos los movimientos bancarios registrados en Profit hasta esa fecha, sin anulados. Dólares y euros se pasan a quetzales con el tipo de cambio de referencia.
      <Nota>Es el saldo según Profit, no el estado de cuenta del banco. La diferencia con el banco son las partidas en tránsito (ver Conciliación bancaria).</Nota>
    </>,
  },
  tipo_cambio_ref: {
    titulo: 'Tipo de cambio de referencia',
    texto: <>
      Mediana de la tasa de los 10 movimientos bancarios más recientes de cada moneda hasta el corte. No se usan las tasas redondas (8.00 por dólar, 10.00 por euro), que en el ERP son un valor puesto a mano, no el cambio del día.
      <Nota>Se usa una sola tasa por moneda para todo: así los saldos y los flujos de cada mes se pueden sumar y comparar.</Nota>
    </>,
  },
  liquidez_neta: {
    titulo: 'Liquidez neta',
    texto: <>Efectivo en bancos + por cobrar − por pagar. Responde: si se cobrara y pagara todo hoy, ¿cuánto quedaría en bancos? Cobertura = (efectivo + CxC) ÷ CxP.</>,
  },
  flujo_caja_bancos: {
    titulo: 'Flujo de caja en bancos',
    texto: <>
      Barras: dinero que entró y salió de las cuentas bancarias cada mes, según los movimientos registrados en Profit, en quetzales con el tipo de cambio de referencia. Línea: saldo de todas las cuentas al cierre de cada mes.
      <Nota>No incluye los traslados entre cuentas propias (compra de dólares o euros, fondeo de la cuenta de planilla): no son entradas ni salidas de la empresa. Tampoco los movimientos anulados.</Nota>
    </>,
  },
  composicion_flujo: {
    titulo: 'De dónde entra y a dónde sale',
    texto: <>
      Entradas y salidas del período por tipo de movimiento en Profit. Cobros = módulo de cobranza; depósitos de caja = efectivo y cheques depositados desde caja; pagos a proveedores = módulo de pagos; impuestos e IGSS = órdenes de pago a SAT o IGSS; otras órdenes de pago = planilla, importaciones y gastos pagados por orden de pago.
      <Nota>% = parte del total de entradas o de salidas del período.</Nota>
    </>,
  },
  efectivo_cuentas: {
    titulo: 'Efectivo por cuenta',
    texto: <>Saldo en libros de cada cuenta al corte, en quetzales con el tipo de cambio de referencia. Al pasar el cursor se ve el saldo en la moneda de la cuenta.</>,
  },
  aging_comparado: {
    titulo: 'Antigüedad: por cobrar vs por pagar',
    texto: <>
      Saldos por días desde el vencimiento de cada documento, con los mismos tramos para clientes y proveedores. CxC del último corte del reporte de cartera del ERP; CxP con la fecha de vencimiento real de cada factura. Solo documentos emitidos en el período.
    </>,
  },
  vencimientos_semanas: {
    titulo: 'Vencimientos de las próximas 8 semanas',
    texto: <>
      Barras: saldo de facturas de clientes y de proveedores que vencen cada semana, contando desde hoy (documentos emitidos en el período). Línea: efectivo en bancos hoy + lo que vence por cobrar − lo que vence por pagar, acumulado.
      <Nota>Supone que todo se cobra y se paga en su fecha de vencimiento; no incluye planilla, impuestos ni lo ya vencido. Para una proyección completa, ver Proyecciones.</Nota>
    </>,
  },
  top_deudores_tesoreria: {
    titulo: 'Clientes con más saldo por cobrar',
    texto: <>Clientes con mayor saldo por cobrar en documentos emitidos en el período, con su parte vencida. % = parte del total por cobrar.</>,
  },
  cxc_vencida_pct: {
    titulo: 'Cartera vencida (%)',
    texto: <>Saldo de documentos de clientes que ya pasaron su fecha de vencimiento ÷ saldo total por cobrar, del último corte del reporte de cartera del ERP (documentos emitidos en el período). Semáforo: más de 30% rojo, de 25% a 30% amarillo, menos de 25% verde.</>,
  },
  cxc_total: {
    titulo: 'Por cobrar (CxC)',
    texto: <>Saldo pendiente de documentos de clientes emitidos en el período, según el último corte del reporte de cartera del ERP.</>,
  },
  cxc_moneda: {
    titulo: 'Moneda de los documentos',
    texto: <>
      Cada documento de cartera se emite en Profit en quetzales o en dólares. El ERP entrega el saldo en Q
      (convertido con la tasa de cambio de cada documento) y también el saldo en la moneda original.
      <L>
        <li><strong>Todas:</strong> montos en Q; los documentos en dólares suman su equivalente en quetzales.</li>
        <li><strong>Quetzales / Dólares:</strong> solo los documentos en esa moneda, con montos en esa moneda (US$ tal como se facturaron).</li>
      </L>
      <Nota>Las compras del cliente siempre van en Q (ventas sin IVA).</Nota>
    </>,
  },
  cxp_moneda: {
    titulo: 'Moneda de las facturas de proveedor',
    texto: <>
      Cada factura de proveedor se registra en Profit en quetzales, dólares o euros. El ERP entrega el saldo en Q
      (convertido con la tasa de cambio de cada factura) y también el saldo en la moneda original.
      <L>
        <li><strong>Todas:</strong> montos en Q; las facturas en dólares o euros suman su equivalente en quetzales.</li>
        <li><strong>Quetzales / Dólares / Euros:</strong> solo las facturas en esa moneda, con montos en esa moneda (tal como se facturaron).</li>
      </L>
      <Nota>
        El saldo en moneda original lleva la misma depuración que el saldo en Q (importaciones pagadas fuera del
        documento): si la depuración bajó el saldo en Q a cero, también queda en cero en dólares. Con filtro de
        moneda, las compras del proveedor son las de esa moneda, sin IVA y en esa moneda.
      </Nota>
    </>,
  },
  cxp_total: {
    titulo: 'Por pagar (CxP)',
    texto: <>Saldo pendiente de facturas de proveedor emitidas en el período.</>,
  },
  cxc_riesgo: {
    titulo: '+60 días',
    texto: <>Saldo de documentos vencidos hace más de 60 días.</>,
  },
  por_vencer: {
    titulo: 'Por vencer',
    texto: <>Saldo de documentos cuya fecha de vencimiento todavía no llega.</>,
  },
  proximos_pagos: {
    titulo: 'Próximos pagos',
    texto: <>Facturas de proveedor con saldo cuyo vencimiento cae en los próximos 30 días.</>,
  },
  credito_ficha_factura: {
    titulo: 'Crédito: ficha · factura',
    texto: <>
      <strong>Ficha:</strong> días de crédito pactados en el ERP. <strong>Factura:</strong> días entre la emisión y el vencimiento de esa factura.
      <Nota>Si la factura da más días que la ficha, el crédito se extendió.</Nota>
    </>,
  },
  dias_vencido: {
    titulo: 'Días',
    texto: <>Días desde la fecha de vencimiento hasta hoy. Si aún no vence, aparece al corriente.</>,
  },
  dias_restantes: {
    titulo: 'Días para el vencimiento',
    texto: <>Días que faltan desde hoy hasta la fecha de vencimiento de la factura. En rojo, 7 días o menos.</>,
  },
  atraso_promedio: {
    titulo: 'Atraso promedio',
    texto: <>Promedio simple, por documento, de los días transcurridos desde su vencimiento (0 si aún no vence). No pondera por monto.</>,
  },
  pct_cxp: {
    titulo: '% del CxP',
    texto: <>Saldo pendiente del proveedor ÷ saldo total por pagar.</>,
  },
  dias_credito: {
    titulo: 'Días de crédito',
    texto: <>Días de crédito pactados en la ficha del proveedor o cliente en el ERP.</>,
  },

  // ======================= Ficha de cliente (CxC) =======================
  cxc_por_cliente: {
    titulo: 'Todos los clientes',
    texto: <>
      Cada cliente con alguna factura o venta registrada (historia desde septiembre de 2024), tenga saldo o no, con las mismas cifras de su ficha.
      <L>
        <li><strong>Saldo, Por vencer y Vencido:</strong> todos sus documentos al último corte de cartera del ERP, sin importar cuándo se emitieron.</li>
        <li><strong>Paga en y A tiempo:</strong> facturas que el cliente terminó de pagar en el período.</li>
        <li><strong>Compras:</strong> ventas sin IVA facturadas al cliente en el período; se compara con el mismo rango del año anterior.</li>
      </L>
      <Nota>Por eso la suma puede diferir del Total por Cobrar de arriba, que solo cuenta documentos emitidos en el período. Clic en un cliente para ver su ficha.</Nota>
    </>,
  },
  saldo_cliente: {
    titulo: 'Saldo del cliente',
    texto: <>
      Todo lo que el cliente debe al último corte del reporte de cartera, sin importar cuándo se emitió el documento.
      <Nota>Por eso puede ser mayor que lo que suma en la lista de Cuentas por Cobrar, que solo cuenta documentos emitidos en el período.</Nota>
    </>,
  },
  dias_pago_real: {
    titulo: 'Días reales de pago',
    texto: <>
      Para cada factura ya pagada: fecha del último cobro − fecha de emisión. Promedio ponderado por el valor de la factura.
      <Nota>Solo facturas que terminaron de pagarse en el período. Se compara con el mismo rango del año anterior y con los días de crédito de su ficha.</Nota>
    </>,
  },
  atraso_pago: {
    titulo: 'Atraso al pagar',
    texto: <>
      Fecha del último cobro − fecha de vencimiento, ponderado por monto. Negativo = paga antes de vencer.
    </>,
  },
  pct_a_tiempo: {
    titulo: 'Pagado a tiempo',
    texto: <>% del monto de las facturas pagadas en el período cuyo último cobro fue en o antes de su vencimiento.</>,
  },
  plazo_facturado: {
    titulo: 'Plazo en factura',
    texto: <>
      Días entre emisión y vencimiento con que se emitieron sus facturas, ponderado por monto.
      <Nota>Si es mayor que los días de la ficha, se le está dando más crédito del pactado.</Nota>
    </>,
  },
  peor_atraso: {
    titulo: 'Peor atraso',
    texto: <>El mayor número de días que una factura pagada en el período se cobró después de vencer.</>,
  },
  estado_cuenta: {
    titulo: 'Estado de cuenta',
    texto: <>
      Documentos con saldo al último corte del reporte de cartera del ERP.
      <L>
        <li><strong>Valor:</strong> monto original de la factura (con IVA).</li>
        <li><strong>Abonado:</strong> valor − saldo.</li>
        <li><strong>Último abono:</strong> fecha del cobro más reciente aplicado a esa factura.</li>
      </L>
    </>,
  },
  facturado_cobrado: {
    titulo: 'Facturado vs cobrado',
    texto: <>
      <strong>Facturado:</strong> valor con IVA de las facturas emitidas en el mes. <strong>Cobrado:</strong> valor de las facturas que terminaron de pagarse en el mes.
      <Nota>Los abonos parciales cuentan hasta que la factura se liquida. El historial del ERP empieza en septiembre de 2024.</Nota>
    </>,
  },
  distribucion_atraso: {
    titulo: 'Cuándo paga',
    texto: <>Las últimas facturas pagadas (hasta 200), agrupadas por días entre el vencimiento y el último cobro, ponderadas por monto.</>,
  },
  compras_cliente: {
    titulo: 'Compras del cliente',
    texto: <>Ventas sin IVA facturadas al cliente en el período, mismo criterio que el módulo de Ventas. Se compara con el mismo rango del año anterior.</>,
  },
  frecuencia_compra: {
    titulo: 'Frecuencia de compra',
    texto: <>Días promedio entre fechas con compra en los últimos 12 meses: (última compra − primera) ÷ (días con compra − 1).</>,
  },
  senales_cliente: {
    titulo: 'Señales',
    texto: <>Reglas fijas sobre los números de esta ficha (atraso de más de 5 días, cambio de 7+ días en el tiempo de pago, compras ±15%, días sin comprar más de 2.5× su frecuencia). No es IA.</>,
  },


  // ---- Ficha de proveedor ----
  cxp_por_proveedor: {
    titulo: 'Todos los proveedores',
    texto: <>
      Cada proveedor del ERP, tenga saldo o no, con las mismas cifras de su ficha.
      <L>
        <li><strong>Le debemos y Vencido:</strong> saldo a hoy de todas sus facturas abiertas, sin importar cuándo se emitieron (ya depurado).</li>
        <li><strong>Le pagamos en y A tiempo:</strong> facturas que terminamos de pagar en el período.</li>
        <li><strong>Compras:</strong> sin IVA, facturadas en el período; se compara con el mismo rango del año anterior.</li>
      </L>
      <Nota>Por eso la suma puede diferir del Total por Pagar de arriba, que solo cuenta facturas emitidas en el período. Clic en un proveedor para ver su ficha.</Nota>
    </>,
  },
  saldo_proveedor: {
    titulo: 'Saldo con el proveedor',
    texto: <>
      Todo lo que se le debe hoy, sin importar cuándo se emitió la factura.
      <Nota>Ya viene depurado: se descuentan importaciones pagadas fuera del documento y residuos de retención que el ERP no aplicó. Por eso puede diferir del saldo en Profit y de la lista de Cuentas por Pagar, que solo cuenta facturas emitidas en el período.</Nota>
    </>,
  },
  dias_pago_proveedor: {
    titulo: 'Días en que le pagamos',
    texto: <>
      Para cada factura ya pagada: fecha del último pago − fecha de emisión. Promedio ponderado por el valor de la factura.
      <Nota>Solo facturas que terminamos de pagar en el período. Se compara con el mismo rango del año anterior y con los días de crédito de su ficha.</Nota>
    </>,
  },
  atraso_pago_prov: {
    titulo: 'Atraso al pagarle',
    texto: <>Fecha del último pago − fecha de vencimiento, ponderado por monto. Negativo = le pagamos antes de que venza (se usa menos crédito del disponible).</>,
  },
  pct_a_tiempo_prov: {
    titulo: 'Pagado a tiempo',
    texto: <>% del monto de las facturas pagadas en el período cuyo último pago fue en o antes de su vencimiento.</>,
  },
  plazo_facturado_prov: {
    titulo: 'Plazo en factura',
    texto: <>
      Días entre emisión y vencimiento de sus facturas, ponderado por monto.
      <Nota>Si es menor que los días de la ficha, nos está dando menos crédito del pactado.</Nota>
    </>,
  },
  peor_atraso_prov: {
    titulo: 'Peor atraso',
    texto: <>El mayor número de días que una factura pagada en el período se pagó después de vencer.</>,
  },
  estado_cuenta_cxp: {
    titulo: 'Facturas por pagar',
    texto: <>
      Facturas del proveedor con saldo pendiente hoy.
      <L>
        <li><strong>No. interno:</strong> número de la compra en el ERP; <strong>Factura prov.:</strong> número de la factura del proveedor.</li>
        <li><strong>Valor:</strong> monto original con IVA. <strong>Abonado:</strong> valor − saldo del ERP.</li>
        <li><strong>Depurado:</strong> parte del saldo del ERP que se confirmó pagada fuera del sistema y no se cuenta.</li>
      </L>
    </>,
  },
  facturado_pagado: {
    titulo: 'Facturado vs pagado',
    texto: <>
      <strong>Facturado:</strong> valor con IVA de las facturas del proveedor emitidas en el mes. <strong>Pagado:</strong> valor de las facturas que terminamos de pagar en el mes.
      <Nota>Los abonos parciales cuentan hasta que la factura se liquida. El historial del ERP empieza en septiembre de 2024.</Nota>
    </>,
  },
  distribucion_pago_prov: {
    titulo: 'Cuándo le pagamos',
    texto: <>Las últimas facturas pagadas (hasta 200), agrupadas por días entre el vencimiento y el último pago, ponderadas por monto.</>,
  },
  compras_proveedor: {
    titulo: 'Compras al proveedor',
    texto: <>Compras sin IVA facturadas por el proveedor en el período, mismo criterio que la página de Compras. Se compara con el mismo rango del año anterior.</>,
  },
  variacion_precio_prov: {
    titulo: 'Variación de precios',
    texto: <>
      Solo artículos que se le compraron en el período y en el mismo rango del año anterior: Σ (precio actual − precio anterior) × unidades actuales ÷ Σ precio anterior × unidades actuales.
      <Nota>Positivo = nos está cobrando más caro. El monto es lo pagado de más (o de menos) en el período solo por el cambio de precio.</Nota>
    </>,
  },
  senales_proveedor: {
    titulo: 'Señales',
    texto: <>Reglas fijas sobre los números de esta ficha (pagos más de 5 días antes o después del vencimiento, saldo vencido, compras ±15%, precios ±3%, plazo menor al de la ficha). No es IA.</>,
  },
  // ======================= Análisis =======================
  ciclo_caja: {
    titulo: 'Ciclo de caja',
    texto: <>
      Días de cobro + días de inventario − días de pago.
      <L>
        <li><strong>Cobro:</strong> lo que deben los clientes hoy ÷ ventas de un día (con IVA).</li>
        <li><strong>Inventario:</strong> inventario a costo hoy ÷ costo de lo vendido en un día.</li>
        <li><strong>Pago:</strong> lo que se debe a proveedores hoy ÷ compras de un día (con IVA).</li>
      </L>
      <Nota>Los promedios diarios son del período seleccionado. No se cuentan saldos vencidos hace más de 90 días (cobros dudosos y facturas de proveedor sin depurar), que se muestran aparte al final de la página.</Nota>
    </>,
  },
  // ======================= Rotación de inventarios =======================
  rotacion_inventario: {
    titulo: 'Rotación de inventarios',
    texto: <>
      Cuántas veces al año se vende y repone todo el inventario.
      <L>
        <li><strong>Fórmula:</strong> costo de ventas ÷ inventario al corte, ambos a costo.</li>
        <li>El costo de ventas del período se lleva a un año (× 365 ÷ días del período) para comparar períodos de distinto largo.</li>
      </L>
      <Nota>Más alto es mejor: 4× significa que el inventario se renueva cada 3 meses. Un grupo que solo tiene materia prima se mide con su consumo en producción del kardex del ERP (ver “Rotación por tipo”); nunca con las compras.</Nota>
    </>,
  },
  dias_inventario_rot: {
    titulo: 'Días de inventario',
    texto: <>
      Valor del stock a costo al corte ÷ costo de ventas diario del período (costo de ventas del período ÷ días del período) de todos los artículos del grupo, incluida la materia prima que se vende directo y los que hoy no tienen stock. Si el grupo es solo materia prima: su valor ÷ su consumo diario en producción + venta del kardex del ERP. Los dos flujos nunca se suman: la materia prima consumida ya está dentro del costo de ventas.
      <Nota>Es el mismo número en Inventario, Rotación de inventarios, Capital inmovilizado y la calificación de línea del panel. Rotación = 365 ÷ días.</Nota>
    </>,
  },
  costo_ventas_rot: {
    titulo: 'Costo de ventas',
    texto: <>
      Lo que costó la mercadería vendida en el período (COGS). Mismo criterio que Márgenes: el margen se mide con las líneas que traen costo y se aplica a las que no; si un artículo no tiene ninguna línea con costo, se usa el margen global.
      <Nota>Ya incluye la materia prima consumida para fabricar lo vendido.</Nota>
    </>,
  },
  inventario_promedio: {
    titulo: 'Inventario al corte',
    texto: <>
      Valor del inventario a costo en la foto más reciente del ERP. Es la base de la rotación y de los días de inventario en todo el sitio (Inventario, Capital inmovilizado, panel y ciclo de caja), para que el mismo grupo dé el mismo número en cualquier página.
    </>,
  },
  rotacion_por_tipo: {
    titulo: 'Rotación por tipo',
    texto: <>Producto terminado: costo de ventas ÷ inventario al corte. Materia prima: consumo en producción del período ÷ inventario al corte, medido con el kardex del ERP (salidas de bodega a producción menos el sobrante que regresa, más venta directa).</>,
  },
  salida_articulo: {
    titulo: 'Salida por artículo',
    texto: <>Producto terminado: costo vendido en el período. Materia prima: consumo en producción + venta directa del período, según el kardex del ERP (salidas de bodega a producción menos el sobrante que regresa, más venta directa). Las compras no cuentan como salida.</>,
  },
  inventario_vs_costo: {
    titulo: 'Peso en inventario vs en costo de ventas',
    texto: <>
      Qué parte del inventario total tiene cada grupo (azul) y qué parte del costo de ventas genera (verde).
      <Nota>Si el azul es mucho mayor que el verde, ese grupo acumula más inventario del que su venta justifica y rota más lento que el promedio.</Nota>
    </>,
  },
  sin_salida: {
    titulo: 'Sin salida medida',
    texto: <>Artículos con stock que no tuvieron salida en el período: ni costo vendido (producto terminado) ni consumo en producción o venta en el kardex (materia prima).</>,
  },
  distribucion_rotacion: {
    titulo: 'Cobertura del inventario',
    texto: <>Stock según su salida diaria: costo vendido para producto terminado, consumo en producción + venta del kardex para materia prima. Sin salida medida = no salió nada en el período.</>,
  },
  salida_mensual: {
    titulo: 'Ventas a costo y compras mensuales',
    texto: <>Costo vendido y compras sin IVA de la selección. Las compras son entradas; la diferencia con ventas a costo no permite concluir por sí sola que el inventario crece.</>,
  },
  capital_trabajo: {
    titulo: 'Capital de trabajo',
    texto: <>
      El dinero que el negocio tiene “atrapado” en la operación del día a día:
      <L>
        <li><strong>+ Por cobrar a clientes:</strong> facturas de clientes pendientes de pago.</li>
        <li><strong>+ Inventario:</strong> mercadería en bodega, valuada a costo.</li>
        <li><strong>− Por pagar a proveedores:</strong> facturas de proveedores aún no pagadas; ese dinero lo financia el proveedor.</li>
      </L>
      <Nota>
        Saldos a hoy. En cobros y pagos no se cuentan facturas vencidas hace más de 90 días: las de clientes se tratan como cobro dudoso y las de proveedores casi siempre son saldos viejos sin depurar en el ERP.
        El % compara ese dinero con las ventas de un año al ritmo del período: cuántos quetzales hay atrapados por cada Q100 vendidos.
      </Nota>
    </>,
  },
  caja_crecimiento: {
    titulo: 'Caja que pide el crecimiento',
    texto: <>Capital de trabajo como % de las ventas × el aumento anual de ventas si se repite el crecimiento del período vs el año anterior. Es la caja extra que el negocio inmoviliza para crecer.</>,
  },
  liberar_caja: {
    titulo: 'Caja que se libera',
    texto: <>Valor de un día del componente × 10 días. Cobro: ventas con IVA ÷ días; inventario: costo de venta ÷ días; pago: compras con IVA ÷ días.</>,
  },
  dias_reales: {
    titulo: 'Días reales de cobro y pago',
    texto: <>Para las facturas cobradas (o pagadas) cada mes: días entre la emisión y el último cobro (o pago), promediados y ponderados por monto.</>,
  },
  proyeccion_ventas: {
    titulo: 'Modelo de proyección',
    texto: <>
      Promedio de los últimos 12 meses × crecimiento interanual × estacionalidad del mes (atenuada al 50%, porque hay pocos años de historia).
      <Nota>Usa los meses completos; el mes en curso se compara con lo facturado a la fecha.</Nota>
    </>,
  },
  crecimiento_interanual: {
    titulo: 'Crecimiento interanual',
    texto: <>Ventas de los últimos 12 meses completos ÷ ventas de los 12 anteriores − 1.</>,
  },
  error_modelo: {
    titulo: 'Error típico del modelo',
    texto: <>
      Se pronosticaron los últimos 6 meses como si fuera un mes antes y se comparó con lo real. Error típico = raíz del error cuadrático medio (mínimo ±8%).
      <Nota>El rango probable (~80%) es ±1.28 × error × √meses de distancia.</Nota>
    </>,
  },
  flujo_entradas: {
    titulo: 'Entradas',
    texto: <>Cobro de la cartera pendiente en su vencimiento + el atraso histórico de cada cliente, más el cobro de las ventas proyectadas que aún no se facturan.</>,
  },
  flujo_salidas: {
    titulo: 'Salidas',
    texto: <>Pago a proveedores en su fecha de vencimiento, más las compras proyectadas al ritmo de los últimos 12 meses. No incluye nómina, impuestos ni deuda (no vienen del ERP).</>,
  },
  flujo_neto: {
    titulo: 'Flujo neto acumulado',
    texto: <>
      Entradas − salidas, acumuladas semana a semana desde hoy. No es saldo en caja porque no hay saldo bancario de partida.
      <Nota>Lo ya vencido se reparte en las primeras 4 semanas. CxC y CxP vencidas hace más de 90 días quedan fuera.</Nota>
    </>,
  },

  // ======================= Inventario quieto (Capital inmovilizado) =======================
  inventario: {
    titulo: 'Inventario a costo',
    texto: <>Existencia actual × costo promedio del ERP, en la foto más reciente del inventario. Solo cuenta artículos con existencia mayor a cero.</>,
  },
  por_validar: {
    titulo: 'Consumo por validar',
    texto: <>Stock sin forma de medir su salida. Desde dic-2026 la materia prima se mide con el kardex del ERP (consumo en producción), así que este estado ya no debería aparecer; si aparece, el artículo no tiene datos de salida y se conserva en el total sin clasificarse.</>,
  },
  inmovilizado: {
    titulo: 'Inmovilizado',
    texto: <>Stock sin ninguna salida en los últimos 180 días. Producto terminado: sin venta. Materia prima: sin consumo en producción ni venta en el kardex del ERP (los ajustes de conteo y los traslados entre bodegas no cuentan como salida).</>,
  },
  lento: {
    titulo: 'Lento',
    texto: <>Stock que supera 180 días al ritmo de salida de los últimos 180 días: costo vendido (producto terminado) o consumo en producción + venta del kardex (materia prima). Las compras no cuentan como salida.</>,
  },
  activo: {
    titulo: 'Activo',
    texto: <>Stock con cobertura de hasta 180 días al ritmo de salida de los últimos 180 días: costo vendido (producto terminado) o consumo en producción + venta del kardex (materia prima).</>,
  },
  quieto: {
    titulo: 'Capital quieto',
    texto: <>Capital quieto = inmovilizado + lento. <br />% quieto = capital quieto ÷ inventario a costo.</>,
  },
  cobertura: {
    titulo: 'Días de inventario',
    texto: <>
      Valor del stock a costo al corte ÷ costo de ventas diario del período (costo de ventas del período ÷ días del período) de todos los artículos del grupo, incluida la materia prima que se vende directo y los que hoy no tienen stock. Si el grupo es solo materia prima: su valor ÷ su consumo diario en producción + venta del kardex del ERP. Los dos flujos nunca se suman: la materia prima consumida ya está dentro del costo de ventas.
      <Nota>Es el mismo número en Inventario, Rotación de inventarios, Capital inmovilizado y la calificación de línea del panel. Rotación = 365 ÷ días.</Nota>
      <Nota>Los días usan el período del filtro; los estados activo, lento e inmovilizado se miden siempre con los últimos 180 días.</Nota>
    </>,
  },
  unidades: {
    titulo: 'Unidades en stock',
    texto: <>
      Existencia actual en la unidad de medida del ERP de cada artículo (rollos, kilos, millares, unidades…), en la foto más reciente del inventario.
      <Nota>En categorías y subcategorías es la suma de artículos que pueden tener distinta unidad de medida: sirve para ver volumen, no para comparar entre grupos.</Nota>
    </>,
  },
  articulos: {
    titulo: 'Artículos quietos',
    texto: <>Artículos en estado lento o inmovilizado, sobre el total de artículos con existencia.</>,
  },
  tipo: {
    titulo: 'Tipo de inventario',
    texto: <>
      Según el campo “Tipo Uso” de la ficha del artículo en el ERP: <strong>Materia prima</strong>, <strong>Producto terminado</strong> o <strong>Consumo / gasto</strong> (servicios y consumibles).
      <Nota>Si un artículo no tiene Tipo Uso, se deduce: producto si se ha vendido, materia prima si solo se ha comprado, sin trazabilidad si no tiene compras ni ventas.</Nota>
    </>,
  },
  antiguedad: {
    titulo: 'Tiempo desde la última salida',
    texto: <>Días desde la última venta registrada (producto terminado) o desde la última salida a producción o venta en el kardex (materia prima). La fecha de compra no se usa como fecha de salida.</>,
  },
  corte: {
    titulo: 'Foto al corte',
    texto: <>Es el stock de la última carga del ERP. No depende del filtro de período: las ventas y compras se miden en ventanas fijas (180 y 365 días) contadas desde hoy.</>,
  },
  categoria: {
    titulo: 'Categoría › Subcategoría › Sublínea',
    texto: <>Agrupación del catálogo del ERP: categoría = campo “marca” (Laminados, Liners…), subcategoría = “línea” y sublínea = “sublínea”. Es la misma que se usa en Ventas.</>,
  },

  // ======================= Conciliación bancaria =======================
  conc_saldo_libros: {
    titulo: 'Saldo en libros',
    texto: <>
      Suma de entradas − salidas (− IDB) de todos los movimientos bancarios de la cuenta registrados en Profit con fecha hasta el corte (fin del período). No incluye anulados.
      <Nota>En la moneda de la cuenta; no se convierte a quetzales.</Nota>
    </>,
  },
  conc_saldo_banco: {
    titulo: 'Saldo según banco (estimado)',
    texto: <>
      Saldo en libros menos las partidas pendientes al corte: lo que el banco ya reflejó según la marca de conciliación de Profit.
      <Nota>El ERP no envía el estado de cuenta del banco, así que este saldo no viene del banco: es el saldo en libros de lo ya conciliado.</Nota>
    </>,
  },
  conc_diferencia: {
    titulo: 'Diferencia (partidas en tránsito)',
    texto: <>Saldo en libros − saldo según banco = suma de las partidas pendientes al corte. Positiva: depósitos o créditos que el banco aún no refleja. Negativa: cheques, transferencias o débitos pendientes.</>,
  },
  conc_pendientes: {
    titulo: 'Partidas pendientes al corte',
    texto: <>
      Movimientos no anulados con fecha hasta el corte que no estaban conciliados al corte: sin conciliar en Profit, o conciliados después del corte.
      Estado según Profit: depósito en tránsito, crédito pendiente o débito pendiente.
    </>,
  },
  conc_antiguedad: {
    titulo: 'Antigüedad de las partidas sin conciliar',
    texto: <>Días entre la fecha del movimiento y el corte. Separado por moneda de la cuenta. Las partidas con fecha mal digitada en el ERP (p. ej. 1922) caen en 180+.</>,
  },
  conc_ultima: {
    titulo: 'Última fecha conciliada',
    texto: <>
      Fecha de conciliación más reciente de la cuenta, hasta el corte. En el KPI se muestra la de la cuenta más atrasada.
      <Nota>Profit marca casi todo como conciliado el mismo día en que se registra; por eso suele coincidir con el último movimiento.</Nota>
    </>,
  },
  conc_pct: {
    titulo: 'Conciliado en el período',
    texto: <>Movimientos con fecha en el período (sin anulados) que ya estaban conciliados al corte ÷ total de movimientos del período.</>,
  },
  conc_movimientos: {
    titulo: 'Entradas y salidas del período',
    texto: <>Entradas = depósitos, cobros, transferencias recibidas, intereses y notas de crédito. Salidas = pagos, cheques, transferencias, notas de débito e IDB. Incluyen traslados entre cuentas propias. Sin anulados.</>,
  },
  conc_sospechosas: {
    titulo: 'Fechas por revisar',
    texto: <>Movimientos con fecha anterior a 2010, posterior a hoy o que Profit marca “fuera de rango” (p. ej. 1922 en lugar de 2022). Siempre se muestran todos, sin importar el período: conviene corregirlos en el ERP porque alteran saldos y antigüedad.</>,
  },
  conc_actualizacion: {
    titulo: 'Actualización',
    texto: <>Se trae completa la vista vst_ConciliacionBancaria del ERP todos los días a las 06:00 (hora de Guatemala). Lo conciliado en Profit después de esa hora aparece al día siguiente.</>,
  },
}

// <Leyenda k="margen_bruto" />  ·  claro: true para fondos oscuros
export function Leyenda({ k, className = '', claro = false }) {
  const l = LEYENDAS[k]
  if (!l) {
    if (import.meta.env.DEV) console.warn(`[Leyenda] clave desconocida: ${k}`)
    return null
  }
  return (
    <ComoSeCalcula titulo={l.titulo} className={className} claro={claro}>
      {l.texto}
    </ComoSeCalcula>
  )
}
