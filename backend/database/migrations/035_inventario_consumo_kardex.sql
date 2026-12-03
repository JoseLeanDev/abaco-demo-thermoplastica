-- 035: La materia prima deja de estar "por validar": su consumo se mide con el kardex del ERP (034).
--
-- Antes (024/026) todo lo que no era producto quedaba en estado por_validar (Q21.8M, 620 artículos al
-- 3-dic-2026) porque no había salidas de producción. vw_kardex_movimientos sí las trae:
--   * producción  = renglones AJUS/AJUE de un documento de ajuste que tiene salida Y entrada (orden de
--                   transformación: sale MP, entra PT, regresa sobrante) + RGEN/GCOM (generación de compuesto).
--                   Neto por artículo dentro de cada documento (el sobrante regresa en el mismo documento).
--   * venta       = NENT, FACT y DCLI (nota de entrega, factura, devolución de cliente).
--   * fuera       = ajustes de un solo sentido (conteo, merma), traslados y ajustes de costo:
--                   no son consumo ni salida comercial.
-- Salida 180 d = producción neta + venta neta de los últimos 180 días (cada una, si es positiva).
--
-- Reglas de estado para materia prima y consumo (mismos umbrales que producto):
--   inmovilizado: sin salida por producción ni venta en 180 días;
--   lento: cobertura (valor ÷ salida diaria de 180 d) > 180 días;
--   activo: el resto.
-- Producto conserva su regla (costo de ventas de v_ventas_costeadas). Un artículo no producto sin
-- salidas en el kardex cargado (desde 2023) es inmovilizado: el kardex cuadra con el stock, así que la
-- ausencia de salida es real. El estado por_validar deja de producirse; el front lo sigue aceptando.
-- Columnas nuevas al final; las existentes no cambian de nombre, tipo ni orden. Sin CASCADE.

-- Detalle: una fila por salida (o regreso) de un artículo, con su fecha y su grupo.
CREATE OR REPLACE VIEW analitica.v_kardex_salida AS
WITH doc_prod AS (
  SELECT numero
    FROM thermoplastica.fact_kardex_movimiento
   WHERE tipo IN ('AJUS', 'AJUE')
   GROUP BY numero
  HAVING count(DISTINCT tipo) = 2
), m AS (
  SELECT m.codigo_articulo, m.fecha, m.valor, m.cantidad, m.numero,
         CASE WHEN m.tipo IN ('RGEN', 'GCOM') THEN 'GEN' ELSE 'AJU' END AS familia,
         CASE
           WHEN m.tipo IN ('AJUS', 'AJUE') AND d.numero IS NOT NULL THEN 'produccion'
           WHEN m.tipo IN ('RGEN', 'GCOM') THEN 'produccion'
           WHEN m.tipo IN ('NENT', 'FACT', 'DCLI') THEN 'venta'
           WHEN m.tipo IN ('AJUS', 'AJUE') THEN 'ajuste'
           ELSE 'otro'
         END AS grupo
    FROM thermoplastica.fact_kardex_movimiento m
    LEFT JOIN doc_prod d ON d.numero = m.numero AND m.tipo IN ('AJUS', 'AJUE')
   WHERE m.fecha <= CURRENT_DATE
)
-- Producción: neto por artículo DENTRO de cada documento (el sobrante regresa en el mismo
-- documento). Un intermedio que se produce en un documento y se consume en otro cuenta su
-- consumo; lo producido (neto positivo) no resta.
SELECT codigo_articulo, max(fecha) AS fecha, 'produccion'::text AS grupo,
       GREATEST(-sum(valor), 0) AS salida, sum(valor) < 0 AS es_salida
  FROM m WHERE grupo = 'produccion'
 GROUP BY codigo_articulo, familia, numero
UNION ALL
SELECT codigo_articulo, fecha, grupo, -valor AS salida, cantidad < 0 AS es_salida
  FROM m WHERE grupo IN ('venta', 'ajuste');

COMMENT ON VIEW analitica.v_kardex_salida IS
  'Salidas del kardex por artículo y fecha. grupo produccion = ajustes con salida y entrada en el mismo documento + RGEN/GCOM, neto por artículo dentro del documento (0 si el artículo se produjo ahí); venta = NENT/FACT/DCLI (devolución en negativo); ajuste = ajuste de un solo sentido (conteo/merma, NO es consumo). salida en Q a costo, positiva = salió. Traslados y ajustes de costo no se incluyen.';

