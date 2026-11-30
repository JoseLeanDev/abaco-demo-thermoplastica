// Ficha de visita de un cliente (one-pager en PDF para reuniones de ventas).
//
// Compara el año en curso hasta hoy contra el mismo rango del año anterior
// (ene–hoy vs ene–mismo día), y muestra los dos años completos anteriores.
// Todo sale de fact_ventas_linea (facturas, sin IVA) y de CxC; las consultas pasan
// por la reescritura de alcance de connection.js, así que cada usuario ve solo
// lo que su rol permite. No lleva costos ni márgenes: la ven los vendedores.
//
// El ERP no guarda kilos: cada código se vende en su propia unidad (kg en
// laminados, otra unidad en envases, tapas, etc.). Por eso el volumen se muestra
// por código y nunca se suma entre códigos.

const db = require('../../database/connection');

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const n = (x) => parseFloat(x) || 0;
const pct = (a, b) => (b > 0 ? Math.round((a - b) / b * 1000) / 10 : null);
const mesAnio = (f) => (f ? `${MESES[+f.slice(5, 7) - 1]}-${f.slice(2, 4)}` : '');
const mesLargo = (f) => (f ? MESES[+f.slice(5, 7) - 1] : '');
const fmtQK = (v) => (Math.abs(v) >= 1e6 ? `Q${(v / 1e6).toFixed(2)}M` : `Q${Math.round(v / 1000)}K`);
const signo = (v) => (v > 0 ? `+${v}` : `${v}`);

// Hoy en Guatemala, como 'YYYY-MM-DD'
function hoyGT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala' }).format(new Date());
}

// Estado de un código comparando ene–hoy contra el mismo rango del año anterior
function estadoCodigo(r) {
  if (r.v0 > 0 && r.vp === 0) return r.v1 + r.v2 > 0 ? 'Regresa' : 'Nuevo';
  if (r.v0 === 0 && r.vp > 0) return 'Perdido';
  if (r.v0 === 0) return 'Sin compra';
  const v = pct(r.v0, r.vp);
  return v >= 5 ? 'Crece' : v <= -5 ? 'Cae' : 'Estable';
}

function senalCodigo(r, Y) {
  switch (r.estado) {
    case 'Perdido': return `Últ. compra ${mesAnio(r.ultima)}. ¿Competencia o fin de proyecto?`;
    case 'Nuevo': return `Entró en ${mesLargo(r.primera0)} ${Y}.`;
    case 'Regresa': return `Volvió en ${mesLargo(r.primera0)}; no compró ene–${mesLargo(r.hastaPrev)} ${Y - 1}.`;
    case 'Sin compra': return `Últ. compra ${mesAnio(r.ultima)}.`;
    default: {
      const dv = pct(r.u0, r.up);
      const dp = r.up > 0 && r.u0 > 0 ? pct(r.v0 / r.u0, r.vp / r.up) : null;
      if (dv === null || dp === null) return '';
      return `Volumen ${signo(dv)}%, precio ${signo(dp)}%.`;
    }
  }
}

