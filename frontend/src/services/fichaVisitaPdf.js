// Ficha de visita de un cliente en PDF (one-pager para reuniones de ventas).
// Página 1 (carta vertical): KPIs, ventas por mes, lectura rápida, mix por código,
// preguntas, cuentas por cobrar y espacio para acuerdos y notas.
// Página 2 (carta horizontal): historial por código (volumen y facturación) y precios.
// Los datos vienen de GET /api/ventas/cliente/:codigo/ficha-visita (sin costos ni márgenes).
// jsPDF se carga solo al exportar para no engordar el bundle inicial.

const AZUL = [30, 58, 95]        // barras de título
const AZUL_OSC = [22, 36, 58]    // fila de total, línea del encabezado
const CELESTE = [14, 107, 190]   // encabezados de tabla, barras del año actual
const TEXTO = [31, 41, 55]
const GRIS = [107, 114, 128]
const GRIS_CLARO = [148, 156, 168]
const LINEA = [214, 220, 228]
const ZEBRA = [244, 247, 251]
const VERDE = [22, 128, 61]
const ROJO = [185, 28, 28]
const NARANJA = [194, 101, 10]
const BLANCO = [255, 255, 255]
const TONOS = {
  bien: { fondo: [226, 241, 230], texto: [22, 101, 52] },
  mal: { fondo: [250, 226, 224], texto: [160, 28, 28] },
  aviso: { fondo: [253, 240, 213], texto: [161, 84, 10] },
  info: { fondo: [228, 237, 248], texto: [30, 64, 120] },
}
const ESTADOS = {
  Crece: VERDE, Nuevo: CELESTE, Regresa: CELESTE, Estable: GRIS, Cae: NARANJA, Perdido: ROJO, 'Sin compra': GRIS_CLARO,
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const q = (v) => `Q${Math.round(Number(v) || 0).toLocaleString('en-US')}`
const qM = (v) => {
  const x = Number(v) || 0
  return Math.abs(x) >= 1e6 ? `Q${(x / 1e6).toFixed(2)}M` : Math.abs(x) >= 1e3 ? `Q${Math.round(x / 1e3)}K` : q(x)
}
const num1 = (v) => (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const precio = (v) => (v == null ? '-' : `Q${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const variacion = (a, b) => (b > 0 ? (a - b) / b * 100 : null)
// +12.5% en verde, (3.7%) en rojo, N/D en gris
const fmtVar = (v) => (v == null ? 'N/D' : Math.abs(v) < 0.05 ? '0.0%' : v > 0 ? `+${v.toFixed(1)}%` : `(${Math.abs(v).toFixed(1)}%)`)
const colorVar = (v) => (v == null || Math.abs(v) < 0.05 ? GRIS_CLARO : v > 0 ? VERDE : ROJO)
const fechaCorta = (f) => (f ? `${f.slice(8, 10)}-${MESES[+f.slice(5, 7) - 1]}` : '-')
const fechaLarga = (f) => (f ? `${f.slice(8, 10)}-${MESES[+f.slice(5, 7) - 1]}-${f.slice(0, 4)}` : '')

async function logoDataUrl() {
  try {
    const res = await fetch('/logo-thermoplastica.png')
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((ok) => {
      const r = new FileReader()
      r.onload = () => ok(r.result)
      r.onerror = () => ok(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export async function descargarFichaVisitaPdf(d) {
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'), import('jspdf-autotable'), logoDataUrl(),
  ])
  const pdf = construirFichaVisitaPdf(d, { jsPDF, autoTable, logo })
  const limpio = String(d.cliente.nombre || '').replace(/[\\/:*?"<>|]+/g, '').trim()
  pdf.save(`Ficha de visita ${d.cliente.codigo} - ${limpio} - ${d.fecha}.pdf`)
}

export function construirFichaVisitaPdf(d, { jsPDF, autoTable, logo }) {
  const { cliente: c, resumen: r, cartera: cx, anio: Y } = d
  const ENE = `ene-${d.hasta_mes}`
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' })

  const texto = (t, x, y, { size = 8, bold = false, italic = false, color = TEXTO, align = 'left', maxWidth } = {}) => {
    pdf.setFont('helvetica', bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal')
    pdf.setFontSize(size)
    pdf.setTextColor(...color)
    pdf.text(String(t), x, y, { align, maxWidth })
  }
  const caja = (x, y, w, h, color) => { pdf.setFillColor(...color); pdf.rect(x, y, w, h, 'F') }
  const borde = (x, y, w, h, color = LINEA, lw = 0.7) => { pdf.setDrawColor(...color); pdf.setLineWidth(lw); pdf.rect(x, y, w, h, 'S') }
  const linea = (x1, y1, x2, y2, color = LINEA, lw = 0.6) => { pdf.setDrawColor(...color); pdf.setLineWidth(lw); pdf.line(x1, y1, x2, y2) }
  const ancho = (t, size, bold) => { pdf.setFont('helvetica', bold ? 'bold' : 'normal'); return pdf.getStringUnitWidth(String(t)) * size }
  // Letra que cabe en un ancho dado
  const ajustar = (t, max, size, min, bold) => { let s = size; while (s > min && ancho(t, s, bold) > max) s -= 0.5; return s }
  const barraTitulo = (t, x, y, w) => { caja(x, y, w, 15, AZUL); texto(t, x + 7, y + 10.5, { size: 7.5, bold: true, color: BLANCO }) }

  const encabezado = (titulo, X0, X1, derecha) => {
    if (logo) pdf.addImage(logo, 'PNG', X0, 26, 170, 34)
    linea(X0 + 184, 26, X0 + 184, 62, LINEA, 0.8)
    texto(titulo, X0 + 196, 34, { size: 7.5, bold: true, color: GRIS })
    const nombre = c.nombre || c.codigo
    const derAncho = Math.max(...derecha.map(t => ancho(t.t, 7.5, !!t.b)))
    const max = X1 - (X0 + 196) - derAncho - 14
    texto(nombre, X0 + 196, 54, { size: ajustar(nombre, max, 15, 9, true), bold: true, color: AZUL })
    derecha.forEach((t, i) => texto(t.t, X1, 34 + i * 11, { size: 7.5, bold: !!t.b, color: t.b ? TEXTO : GRIS, align: 'right' }))
    caja(X0, 70, X1 - X0, 2.5, AZUL_OSC)
  }

  // ============================== PÁGINA 1 ==============================
  const W = pdf.internal.pageSize.getWidth()
  const H = pdf.internal.pageSize.getHeight()
  const X0 = 30
  const X1 = W - 30
  const A = X1 - X0

  encabezado('FICHA DE VISITA DE CLIENTE', X0, X1, [
    { t: `Fecha de creación: ${fechaLarga(d.fecha)}`, b: true },
    { t: `Código ${c.codigo}` },
    ...(c.vendedor ? [{ t: `Vendedor: ${c.vendedor}` }] : []),
  ])

  // Objetivo y asistentes (para llenar a mano)
  texto('Objetivo de la reunión:', X0, 92, { size: 8.5, bold: true })
  linea(X0 + 104, 93, X1, 93, GRIS_CLARO)
  texto('Asistentes:', X0, 110, { size: 8.5, bold: true })
  linea(X0 + 52, 111, X1, 111, GRIS_CLARO)

  // ---- KPIs ----
  let y = 120
  const kW = (A - 18) / 4
  const kH = 66
  const kpis = [
    {
      t: `FACTURACIÓN ${ENE.toUpperCase()}`, v: qM(r.ventas),
      s: r.var_pct == null ? `sin compras ${ENE} ${Y - 1}` : `${fmtVar(r.var_pct)} vs ${qM(r.ventas_prev)}`, sc: colorVar(r.var_pct),
      b: `AÑO ${Y - 1} COMPLETO`, bv: q(r.ventas_y1),
    },
    {
      t: `PEDIDOS ${ENE.toUpperCase()}`, v: String(r.pedidos),
      s: `${r.pedidos - r.pedidos_prev >= 0 ? '+' : ''}${r.pedidos - r.pedidos_prev} vs ${r.pedidos_prev}`,
      sc: r.pedidos >= r.pedidos_prev ? VERDE : ROJO,
      b: `AÑO ${Y - 1} COMPLETO`, bv: `${r.pedidos_y1} pedidos (facturas)`,
    },
    {
      t: 'CÓDIGOS ACTIVOS', v: String(r.codigos),
      s: `${r.codigos - r.codigos_prev >= 0 ? '+' : ''}${r.codigos - r.codigos_prev} vs ${r.codigos_prev} (${ENE} ${Y - 1})`,
      sc: r.codigos >= r.codigos_prev ? VERDE : ROJO,
      b: `AÑO ${Y - 1} COMPLETO`, bv: `${r.codigos_y1} códigos`,
    },
    {
      t: 'ÚLTIMO PEDIDO', v: fechaCorta(r.ultima_compra),
      s: r.intervalo == null ? 'sin frecuencia este año' : `cada ${r.intervalo} días${r.intervalo_y1 != null ? ` (antes ${r.intervalo_y1})` : ''}`,
      sc: r.intervalo != null && r.intervalo_y1 != null && r.intervalo > r.intervalo_y1 * 1.2 && r.intervalo - r.intervalo_y1 >= 5 ? NARANJA : GRIS,
      b: `CIERRE ${Y} PROYECTADO`, bv: r.proyeccion == null ? '-' : qM(r.proyeccion),
    },
  ]
  kpis.forEach((k, i) => {
    const x = X0 + i * (kW + 6)
    borde(x, y, kW, kH)
    texto(k.t, x + 8, y + 12, { size: 6.5, bold: true, color: GRIS })
    texto(k.v, x + 8, y + 30, { size: 16, bold: true, color: AZUL_OSC })
    texto(k.s, x + 8, y + 40, { size: 7, bold: true, color: k.sc, maxWidth: kW - 14 })
    pdf.setLineDashPattern([1.5, 1.5], 0); linea(x + 8, y + 45, x + kW - 8, y + 45, LINEA); pdf.setLineDashPattern([], 0)
    texto(k.b, x + 8, y + 54, { size: 6, bold: true, color: GRIS })
    texto(k.bv, x + 8, y + 62, { size: 7.5, bold: true, color: AZUL })
  })

  // ---- Ventas mensuales ----
  y += kH + 8
  const gW = A * 0.53
  const gH = 150
  barraTitulo('VENTAS MENSUALES (MILES DE Q)', X0, y, gW)
  borde(X0, y + 15, gW, gH - 15)
  // Leyenda
  let lx = X0 + 8
  const ly = y + 25
  const leyenda = (dibujo, t) => { dibujo(lx, ly - 6); texto(t, lx + 10, ly, { size: 6.5 }); lx += 16 + ancho(t, 6.5) }
  leyenda((x, yy) => { pdf.setFillColor(...BLANCO); pdf.setDrawColor(...AZUL_OSC); pdf.setLineWidth(0.6); pdf.rect(x, yy, 7, 7, 'FD') }, String(Y - 1))
  leyenda((x, yy) => caja(x, yy, 7, 7, CELESTE), String(Y))
  leyenda((x, yy) => rayado(x, yy, 7, 7), `${Y} con caída >15%`)

  const serie = d.serie || []
  const maxV = Math.max(1, ...serie.flatMap(m => [m.anterior || 0, m.actual || 0]))
  const pX = X0 + 26, pY = y + 34, pW = gW - 34, pH = gH - 66
  // Guías horizontales con su valor en miles
  const paso = escalaBonita(maxV / 4)
  for (let v = 0; v <= maxV + 1e-9; v += paso) {
    const yy = pY + pH - (v / maxV) * pH
    if (yy < pY - 1) break
    linea(pX, yy, pX + pW, yy, [236, 240, 245], 0.5)
    texto(Math.round(v / 1000).toLocaleString('en-US'), pX - 3, yy + 2, { size: 5.5, color: GRIS_CLARO, align: 'right' })
  }
  const slot = pW / 12
  const bw = slot * 0.34
  serie.forEach((m, i) => {
    const x = pX + i * slot + slot * 0.14
    const hA = (m.anterior || 0) / maxV * pH
    pdf.setFillColor(...BLANCO); pdf.setDrawColor(...AZUL_OSC); pdf.setLineWidth(0.6)
    if (hA > 0) pdf.rect(x, pY + pH - hA, bw, hA, 'FD')
    if (m.actual != null && m.actual > 0) {
      const hB = m.actual / maxV * pH
      const cae = m.anterior > 0 && m.actual < m.anterior * 0.85
      if (cae) rayado(x + bw + 1.5, pY + pH - hB, bw, hB)
      else caja(x + bw + 1.5, pY + pH - hB, bw, hB, CELESTE)
    }
    texto(m.mes.charAt(0).toUpperCase(), x + bw + 0.75, pY + pH + 9, { size: 6.5, color: GRIS, align: 'center' })
  })
  linea(pX, pY + pH, pX + pW, pY + pH, GRIS_CLARO, 0.6)
  texto(`Barra rayada = mes de ${Y} más de 15% abajo que el mismo mes de ${Y - 1}. El mes en curso va incompleto.`,
    X0 + 8, y + gH - 6, { size: 5.8, italic: true, color: GRIS })

  function rayado(x, yy, w, h) {
    pdf.setFillColor(...BLANCO); pdf.setDrawColor(...ROJO); pdf.setLineWidth(0.6); pdf.rect(x, yy, w, h, 'FD')
    pdf.setLineWidth(0.8)
    for (let t = -h; t < w; t += 3) {
      const s0 = Math.max(0, -t), s1 = Math.min(h, w - t)
      if (s1 > s0) pdf.line(x + t + s0, yy + h - s0, x + t + s1, yy + h - s1)
    }
  }

  // ---- Lectura rápida ----
  const rX = X0 + gW + 8, rW = A - gW - 8
  barraTitulo('LECTURA RÁPIDA', rX, y, rW)
  const lect = (d.lectura || []).slice(0, 3)
  const bH = (gH - 15 - 6 - (lect.length - 1) * 5) / Math.max(1, lect.length)
  lect.forEach((l, i) => {
    const by = y + 18 + i * (bH + 5)
    const tono = TONOS[l.tono] || TONOS.info
    caja(rX, by, rW, bH, tono.fondo)
    // Título en negrita seguido del texto, en el mismo párrafo
    const lineas = pdf.splitTextToSize(`${l.titulo} ${l.texto}`, rW - 14, { fontSize: 7.6 })
    pdf.setFontSize(7.6)
    let ty = by + 11
    const tituloLen = l.titulo.length
    let usado = 0
    lineas.slice(0, Math.floor((bH - 6) / 9.5)).forEach((ln) => {
      const enTitulo = Math.max(0, Math.min(ln.length, tituloLen - usado))
      const a = ln.slice(0, enTitulo), b = ln.slice(enTitulo)
      if (a) texto(a, rX + 7, ty, { size: 7.6, bold: true, color: tono.texto })
      if (b) texto(b, rX + 7 + (a ? ancho(a, 7.6, true) : 0), ty, { size: 7.6, color: tono.texto })
      usado += ln.length + 1
      ty += 9.5
    })
  })

  // ---- Mix por código ----
  y += gH + 8
  barraTitulo('MIX POR CÓDIGO: QUÉ CRECE, QUÉ CAE, QUÉ SE PERDIÓ', X0, y, A)
  const comparables = d.codigos.filter(k => k.v0 > 0 || k.vp > 0)
  const N = 7
  const top = comparables.slice(0, comparables.length > N + 1 ? N : N + 1)
  const resto = comparables.slice(top.length)
  const filasMix = top.map(k => [k.codigo, k.descripcion, k.vp ? q(k.vp) : '-', k.v0 ? q(k.v0) : '-', fmtVar(k.var_pct), k.estado, k.senal])
  if (resto.length) {
    const vp = resto.reduce((s, k) => s + k.vp, 0), v0 = resto.reduce((s, k) => s + k.v0, 0)
    filasMix.push([`Otros (${resto.length})`, 'Varios', q(vp), q(v0), fmtVar(variacion(v0, vp)), '', ''])
  }
  autoTable(pdf, {
    startY: y + 15,
    margin: { left: X0, right: W - X1 },
    theme: 'plain',
    head: [['CÓDIGO', 'DESCRIPCIÓN', `${Y - 1} ${ENE} (Q)`, `${Y} ${ENE} (Q)`, 'VAR.', 'ESTADO', 'SEÑAL']],
    body: filasMix,
    foot: [['TOTAL', '', q(r.ventas_prev), q(r.ventas), fmtVar(r.var_pct), '', '']],
    styles: { font: 'helvetica', fontSize: 7, textColor: TEXTO, cellPadding: { top: 3.2, bottom: 3.2, left: 4, right: 4 }, valign: 'middle', overflow: 'ellipsize' },
    headStyles: { fillColor: CELESTE, textColor: BLANCO, fontStyle: 'bold', fontSize: 6.5 },
    footStyles: { fillColor: AZUL_OSC, textColor: BLANCO, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: ZEBRA },
    columnStyles: {
      0: { cellWidth: 66, fontStyle: 'bold' }, 1: { cellWidth: 140 }, 2: { cellWidth: 66, halign: 'right' }, 3: { cellWidth: 66, halign: 'right' },
      4: { cellWidth: 44, halign: 'right', fontStyle: 'bold' }, 5: { cellWidth: 54, halign: 'center' }, 6: { cellWidth: 'auto', fontStyle: 'italic', fontSize: 6.5 },
    },
    didParseCell: (h) => {
      if (h.column.index === 4 && h.section !== 'head') {
        const v = h.row.raw[4]
        if (h.section === 'body') h.cell.styles.textColor = v === 'N/D' || v === '0.0%' ? GRIS_CLARO : v.startsWith('+') ? VERDE : ROJO
      }
      if (h.section === 'head' && h.column.index >= 2 && h.column.index <= 4) h.cell.styles.halign = 'right'
      if (h.section === 'head' && h.column.index === 5) h.cell.styles.halign = 'center'
      if (h.section === 'body' && h.column.index === 5) h.cell.text = ['']
      if (h.section === 'body' && h.column.index === 6) h.cell.styles.textColor = GRIS
    },
    didDrawCell: (h) => { if (h.section === 'body' && h.column.index === 5) insignia(h.row.raw[5], h.cell) },
  })

  function insignia(estado, cell) {
    if (!estado) return
    const col = ESTADOS[estado] || GRIS
    const w = Math.min(cell.width - 6, ancho(estado, 6.5, true) + 10), h = 10
    const x = cell.x + (cell.width - w) / 2, yy = cell.y + (cell.height - h) / 2
    pdf.setFillColor(...BLANCO); pdf.setDrawColor(...col); pdf.setLineWidth(0.7); pdf.rect(x, yy, w, h, 'FD')
    texto(estado, x + w / 2, yy + 7.2, { size: 6.5, bold: true, color: col, align: 'center' })
  }

  // ---- Preguntas clave + Cuentas por cobrar ----
  y = pdf.lastAutoTable.finalY + 8
  const iW = A * 0.5
  const iH = 96
  barraTitulo('INSIGHTS O PREGUNTAS CLAVE EN BASE A DATA', X0, y, iW)
  borde(X0, y + 15, iW, iH - 15)
  let py = y + 27
  ;(d.preguntas || []).forEach((p, i) => {
    if (py > y + iH - 6) return
    const t = `${i + 1}. ${p.fuerte}${p.texto ? ' ' + p.texto : ''}`
    const lns = pdf.splitTextToSize(t, iW - 18, { fontSize: 7.4 }).slice(0, 3)
    const corte = `${i + 1}. ${p.fuerte}`.length
    let usado = 0
    lns.forEach((ln) => {
      const enF = Math.max(0, Math.min(ln.length, corte - usado))
      const a = ln.slice(0, enF), b = ln.slice(enF)
      if (a) texto(a, X0 + 8, py, { size: 7.4, bold: true })
      if (b) texto(b, X0 + 8 + (a ? ancho(a, 7.4, true) : 0), py, { size: 7.4 })
      usado += ln.length + 1
      py += 9
    })
    py += 4
  })

  const cX = X0 + iW + 8, cW = A - iW - 8
  const plazo = cx.plazo == null ? '' : cx.plazo <= 0 ? ' · CONTADO' : ` · CRÉDITO ${cx.plazo} DÍAS`
  barraTitulo(`CUENTAS POR COBRAR${plazo}`, cX, y, cW)
  borde(cX, y + 15, cW, iH - 15)
  const tW = (cW - 16 - 9) / 4
  const tiles = [
    { t: 'SALDO ACTUAL', v: qM(cx.saldo), s: `${cx.docs} docs abiertos`, c: AZUL_OSC },
    { t: 'VENCIDO', v: qM(cx.vencido), s: cx.docs_vencidos ? `${cx.docs_vencidos} docs · máx. ${cx.max_atraso} d` : 'nada vencido', c: cx.vencido > 0 ? NARANJA : VERDE },
    { t: 'DÍAS REALES PAGO', v: cx.dias_pago == null ? '-' : `${Math.round(cx.dias_pago)} d`, s: cx.dias_pago_y1 == null ? '' : `año ant. ${Math.round(cx.dias_pago_y1)} d`, c: cx.dias_pago != null && cx.plazo != null && cx.dias_pago > cx.plazo ? NARANJA : AZUL_OSC },
    { t: 'PAGADO A TIEMPO', v: cx.a_tiempo == null ? '-' : `${Math.round(cx.a_tiempo)}%`, s: cx.atraso == null ? '' : `atraso prom. ${cx.atraso >= 0 ? '+' : ''}${Math.round(cx.atraso)} d`, c: cx.a_tiempo == null ? GRIS : cx.a_tiempo >= 80 ? VERDE : cx.a_tiempo >= 50 ? NARANJA : ROJO },
  ]
  tiles.forEach((k, i) => {
    const x = cX + 8 + i * (tW + 3)
    caja(x, y + 22, tW, 40, ZEBRA)
    const tl = pdf.splitTextToSize(k.t, tW - 8, { fontSize: 5.8 })
    tl.slice(0, 2).forEach((ln, j) => texto(ln, x + 5, y + 30 + j * 6.5, { size: 5.8, bold: true, color: GRIS }))
    const vy = y + 30 + Math.min(2, tl.length) * 6.5 + 7
    texto(k.v, x + 5, vy, { size: 10.5, bold: true, color: k.c })
    texto(k.s, x + 5, vy + 8, { size: 5.8, color: GRIS, maxWidth: tW - 8 })
  })
  const comentario = comentarioCxc(cx, Y)
  if (comentario) {
    const lns = pdf.splitTextToSize(comentario, cW - 16, { fontSize: 7 }).slice(0, 3)
    lns.forEach((ln, j) => texto(ln, cX + 8, y + 72 + j * 8.5, { size: 7, color: cx.vencido > 0 || (cx.atraso || 0) > 5 ? NARANJA : GRIS }))
  }

  // ---- Acuerdos y notas (para llenar a mano) ----
  y += iH + 8
  const fondo = H - 34
  const aW = A * 0.56
  barraTitulo('ACUERDOS Y PENDIENTES', X0, y, aW)
  caja(X0, y + 15, aW, 12, CELESTE)
  const colA = [aW * 0.58, aW * 0.24, aW * 0.18]
  ;['ACCIÓN', 'RESPONSABLE', 'FECHA'].reduce((x, t, i) => { texto(t, x + 5, y + 23.5, { size: 6.5, bold: true, color: BLANCO }); return x + colA[i] }, X0)
  borde(X0, y + 27, aW, fondo - y - 27)
  for (let yy = y + 27 + 17; yy < fondo - 2; yy += 17) linea(X0, yy, X0 + aW, yy)
  linea(X0 + colA[0], y + 27, X0 + colA[0], fondo); linea(X0 + colA[0] + colA[1], y + 27, X0 + colA[0] + colA[1], fondo)

  const nX = X0 + aW + 8, nW = A - aW - 8
  barraTitulo('NOTAS DE LA REUNIÓN', nX, y, nW)
  borde(nX, y + 15, nW, fondo - y - 15)
  for (let yy = y + 15 + 17; yy < fondo - 2; yy += 17) linea(nX, yy, nX + nW, yy)

  // ============================== PÁGINA 2 ==============================
  pdf.addPage('letter', 'l')
  const W2 = pdf.internal.pageSize.getWidth()
  const H2 = pdf.internal.pageSize.getHeight()
  const Z0 = 30, Z1 = W2 - 30, A2 = Z1 - Z0
  const conY2 = !!d.con_y2
  encabezado('HISTORIAL COMPARATIVO DE VENTAS POR CÓDIGO', Z0, Z1, [
    { t: `${conY2 ? `${Y - 2} y ` : ''}${Y - 1} = año completo · ${Y} = ${ENE}` },
    { t: `Var. compara ${ENE} ${Y} contra ${ENE} ${Y - 1} (mismo período)` },
    { t: `Fecha de creación: ${fechaLarga(d.fecha)}`, b: true },
  ])

  let y2 = 80
  barraTitulo('DETALLE POR CÓDIGO', Z0, y2, A2)
  const aa = (n) => String(n).slice(2)
  const colsVol = [...(conY2 ? [String(Y - 2)] : []), String(Y - 1), `${aa(Y - 1)} ${ENE}`, `${aa(Y)} ${ENE}`, 'Var.']
  const nVol = colsVol.length
  // Los 34 códigos de mayor venta (caben en una hoja); el resto va en una fila "Otros"
  const MAX_COD = 34
  const conDatos = d.codigos.filter(k => k.v1 || k.vp || k.v0 || k.u1 || k.up || k.u0 || (conY2 && (k.v2 || k.u2)))
  const visibles = conDatos.length > MAX_COD + 1 ? conDatos.slice(0, MAX_COD) : conDatos
  const otros = conDatos.slice(visibles.length)
  const suma = (f) => otros.reduce((t, k) => t + (k[f] || 0), 0)
  const det = visibles.map(k => [
    k.codigo, k.descripcion,
    ...(conY2 ? [k.u2 ? num1(k.u2) : '-'] : []), k.u1 ? num1(k.u1) : '-', k.up ? num1(k.up) : '-', k.u0 ? num1(k.u0) : '-', fmtVar(variacion(k.u0, k.up)),
    ...(conY2 ? [k.v2 ? q(k.v2) : '-'] : []), k.v1 ? q(k.v1) : '-', k.vp ? q(k.vp) : '-', k.v0 ? q(k.v0) : '-', fmtVar(k.var_pct),
    k.estado,
  ])
  if (otros.length) {
    det.push([`Otros (${otros.length})`, 'Códigos de menor venta', ...Array(nVol - 1).fill(''), '',
      ...(conY2 ? [q(suma('v2'))] : []), q(suma('v1')), q(suma('vp')), q(suma('v0')), fmtVar(variacion(suma('v0'), suma('vp'))), ''])
  }
  const nCols = 2 + nVol * 2 + 1
  const esVar = (i) => i === 2 + nVol - 1 || i === 2 + nVol * 2 - 1
  autoTable(pdf, {
    startY: y2 + 15,
    margin: { left: Z0, right: W2 - Z1, top: 40, bottom: 34 },
    theme: 'plain',
    head: [
      [{ content: '', colSpan: 2 }, { content: 'VOLUMEN (UNIDAD DE VENTA DEL ERP)', colSpan: nVol, styles: { halign: 'center' } },
        { content: 'FACTURACIÓN (Q)', colSpan: nVol, styles: { halign: 'center' } }, ''],
      ['CÓDIGO', 'DESCRIPCIÓN', ...colsVol, ...colsVol, 'ESTADO'],
    ],
    body: det,
    foot: [['TOTAL', `${conDatos.length} códigos`, ...Array(nVol - 1).fill(''), '',
      ...(conY2 ? [q(r.ventas_y2)] : []), q(r.ventas_y1), q(r.ventas_prev), q(r.ventas), fmtVar(r.var_pct), '']],
    styles: { font: 'helvetica', fontSize: 6.8, textColor: TEXTO, cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 }, valign: 'middle', overflow: 'ellipsize', halign: 'right' },
    headStyles: { fillColor: CELESTE, textColor: BLANCO, fontStyle: 'bold', fontSize: 6.3 },
    footStyles: { fillColor: AZUL_OSC, textColor: BLANCO, fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: ZEBRA },
    showFoot: 'lastPage',
    columnStyles: {
      0: { cellWidth: 62, halign: 'left', fontStyle: 'bold' }, 1: { cellWidth: conY2 ? 128 : 166, halign: 'left' },
      [nCols - 1]: { cellWidth: 52, halign: 'center' },
    },
    didParseCell: (h) => {
      if (h.section === 'body' && esVar(h.column.index)) {
        const v = h.cell.raw
        h.cell.styles.textColor = v === 'N/D' || v === '0.0%' ? GRIS_CLARO : String(v).startsWith('+') ? VERDE : ROJO
        h.cell.styles.fontStyle = 'bold'
      }
      if (h.section === 'body' && h.column.index === nCols - 1) h.cell.text = ['']
      if (h.section === 'head' && h.row.index === 1 && h.column.index < 2) h.cell.styles.halign = 'left'
      if (h.section === 'head' && h.column.index === nCols - 1) h.cell.styles.halign = 'center'
      if (h.section === 'foot' && h.column.index < 2) h.cell.styles.halign = 'left'
    },
    didDrawCell: (h) => {
      if (h.section === 'body' && h.column.index === nCols - 1) insignia(h.cell.raw, h.cell)
      // Separador entre el bloque de volumen y el de facturación
      if (h.column.index === 2 + nVol) linea(h.cell.x, h.cell.y, h.cell.x, h.cell.y + h.cell.height, LINEA, 0.8)
    },
  })
  let yp = pdf.lastAutoTable.finalY + 5
  texto('Volumen en la unidad de venta de cada código según el ERP (kg en laminados; otras unidades en envases, tapas, etc.): por eso no se suma entre códigos.',
    Z0, yp + 6, { size: 6, italic: true, color: GRIS })

  // ---- Evolución de precio ----
  yp += 14
  const conPrecio = visibles.filter(k => k.precio_ult != null)
  const pW2 = conPrecio.length ? A2 * 0.64 : -8
  if (yp + 15 + 14 * 4 > H2 - 34) { pdf.addPage('letter', 'l'); yp = 40 }
  const precioIni = yp
  const pagPrecio = pdf.getNumberOfPages()
  if (conPrecio.length) {
  barraTitulo(`EVOLUCIÓN DE PRECIO (Q POR UNIDAD): ${conY2 ? `${Y - 2} Y ` : ''}${Y - 1} PROMEDIO PONDERADO · ${Y}: ÚLTIMO PRECIO`, Z0, yp, pW2)
  autoTable(pdf, {
    startY: yp + 15,
    margin: { left: Z0, right: W2 - Z0 - pW2, top: 40, bottom: 34 },
    tableWidth: pW2,
    theme: 'plain',
    head: [['CÓDIGO', 'DESCRIPCIÓN', ...(conY2 ? [String(Y - 2)] : []), String(Y - 1), `ÚLT. ${Y}`, 'FECHA', ...(conY2 ? [`Var. ${aa(Y - 1)}/${aa(Y - 2)}`] : []), `Var. ${aa(Y)}/${aa(Y - 1)}`]],
    body: conPrecio.map(k => [
      k.codigo, k.descripcion, ...(conY2 ? [precio(k.precio2)] : []), precio(k.precio1), precio(k.precio_ult), fechaCorta(k.fecha_ult),
      ...(conY2 ? [fmtVar(k.precio2 && k.precio1 ? variacion(k.precio1, k.precio2) : null)] : []),
      fmtVar(k.precio1 && k.precio_ult ? variacion(k.precio_ult, k.precio1) : null),
    ]),
    styles: { font: 'helvetica', fontSize: 6.8, textColor: TEXTO, cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 }, valign: 'middle', overflow: 'ellipsize', halign: 'right' },
    headStyles: { fillColor: CELESTE, textColor: BLANCO, fontStyle: 'bold', fontSize: 6.3 },
    alternateRowStyles: { fillColor: ZEBRA },
    columnStyles: { 0: { cellWidth: 62, halign: 'left', fontStyle: 'bold' }, 1: { cellWidth: 150, halign: 'left' } },
    didParseCell: (h) => {
      if (h.section === 'head' && h.column.index < 2) h.cell.styles.halign = 'left'
      const v = String(h.cell.raw ?? '')
      if (h.section === 'body' && h.column.index >= h.table.columns.length - (conY2 ? 2 : 1)) {
        h.cell.styles.textColor = v === 'N/D' || v === '0.0%' ? GRIS_CLARO : v.startsWith('+') ? VERDE : ROJO
        h.cell.styles.fontStyle = 'bold'
      }
    },
  })
  texto(`${Y - 1}${conY2 ? ` y ${Y - 2}` : ''}: facturación / unidades del año. ${Y}: precio de la última factura del año. Var. ${aa(Y)}/${aa(Y - 1)} = último precio vs promedio ${Y - 1}.`,
    Z0, pdf.lastAutoTable.finalY + 10, { size: 6, italic: true, color: GRIS })
  }

  // Notas al lado de los precios (en la página donde empieza la tabla)
  const nX2 = Z0 + pW2 + 8, nW2 = A2 - pW2 - 8
  const notasFin = H2 - 40
  if (notasFin - precioIni > 60) {
    pdf.setPage(pagPrecio)
    barraTitulo('NOTAS', nX2, precioIni, nW2)
    borde(nX2, precioIni + 15, nW2, notasFin - precioIni - 15)
    for (let yy = precioIni + 15 + 17; yy < notasFin - 2; yy += 17) linea(nX2, yy, nX2 + nW2, yy)
  }

  // ---- Pie en cada página ----
  const total = pdf.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i)
    const w = pdf.internal.pageSize.getWidth(), h = pdf.internal.pageSize.getHeight()
    texto('Fuente: ERP Thermoplástica / Abaco · Ventas sin IVA · Var.: verde sube, rojo baja, N/D sin base de comparación',
      30, h - 18, { size: 6, color: GRIS_CLARO })
    texto(`Creado: ${fechaLarga(d.fecha)} · Página ${i} de ${total}`, w - 30, h - 18, { size: 6, color: GRIS_CLARO, align: 'right' })
  }

  pdf.setProperties({ title: `Ficha de visita ${c.codigo} - ${c.nombre}`, author: 'Thermoplástica' })
  return pdf
}

// Una línea sobre cómo paga el cliente, para la caja de cuentas por cobrar
function comentarioCxc(cx, Y) {
  const partes = []
  if (cx.atraso != null) {
    const a = Math.round(cx.atraso)
    partes.push(a > 0 ? `Paga ${a} días después del vencimiento` : a < 0 ? `Paga ${-a} días antes del vencimiento` : 'Paga al vencimiento')
    if (cx.dias_pago != null && cx.dias_pago_y1 != null) {
      const dif = Math.round(cx.dias_pago - cx.dias_pago_y1)
      if (dif > 0) partes[0] += `, ${dif} días más lento que en ${Y - 1}`
      else if (dif < 0) partes[0] += `, ${-dif} días más rápido que en ${Y - 1}`
    }
    partes[0] += '.'
  } else if (cx.saldo > 0) {
    partes.push(`Sin facturas pagadas en ${Y} para medir cómo paga.`)
  }
  if (cx.vencido > 0) partes.push('Revisar antes de ofrecer más volumen o crédito.')
  if (!partes.length) partes.push('Sin saldo pendiente.')
  return partes.join(' ')
}

// 1, 2 o 5 × 10^n más cercano por encima (para las guías de la gráfica)
function escalaBonita(x) {
  const e = Math.pow(10, Math.floor(Math.log10(Math.max(x, 1))))
  const f = x / e
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e
}