-- Resumen por artículo para la vista de salud (ventanas contadas desde hoy).
CREATE OR REPLACE VIEW analitica.v_salida_articulo AS
SELECT codigo_articulo,
       round(COALESCE(sum(salida) FILTER (WHERE grupo = 'produccion' AND fecha > CURRENT_DATE - 180), 0), 2) AS consumo_produccion_180d,
       round(COALESCE(sum(salida) FILTER (WHERE grupo = 'venta'      AND fecha > CURRENT_DATE - 180), 0), 2) AS salida_venta_180d,
       round(COALESCE(sum(salida) FILTER (WHERE grupo = 'ajuste'     AND fecha > CURRENT_DATE - 180), 0), 2) AS ajuste_existencia_180d,
       round(COALESCE(sum(salida) FILTER (WHERE grupo = 'produccion' AND fecha > CURRENT_DATE - 365), 0), 2) AS consumo_produccion_365d,
       max(fecha) FILTER (WHERE grupo = 'produccion' AND es_salida) AS ultimo_consumo_produccion,
       max(fecha) FILTER (WHERE grupo IN ('produccion', 'venta') AND es_salida) AS ultima_salida
  FROM analitica.v_kardex_salida
 GROUP BY codigo_articulo;

COMMENT ON VIEW analitica.v_salida_articulo IS
  'Salida por artículo de los últimos 180/365 días desde analitica.v_kardex_salida. Montos en Q a costo, positivos = salió. ajuste_existencia_180d es informativo: no cuenta como consumo.';

CREATE OR REPLACE VIEW analitica.v_inventario_salud AS
WITH snap AS (
         SELECT s.inv_id,
            s.articulo_id,
            s.proveedor_id,
            s.stock_actual,
            s.stock_en_transito,
            s.costo_promedio,
            s.costo_proveedor,
            s.costo_ultimo,
            s.precio_venta_1,
            s.precio_venta_2,
            s.precio_venta_3,
            s.precio_venta_4,
            s.precio_venta_5,
            s.valor_inventario,
            s.fecha_snapshot,
            s.batch_id,
            s.created_at,
            s.updated_at,
            s.margen_bruto_pct
           FROM thermoplastica.fact_inventario_snapshot s
          WHERE s.stock_actual > 0::numeric AND s.fecha_snapshot = (( SELECT max(fact_inventario_snapshot.fecha_snapshot) AS max
                   FROM thermoplastica.fact_inventario_snapshot))
        ), ventas AS (
         SELECT v_ventas_costeadas.articulo_id,
            max(v_ventas_costeadas.fecha_emision) AS ultima_venta,
            sum(v_ventas_costeadas.costo_total_facturado) FILTER (WHERE v_ventas_costeadas.fecha_emision > (CURRENT_DATE - 180)) AS costo_vendido_180d
           FROM thermoplastica.v_ventas_costeadas
          WHERE v_ventas_costeadas.tipo_doc = 'FACT'::text
          GROUP BY v_ventas_costeadas.articulo_id
        ), ventas_mes AS (
         SELECT fact_ventas_mensuales.articulo_id,
            max((make_date(fact_ventas_mensuales.anio::integer, fact_ventas_mensuales.mes::integer, 1) + '1 mon -1 days'::interval)::date) AS ultima_venta
           FROM thermoplastica.fact_ventas_mensuales
          WHERE fact_ventas_mensuales.monto > 0::numeric
          GROUP BY fact_ventas_mensuales.articulo_id
        ), compras AS (
         SELECT fact_compras_linea.articulo_id,
            max(fact_compras_linea.fecha_emision) AS ultima_compra,
            sum(fact_compras_linea.total_sin_iva) FILTER (WHERE fact_compras_linea.fecha_emision > (CURRENT_DATE - 365)) AS compras_365d
           FROM thermoplastica.fact_compras_linea
          WHERE fact_compras_linea.tipo_doc = 'FACT'::text AND NOT COALESCE(fact_compras_linea.es_outlier_fecha, false) AND fact_compras_linea.fecha_emision <= CURRENT_DATE
          GROUP BY fact_compras_linea.articulo_id
        ), x AS (
         SELECT s.articulo_id,
            a.codigo_articulo,
            a.descripcion AS articulo,
            a.linea,
            a.categoria,
            s.stock_actual,
            s.valor_inventario,
                CASE
                    WHEN vm.ultima_venta IS NULL OR v.ultima_venta IS NOT NULL AND v.ultima_venta >= date_trunc('month'::text, vm.ultima_venta::timestamp with time zone)::date THEN v.ultima_venta
                    ELSE LEAST(vm.ultima_venta, CURRENT_DATE)
                END AS ultima_venta,
            c.ultima_compra,
                COALESCE(thermoplastica.clase_tipo_uso(a.tipo_uso),
                CASE
                    WHEN v.ultima_venta IS NOT NULL OR vm.ultima_venta IS NOT NULL THEN 'producto'::text
                    WHEN c.ultima_compra IS NOT NULL THEN 'materia_prima'::text
                    ELSE 'sin_movimiento'::text
                END) AS clase,
                CASE
                    WHEN v.ultima_venta IS NOT NULL OR vm.ultima_venta IS NOT NULL THEN COALESCE(v.costo_vendido_180d, 0::numeric) / 180.0
                    ELSE NULL::numeric
                END AS consumo_diario,
            sa.consumo_produccion_180d,
            sa.salida_venta_180d,
            sa.ultimo_consumo_produccion,
            sa.ultima_salida,
            (GREATEST(COALESCE(sa.consumo_produccion_180d, 0), 0) + GREATEST(COALESCE(sa.salida_venta_180d, 0), 0)) / 180.0 AS salida_diaria_kardex
           FROM snap s
             JOIN thermoplastica.dim_articulo a ON a.articulo_id = s.articulo_id
             LEFT JOIN ventas v ON v.articulo_id = s.articulo_id
             LEFT JOIN ventas_mes vm ON vm.articulo_id = s.articulo_id
             LEFT JOIN compras c ON c.articulo_id = s.articulo_id
             LEFT JOIN analitica.v_salida_articulo sa ON sa.codigo_articulo = a.codigo_articulo
        )
 SELECT articulo_id,
    codigo_articulo,
    articulo,
    linea,
    categoria,
    clase,
    stock_actual,
    round(valor_inventario, 2) AS valor_inventario,
    ultima_venta,
    ultima_compra,
    CURRENT_DATE - ultima_venta AS dias_sin_venta,
    CURRENT_DATE - ultima_compra AS dias_sin_compra,
        CASE
            WHEN clase = 'producto'::text THEN round(valor_inventario / NULLIF(consumo_diario, 0::numeric))
            ELSE round(valor_inventario / NULLIF(salida_diaria_kardex, 0::numeric))
        END AS dias_cobertura,
        CASE
            WHEN clase = 'producto'::text THEN
                CASE
                    WHEN ultima_venta IS NULL OR ultima_venta < (CURRENT_DATE - 180) THEN 'inmovilizado'::text
                    WHEN consumo_diario <= 0::numeric OR (valor_inventario / consumo_diario) > 180::numeric THEN 'lento'::text
                    ELSE 'activo'::text
                END
            WHEN ultima_salida IS NULL OR ultima_salida < (CURRENT_DATE - 180) OR salida_diaria_kardex <= 0::numeric THEN 'inmovilizado'::text
            WHEN (valor_inventario / salida_diaria_kardex) > 180::numeric THEN 'lento'::text
            ELSE 'activo'::text
        END AS estado,
    round(consumo_produccion_180d, 2) AS consumo_produccion_180d,
    round(salida_venta_180d, 2) AS salida_venta_180d,
    ultimo_consumo_produccion,
    ultima_salida,
        CASE
            WHEN clase = 'producto'::text THEN 'costo_ventas'::text
            ELSE 'kardex'::text
        END AS fuente_salida
   FROM x;

