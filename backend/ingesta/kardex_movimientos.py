"""dbo.vw_kardex_movimientos -> thermoplastica.fact_kardex_movimiento.

Reemplazo completo en UNA transacción: DELETE + COPY de los movimientos con fecha o captura desde
2023-01-01 (~190k filas). Quien lee la tabla ve la foto anterior hasta el COMMIT. Si la extracción
viene vacía o falla, se conserva la foto previa.
La llama POST /kardex del worker (flujo n8n diario, después de la ingesta de la mañana).
"""
from __future__ import annotations
import uuid
from datetime import datetime

DESDE = "20230101"

ORIGEN = ["tipo", "numero", "reng_num", "co_art", "co_alma", "tipo_tra", "fecha", "fe_us_in",
          "cli_prov", "co_sucu", "cantidad", "cant_doc", "uni_venta", "total_uni", "costo_unit",
          "costo_prom", "valor", "tasa", "moneda", "nro_lote"]
DESTINO = ["tipo", "numero", "reng_num", "codigo_articulo", "almacen", "tipo_tra", "fecha",
           "fecha_captura", "cli_prov", "co_sucu", "cantidad", "cant_doc", "unidad", "total_uni",
           "costo_unit", "costo_prom", "valor", "tasa", "moneda", "nro_lote"]
TEXTO = {"tipo", "co_art", "co_alma", "tipo_tra", "cli_prov", "co_sucu", "uni_venta", "moneda", "nro_lote"}
OBLIGATORIO = {"tipo", "co_art", "co_alma"}


def _txt(v):
    if v is None: return None
    s = str(v).strip()
    return s or None


def cargar(pg, mssql, log_batch, finish_batch) -> dict:
    batch_id = uuid.uuid4()
    log_batch(pg, batch_id, "vw_kardex_movimientos", "fact_kardex_movimiento", None, None,
              f"foto completa desde {DESDE}: DELETE + COPY en una transacción")
    pg.commit()
    try:
        cur = mssql.cursor()
        cur.execute("SELECT " + ", ".join(ORIGEN) + " FROM dbo.vw_kardex_movimientos"
                    " WHERE fecha >= %s OR fe_us_in >= %s", (DESDE, DESDE))
        filas = []
        for r in cur:
            fila = []
            for c, v in zip(ORIGEN, r):
                if c in TEXTO:
                    v = _txt(v)
                    if v is None and c in OBLIGATORIO: v = ""
                elif c == "fecha":
                    v = v.date() if isinstance(v, datetime) else v
                fila.append(v)
            filas.append(tuple(fila) + (str(batch_id),))
        if not filas:
            raise RuntimeError("vw_kardex_movimientos vino vacía: se conserva la foto previa.")
        with pg.cursor() as p:
            p.execute("DELETE FROM thermoplastica.fact_kardex_movimiento")
            with p.copy("COPY thermoplastica.fact_kardex_movimiento (" + ", ".join(DESTINO) +
                        ", batch_id) FROM STDIN") as cp:
                for f in filas: cp.write_row(f)
        finish_batch(pg, batch_id, len(filas))
        pg.commit()
    except Exception as e:
        pg.rollback()
        finish_batch(pg, batch_id, 0, status="failed", error=str(e)[:2000])
        pg.commit()
        raise
    i_fecha = ORIGEN.index("fecha")
    return {"batch_id": str(batch_id), "filas": len(filas),
            "fecha_min": str(min(f[i_fecha] for f in filas)),
            "fecha_max": str(max(f[i_fecha] for f in filas))}