async function fichaVisita(codigo) {
  const info = await db.getAsync(`
    SELECT cliente_id, codigo_cliente,
           REGEXP_REPLACE(nombre, '^[A-Za-z]*[0-9][0-9A-Za-z]*-', '') AS nombre
    FROM thermoplastica.dim_cliente WHERE codigo_cliente = $1
    ORDER BY cliente_id LIMIT 1`, [String(codigo)]);
  if (!info) return null;
  const id = parseInt(info.cliente_id);

  const hoy = hoyGT();
  const Y = +hoy.slice(0, 4);
  const md = hoy.slice(5) === '02-29' ? '02-28' : hoy.slice(5);
  const F = {
    d0: `${Y}-01-01`, h0: hoy,
    dp: `${Y - 1}-01-01`, hp: `${Y - 1}-${md}`,
    d1: `${Y - 1}-01-01`, h1: `${Y - 1}-12-31`,
    d2: `${Y - 2}-01-01`, h2: `${Y - 2}-12-31`,
  };
  // $1 cliente · $2 inicio Y-2 · $3 hoy · $4 inicio Y · $5 fin del rango comparable Y-1
  const p = [id, F.d2, F.h0, F.d0, F.hp];
  const L = `
    WITH l AS (
      SELECT f.articulo_id, f.fecha_emision AS fecha, f.fact_num,
             COALESCE(f.unidades, 0) AS u, COALESCE(f.total_sin_iva, 0) AS v
      FROM thermoplastica.fact_ventas_linea f
      WHERE f.tipo_doc = 'FACT' AND f.cliente_id = $1 AND f.fecha_emision BETWEEN $2::date AND $3::date
    )`;
  const per = {
    y2: `fecha < make_date(EXTRACT(YEAR FROM $4::date)::int - 1, 1, 1)`,
    y1: `fecha >= make_date(EXTRACT(YEAR FROM $4::date)::int - 1, 1, 1) AND fecha < $4::date`,
    yp: `fecha >= make_date(EXTRACT(YEAR FROM $4::date)::int - 1, 1, 1) AND fecha <= $5::date`,
    y0: `fecha >= $4::date`,
  };

  const [arts, meses, totales, vida, vendedor, cxc, credito, pago, historia] = await Promise.all([
    db.allAsync(`${L},
      ult AS (
        SELECT l.articulo_id, l.fecha AS fecha_u, SUM(l.v) / NULLIF(SUM(l.u), 0) AS precio
        FROM l JOIN (SELECT articulo_id, MAX(fecha) AS fecha FROM l WHERE ${per.y0} AND u > 0 GROUP BY 1) m
          ON m.articulo_id = l.articulo_id AND m.fecha = l.fecha
        GROUP BY 1, 2
      )
      SELECT a.codigo_articulo AS codigo, a.descripcion, a.marca,
             SUM(l.v) FILTER (WHERE ${per.y2}) AS v2, SUM(u) FILTER (WHERE ${per.y2}) AS u2,
             SUM(v) FILTER (WHERE ${per.y1}) AS v1, SUM(u) FILTER (WHERE ${per.y1}) AS u1,
             SUM(v) FILTER (WHERE ${per.yp}) AS vp, SUM(u) FILTER (WHERE ${per.yp}) AS up,
             SUM(v) FILTER (WHERE ${per.y0}) AS v0, SUM(u) FILTER (WHERE ${per.y0}) AS u0,
             to_char(MIN(l.fecha) FILTER (WHERE ${per.y0}), 'YYYY-MM-DD') AS primera0,
             to_char(MAX(l.fecha), 'YYYY-MM-DD') AS ultima,
             MAX(ult.precio) AS precio_ult, to_char(MAX(ult.fecha_u), 'YYYY-MM-DD') AS fecha_ult
      FROM l JOIN thermoplastica.dim_articulo a ON a.articulo_id = l.articulo_id
      LEFT JOIN ult ON ult.articulo_id = l.articulo_id
      GROUP BY 1, 2, 3`, p),
    db.allAsync(`${L}
      SELECT EXTRACT(YEAR FROM fecha)::int AS anio, EXTRACT(MONTH FROM fecha)::int AS mes, SUM(v) AS v
      FROM l WHERE fecha >= make_date(EXTRACT(YEAR FROM $4::date)::int - 1, 1, 1) GROUP BY 1, 2`, p.slice(0, 4)),
    // Pedidos (facturas), días con compra y códigos por período
    db.allAsync(`${L}
      SELECT k AS periodo, COUNT(DISTINCT fact_num) AS pedidos, COUNT(DISTINCT fecha) AS dias,
             to_char(MIN(fecha), 'YYYY-MM-DD') AS primera, to_char(MAX(fecha), 'YYYY-MM-DD') AS ultima,
             COUNT(DISTINCT articulo_id) FILTER (WHERE v > 0) AS codigos, SUM(v) AS v
      FROM (
        SELECT 'y0' AS k, * FROM l WHERE ${per.y0}
        UNION ALL SELECT 'yp', * FROM l WHERE ${per.yp}
        UNION ALL SELECT 'y1', * FROM l WHERE ${per.y1}
        UNION ALL SELECT 'y2', * FROM l WHERE ${per.y2}
      ) t GROUP BY 1`, p),
    db.getAsync(`
      SELECT to_char(MAX(fecha_emision), 'YYYY-MM-DD') AS ultima_compra
      FROM thermoplastica.fact_ventas_linea WHERE tipo_doc = 'FACT' AND cliente_id = $1`, [id]),
    db.getAsync(`
      SELECT v.nombre FROM thermoplastica.fact_ventas_linea f
      JOIN thermoplastica.dim_vendedor v ON v.vendedor_id = f.vendedor_id
      WHERE f.tipo_doc = 'FACT' AND f.cliente_id = $1 AND f.fecha_emision > $2::date - 365
      GROUP BY v.nombre ORDER BY SUM(f.total_sin_iva) DESC NULLS LAST LIMIT 1`, [id, hoy]),
    // Saldo al último corte de cartera
    db.getAsync(`
      SELECT COALESCE(SUM(saldo_total), 0) AS saldo, COUNT(*) FILTER (WHERE saldo_total > 0) AS docs,
             COALESCE(SUM(vencido), 0) AS vencido, COUNT(*) FILTER (WHERE vencido > 0) AS docs_vencidos,
             MAX(CURRENT_DATE - fecha_vencimiento) FILTER (WHERE vencido > 0) AS max_atraso,
             to_char(MAX(fecha_snapshot), 'YYYY-MM-DD') AS corte
      FROM thermoplastica.fact_cxc_snapshot_diario
      WHERE cliente_id = $1
        AND fecha_snapshot = (SELECT MAX(fecha_snapshot) FROM thermoplastica.fact_cxc_snapshot_diario)`, [id]),
    db.getAsync(`
      SELECT dias_credito_ficha FROM thermoplastica.fact_cxc_factura
      WHERE cliente_id = $1 AND dias_credito_ficha IS NOT NULL ORDER BY fecha_emision DESC LIMIT 1`, [id]),
    // Cómo paga: facturas que terminaron de pagarse en el año y en el año anterior completo
    db.allAsync(`
      SELECT CASE WHEN fecha_ultimo_cobro >= $2::date THEN 'y0' ELSE 'y1' END AS periodo,
             COUNT(*) AS facturas,
             SUM(valor * GREATEST(fecha_ultimo_cobro - fecha_emision, 0)) / NULLIF(SUM(valor), 0) AS dias_pago,
             SUM(valor * (fecha_ultimo_cobro - fecha_vencimiento)) / NULLIF(SUM(valor), 0) AS atraso,
             COALESCE(SUM(valor) FILTER (WHERE fecha_ultimo_cobro <= fecha_vencimiento), 0) / NULLIF(SUM(valor), 0) * 100 AS a_tiempo,
             SUM(valor * (fecha_vencimiento - fecha_emision)) / NULLIF(SUM(valor), 0) AS plazo
      FROM thermoplastica.fact_cxc_factura
      WHERE cliente_id = $1 AND saldo = 0 AND fecha_ultimo_cobro IS NOT NULL
        AND fecha_ultimo_cobro >= make_date(EXTRACT(YEAR FROM $2::date)::int - 1, 1, 1)
        AND fecha_ultimo_cobro <= $3::date
      GROUP BY 1`, [id, F.d0, hoy]),
    // La historia de ventas empieza en sep-2024: el año Y-2 solo se muestra si está completo
    db.getAsync(`SELECT to_char(MIN(fecha_emision), 'YYYY-MM-DD') AS desde FROM thermoplastica.fact_ventas_linea`),
  ]);

  // Sin ventas visibles para este usuario en los tres años: no hay ficha
  if (!arts.length) return { vacio: true, cliente: { codigo: info.codigo_cliente, nombre: info.nombre } };

  const T = Object.fromEntries(totales.map(t => [t.periodo, t]));
  const tot = (k, campo) => n(T[k]?.[campo]);
  // Días promedio entre una compra y la siguiente
  const intervalo = (k) => {
    const t = T[k]; const d = parseInt(t?.dias) || 0;
    // Con menos de 3 días de compra no hay ritmo que medir
    return d >= 3 ? Math.round((new Date(t.ultima) - new Date(t.primera)) / 864e5 / (d - 1)) : null;
  };

  const codigos = arts.map(a => {
    const r = {
      codigo: a.codigo, descripcion: a.descripcion, marca: a.marca,
      v2: n(a.v2), u2: n(a.u2), v1: n(a.v1), u1: n(a.u1), vp: n(a.vp), up: n(a.up), v0: n(a.v0), u0: n(a.u0),
      primera0: a.primera0, ultima: a.ultima, hastaPrev: F.hp,
      precio_ult: a.precio_ult === null ? null : n(a.precio_ult), fecha_ult: a.fecha_ult,
    };
    r.estado = estadoCodigo(r);
    r.senal = senalCodigo(r, Y);
    r.var_pct = pct(r.v0, r.vp);
    r.precio2 = r.u2 > 0 ? r.v2 / r.u2 : null;
    r.precio1 = r.u1 > 0 ? r.v1 / r.u1 : null;
    delete r.hastaPrev;
    return r;
  }).filter(r => r.v0 || r.v1 || r.v2 || r.u0 || r.u1 || r.u2)
    .sort((a, b) => Math.max(b.v0, b.vp, b.v1) - Math.max(a.v0, a.vp, a.v1));

  const resumen = {
    ventas: tot('y0', 'v'), ventas_prev: tot('yp', 'v'), ventas_y1: tot('y1', 'v'), ventas_y2: tot('y2', 'v'),
    pedidos: tot('y0', 'pedidos'), pedidos_prev: tot('yp', 'pedidos'), pedidos_y1: tot('y1', 'pedidos'),
    codigos: tot('y0', 'codigos'), codigos_prev: tot('yp', 'codigos'), codigos_y1: tot('y1', 'codigos'),
    intervalo: intervalo('y0'), intervalo_y1: intervalo('y1'),
    ultima_compra: vida?.ultima_compra || null,
  };
  resumen.var_pct = pct(resumen.ventas, resumen.ventas_prev);
  // Cierre proyectado: lo que va del año × (año anterior completo / mismo rango del año anterior)
  resumen.proyeccion = resumen.ventas_prev > 0 && resumen.ventas_y1 > 0
    ? resumen.ventas * resumen.ventas_y1 / resumen.ventas_prev : null;

  const serie = Array.from({ length: 12 }, (_, i) => ({
    mes: MESES[i],
    anterior: n(meses.find(m => m.anio === Y - 1 && m.mes === i + 1)?.v),
    actual: +hoy.slice(5, 7) >= i + 1 ? n(meses.find(m => m.anio === Y && m.mes === i + 1)?.v) : null,
  }));

  const P = Object.fromEntries(pago.map(r => [r.periodo, r]));
  const r1 = (x) => (x === null || x === undefined ? null : Math.round(parseFloat(x) * 10) / 10);
  const cartera = {
    corte: cxc?.corte || null,
    saldo: n(cxc?.saldo), docs: parseInt(cxc?.docs) || 0,
    vencido: n(cxc?.vencido), docs_vencidos: parseInt(cxc?.docs_vencidos) || 0,
    max_atraso: cxc?.max_atraso === null || cxc?.max_atraso === undefined ? null : parseInt(cxc.max_atraso),
    // Crédito de la ficha del cliente y el plazo real con que se emiten sus facturas
    credito: credito?.dias_credito_ficha ?? null,
    plazo: P.y0?.plazo == null ? (P.y1?.plazo == null ? null : Math.round(P.y1.plazo)) : Math.round(P.y0.plazo),
    dias_pago: r1(P.y0?.dias_pago), dias_pago_y1: r1(P.y1?.dias_pago),
    atraso: r1(P.y0?.atraso), a_tiempo: r1(P.y0?.a_tiempo), facturas_pagadas: parseInt(P.y0?.facturas) || 0,
  };

  return {
    fecha: hoy, anio: Y, hasta_mes: mesLargo(hoy),
    con_y2: !!historia?.desde && historia.desde <= F.d2,
    cliente: { codigo: info.codigo_cliente, nombre: info.nombre, vendedor: vendedor?.nombre || null },
    resumen, serie, codigos, cartera,
    lectura: lecturaRapida(resumen, codigos, Y),
    preguntas: preguntasClave(resumen, codigos, cartera, Y),
  };
}

