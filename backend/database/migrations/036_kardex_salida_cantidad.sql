-- 036: Unidades que salen, junto a los quetzales, en analitica.v_kardex_salida.
--
-- La página Inventario (Detalle) muestra la salida mensual en Q; el usuario pidió también las
-- unidades. Se agrega salida_cantidad con la misma regla que salida (035):
--   * produccion: neto por artículo dentro de cada documento; si el neto en Q es salida, la cantidad
--                 neta que salió; si no (el artículo se produjo ahí), 0. Igual que GREATEST(-valor, 0).
--   * venta / ajuste: -cantidad del renglón (positiva = salió; devolución en negativo).
-- Columna nueva al final; las existentes no cambian de nombre, tipo ni orden. Sin CASCADE.
-- v_salida_articulo y v_inventario_salud no cambian.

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
SELECT codigo_articulo, max(fecha) AS fecha, 'produccion'::text AS grupo,
       GREATEST(-sum(valor), 0) AS salida, sum(valor) < 0 AS es_salida,
       CASE WHEN sum(valor) < 0 THEN -sum(cantidad) ELSE 0 END AS salida_cantidad
  FROM m WHERE grupo = 'produccion'
 GROUP BY codigo_articulo, familia, numero
UNION ALL
SELECT codigo_articulo, fecha, grupo, -valor AS salida, cantidad < 0 AS es_salida,
       -cantidad AS salida_cantidad
  FROM m WHERE grupo IN ('venta', 'ajuste');

COMMENT ON VIEW analitica.v_kardex_salida IS
  'Salidas del kardex por artículo y fecha. grupo produccion = ajustes con salida y entrada en el mismo documento + RGEN/GCOM, neto por artículo dentro del documento (0 si el artículo se produjo ahí); venta = NENT/FACT/DCLI (devolución en negativo); ajuste = ajuste de un solo sentido (conteo/merma, NO es consumo). salida en Q a costo, positiva = salió; salida_cantidad = las mismas salidas en unidades del artículo (036). Traslados y ajustes de costo no se incluyen.';