COMMENT ON VIEW analitica.v_inventario_salud IS 'Stock positivo al último corte. clase = Tipo Uso del ERP (materia_prima, producto, consumo = servicio o consumo/gasto); sin Tipo Uso se deduce por movimiento. Producto: salida = costo de ventas (v_ventas_costeadas); inmovilizado sin venta >180d, lento cobertura >180d, activo el resto. Materia prima y consumo (desde 035): salida = consumo de producción + venta del kardex (analitica.v_salida_articulo); inmovilizado sin salida >180d, lento cobertura >180d, activo el resto. por_validar ya no se produce. fuente_salida dice de dónde sale la cobertura. Compra no equivale a consumo. El valor total del inventario se conserva.';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agente_ia') THEN
    GRANT SELECT ON analitica.v_kardex_salida, analitica.v_salida_articulo TO agente_ia;
  END IF;
END $$;

-- Prompt del analista de salud: la materia prima ya tiene consumo medido (kardex).
UPDATE analisis_playbooks
SET prompt = replace(replace(prompt,
  '- Capital inmovilizado en v_inventario_salud: sumar solo estado ''inmovilizado'' o ''lento'' segun corresponda; son señales de venta comercial, no prueba de ausencia de consumo. Estado ''por_validar'' conserva inventario sin salidas de produccion disponibles: mostrarlo aparte, nunca llamarlo activo, lento, inmovilizado, exceso o capital a liberar. No usar compras como consumo ni inferir vinculos insumo-producto por el nombre. Nombra lineas y articulos con evidencia y explicita la cobertura pendiente.',
  '- Capital inmovilizado en v_inventario_salud: sumar estado ''inmovilizado'' y ''lento'' separando clase producto (medido con costo de ventas) y materia_prima (medido con su consumo en produccion del kardex del ERP: columnas consumo_produccion_180d, salida_venta_180d, ultima_salida, fuente_salida). dias_cobertura ya viene calculado para ambas. Si apareciera estado ''por_validar'' (sin datos de salida), mostrarlo aparte sin clasificarlo. No usar compras como consumo ni inferir vinculos insumo-producto por el nombre. Nombra lineas y articulos con evidencia.'),
  'Usar "sin trazabilidad" en vez de afirmar "sin movimiento" cuando solo faltan registros de compra/venta.',
  'Materia prima inmovilizada = sin consumo en produccion ni venta en 180 dias segun el kardex; aun asi verificar existencia fisica antes de recomendar bajas.')
WHERE slug = 'salud' AND prompt LIKE '%sin salidas de produccion disponibles%';
