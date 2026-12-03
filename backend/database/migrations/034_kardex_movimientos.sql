-- 034: Kardex de inventario (vista del ERP dbo.vw_kardex_movimientos, creada por el cliente el 29-nov-2026).
--
-- Una fila por renglón de movimiento de inventario por almacén. Comprobado el 3-dic-2026: la suma de
-- cantidad por artículo cuadra exacto con stock_act de vst_Articulos en los 1,163 artículos con existencia.
--
-- Tipos (tipo_tra E = entrada, S = salida; cantidad y valor ya vienen con signo):
--   COMP compra · FACT factura · NENT nota de entrega · DCLI/DPRO devoluciones · NREC recepción (hasta 2019)
--   AJUE / AJUS ajuste de entrada / salida. Un mismo documento (numero) con AJUS y AJUE es una orden de
--        transformación: sale la materia prima de MPxxx y entra el producto a PT (y el sobrante regresa).
--        Un ajuste con un solo sentido es ajuste de existencia (conteo, merma), no producción.
--   RGEN / GCOM generación de compuesto: RGEN consume los componentes, GCOM da de alta el compuesto.
--   TRAS / TRAE traslado entre almacenes (neutro para el total).
--   AJUC ajuste de costo (cantidad 0, valor 0).
-- valor = costo del movimiento en quetzales (costo del ERP), con signo.
--
-- Carga: worker de ingesta (VPS abaco-ingesta-01, kardex_movimientos.py, POST /kardex): reemplazo
-- completo en una transacción (DELETE + COPY) de los movimientos con fecha o captura desde 2023-01-01.
-- Para reconstruir el stock a una fecha D basta: stock de hoy - movimientos con fecha > D.
-- Idempotente.

CREATE TABLE IF NOT EXISTS thermoplastica.fact_kardex_movimiento (
  tipo             TEXT          NOT NULL,
  numero           INTEGER       NOT NULL,
  reng_num         INTEGER       NOT NULL,
  codigo_articulo  TEXT          NOT NULL,
  almacen          TEXT          NOT NULL,
  tipo_tra         TEXT,
  fecha            DATE          NOT NULL,
  fecha_captura    TIMESTAMP,
  cli_prov         TEXT,
  co_sucu          TEXT,
  cantidad         NUMERIC(24,8),
  cant_doc         NUMERIC(20,5),
  unidad           TEXT,
  total_uni        NUMERIC(20,5),
  costo_unit       NUMERIC(24,6),
  costo_prom       NUMERIC(24,6),
  valor            NUMERIC(24,6),
  tasa             NUMERIC(18,5),
  moneda           TEXT,
  nro_lote         TEXT,
  batch_id         UUID          NOT NULL,
  cargado_en       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tipo, numero, reng_num, codigo_articulo, almacen)
);

COMMENT ON TABLE thermoplastica.fact_kardex_movimiento IS
  'Kardex de Profit (dbo.vw_kardex_movimientos) desde 2023. AJUS+AJUE en el mismo numero = transformación; RGEN/GCOM = generación de compuesto; TRAS/TRAE traslados. Reemplazo completo diario.';
COMMENT ON COLUMN thermoplastica.fact_kardex_movimiento.valor IS
  'Costo del movimiento en quetzales, con signo (negativo = salida).';

CREATE INDEX IF NOT EXISTS ix_kardex_articulo_fecha ON thermoplastica.fact_kardex_movimiento (codigo_articulo, fecha);
CREATE INDEX IF NOT EXISTS ix_kardex_tipo_numero    ON thermoplastica.fact_kardex_movimiento (tipo, numero);
CREATE INDEX IF NOT EXISTS ix_kardex_fecha          ON thermoplastica.fact_kardex_movimiento (fecha);

-- Lectura para el agente SQL y el analista (mismo patrón que las demás tablas de hechos)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agente_ia') THEN
    GRANT SELECT ON thermoplastica.fact_kardex_movimiento TO agente_ia;
  END IF;
END $$;