// Tres frases cortas que resumen al cliente (tono: bien / mal / aviso)
function lecturaRapida(r, cods, Y) {
  const out = [];
  const perdidos = cods.filter(c => c.estado === 'Perdido');
  const nuevos = cods.filter(c => c.estado === 'Nuevo' || c.estado === 'Regresa');
  const vPerd = perdidos.reduce((s, c) => s + c.vp, 0);
  const vNuev = nuevos.reduce((s, c) => s + c.v0, 0);

  if (r.var_pct !== null) {
    const partes = [`vs mismo período ${Y - 1}.`];
    if (perdidos.length && vPerd > 0) {
      partes.push(perdidos.length === 1
        ? `El código que dejó de comprar sumaba ${fmtQK(vPerd)}.`
        : `Los ${perdidos.length} códigos que dejó de comprar sumaban ${fmtQK(vPerd)}.`);
    }
    if (nuevos.length && vNuev > 0) {
      partes.push(nuevos.length === 1 ? `Un código nuevo aporta ${fmtQK(vNuev)}.` : `${nuevos.length} códigos nuevos aportan ${fmtQK(vNuev)}.`);
    }
    out.push({ tono: r.var_pct >= 0 ? 'bien' : 'mal', titulo: `Facturación ${signo(r.var_pct)}%`, texto: partes.join(' ') });
  } else if (r.ventas > 0) {
    out.push({ tono: 'bien', titulo: 'Cliente nuevo este año:', texto: `no compró en el mismo período de ${Y - 1}. Lleva ${fmtQK(r.ventas)}.` });
  } else {
    out.push({ tono: 'mal', titulo: `Sin compras en ${Y}:`, texto: `facturó ${fmtQK(r.ventas_y1 || r.ventas_y2)} en ${r.ventas_y1 ? Y - 1 : Y - 2}.` });
  }

  const crecen = cods.filter(c => c.estado === 'Crece').sort((a, b) => (b.v0 - b.vp) - (a.v0 - a.vp)).slice(0, 2);
  const caen = cods.filter(c => c.estado === 'Cae').sort((a, b) => (a.v0 - a.vp) - (b.v0 - b.vp)).slice(0, 2);
  if (crecen.length) {
    out.push({ tono: 'bien', titulo: 'Lo que crece:', texto: crecen.map(c => `${nombreCod(c)} ${signo(c.var_pct)}%`).join('; ') + '.' });
  }
  if (caen.length && out.length < 3) {
    out.push({ tono: 'aviso', titulo: 'Lo que cae:', texto: caen.map(c => `${nombreCod(c)} ${c.var_pct}%`).join('; ') + '.' });
  }

  if (out.length < 3) {
    const partes = [];
    if (r.intervalo !== null) {
      partes.push(`Pide cada ${r.intervalo} días${r.intervalo_y1 !== null ? ` (en ${Y - 1}, cada ${r.intervalo_y1})` : ''}.`);
    }
    if (r.proyeccion !== null) {
      partes.push(`Cierre ${Y} proyectado: ${fmtQK(r.proyeccion)} (${signo(pct(r.proyeccion, r.ventas_y1))}% vs ${Y - 1}).`);
    }
    if (partes.length) {
      const lento = r.intervalo !== null && r.intervalo_y1 !== null && r.intervalo > r.intervalo_y1 * 1.2 && r.intervalo - r.intervalo_y1 >= 5;
      out.push({ tono: lento ? 'aviso' : 'info', titulo: 'Ritmo de compra:', texto: partes.join(' ') });
    }
  }
  return out.slice(0, 3);
}

// Preguntas para llevar a la reunión, a partir de los datos
function preguntasClave(r, cods, cxc, Y) {
  const q = [];
  const perdidos = cods.filter(c => c.estado === 'Perdido').slice(0, 2);
  if (perdidos.length) {
    q.push({ fuerte: `Recuperar ${perdidos.map(nombreCod).join(' y ')}:`, texto: 'ofrecer muestra y precio actualizado.' });
  }
  const cae = cods.find(c => c.estado === 'Cae');
  if (cae) q.push({ fuerte: `${nombreCod(cae)} cae ${cae.var_pct}%:`, texto: '¿bajó su consumo o compra a otro proveedor?' });
  if (r.intervalo !== null && r.intervalo_y1 !== null && r.intervalo > r.intervalo_y1 * 1.2 && r.intervalo - r.intervalo_y1 >= 5) {
    q.push({ fuerte: `Pide cada ${r.intervalo} días (antes ${r.intervalo_y1}):`, texto: '¿ajuste de inventario o segundo proveedor?' });
  }
  if (cxc.vencido > 0) q.push({ fuerte: 'Saldo vencido:', texto: 'confirmar fecha de pago de los documentos vencidos.' });
  q.push({ fuerte: `Volumen proyectado para ${Y + 1}?`, texto: '' });
  q.push({ fuerte: '¿Tienen nuevos productos en lanzamiento?', texto: '' });
  return q.slice(0, 4);
}

// Para frases: descripción corta (sin paréntesis) y el código, porque hay
// muchas descripciones casi iguales
function nombreCod(c) {
  const d = String(c.descripcion || '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  return `${d.length > 28 ? d.slice(0, 27).replace(/[ ,.]+$/, '') + '…' : d} (${c.codigo})`;
}

module.exports = { fichaVisita };
