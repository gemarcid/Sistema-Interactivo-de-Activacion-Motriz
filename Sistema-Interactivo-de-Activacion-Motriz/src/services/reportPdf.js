import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const palette = { red: '#8C1D2C', dark: '#3D1B20', muted: '#7E6A6D', cream: '#F7F3EC', border: '#E8DDD0' }
const color = hex => rgb(...hex.replace('#', '').match(/../g).map(part => parseInt(part, 16) / 255))

// Texto, tablas y gráficos vectoriales: se mantienen nítidos al imprimir y se pueden seleccionar.
export async function createReportPdf(model) {
  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(`${model.activityName} - ${model.profileName}`)
  doc.setAuthor('Sistema Interactivo de Activación Motriz')
  doc.setSubject(`${model.grouping} - ${model.period}`)
  const W = 595.28, H = 841.89, M = 42, width = W - M * 2, bottom = 48
  let page, y
  const safe = value => Array.from(String(value ?? '').replaceAll('→', ' -> ').replace(/[\u2010-\u2015]/g, '-'))
    .map(char => { try { regular.encodeText(char); return char } catch { return '?' } }).join('')
  const draw = (value, x, top, size = 10, font = regular, fill = palette.dark) => page.drawText(safe(value), { x, y: top - size, size, font, color: color(fill) })
  function wrap(value, maxWidth, size = 10, font = regular) {
    const result = []
    for (const paragraph of safe(value).split('\n')) {
      let line = ''
      for (const word of paragraph.split(/\s+/)) {
        if (line && font.widthOfTextAtSize(line + ' ' + word, size) > maxWidth) { result.push(line); line = '' }
        for (const char of (line ? ' ' : '') + word) {
          if (line && font.widthOfTextAtSize(line + char, size) > maxWidth) { result.push(line); line = '' }
          line += char
        }
      }
      result.push(line)
    }
    return result
  }
  function newPage() {
    page = doc.addPage([W, H])
    page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: color(palette.red) })
    draw('SISTEMA INTERACTIVO DE ACTIVACIÓN MOTRIZ', M, H - 25, 8, bold, palette.red)
    y = H - 51
  }
  function ensure(height) { if (y - height < bottom) newPage() }
  function paragraph(text, { size = 10, fill = palette.dark, font = regular, gap = 9 } = {}) {
    for (const line of wrap(text, width, size, font)) { ensure(size * 1.45); draw(line, M, y, size, font, fill); y -= size * 1.45 }
    y -= gap
  }
  function heading(text, size = 15) { ensure(55); paragraph(text, { size, font: bold, fill: palette.red, gap: 9 }) }
  function table(headers, rows, widths) {
    widths ||= headers.map((_, index) => index === 0 ? 108 : (width - 108) / (headers.length - 1))
    function row(values, isHeader = false) {
      const lines = values.map((v, i) => wrap(v, widths[i] - 14, 9, isHeader ? bold : regular))
      const lineHeight = 12.5
      const count = Math.max(...lines.map(a => a.length), 1)
      let offset = 0
      while (offset < count) {
        if (y - 30 < bottom) { newPage(); if (!isHeader) row(headers, true) }
        const capacity = Math.max(1, Math.floor((y - bottom - 14) / lineHeight))
        const take = Math.min(count - offset, capacity)
        const height = take * lineHeight + 14
        if (isHeader) page.drawRectangle({ x: M, y: y - height, width, height, color: color(palette.cream) })
        let x = M
        lines.forEach((cell, i) => {
          cell.slice(offset, offset + take).forEach((line, j) => draw(line, x + 7, y - 7 - j * lineHeight, 9, isHeader ? bold : regular, isHeader ? palette.red : palette.dark))
          x += widths[i]
        })
        page.drawLine({ start: { x: M, y: y - height }, end: { x: M + width, y: y - height }, thickness: .6, color: color(palette.border) })
        y -= height
        offset += take
        if (offset < count) { newPage(); if (!isHeader) row(headers, true) }
      }
    }
    ensure(65)
    row(headers, true)
    for (const values of rows) {
      const height = Math.max(...values.map((v, i) => wrap(v, widths[i] - 14, 9).length)) * 12.5 + 14
      if (height < H - 160 && y - height < bottom) { newPage(); row(headers, true) }
      row(values)
    }
    y -= 20
  }
  function chart({ title, data, unit, note }) {
    const maxValue = Math.max(0, ...data.datasets.flatMap(d => d.data.filter(Number.isFinite)))
    const max = maxValue > 0 ? Math.ceil(maxValue / 5) * 5 : 5
    for (let start = 0; start < data.labels.length; start += 8) {
      const count = Math.min(8, data.labels.length - start)
      const legendHeight = Math.ceil(data.datasets.length / 2) * 18
      const noteHeight = note && start === 0 ? wrap(note, width, 9).length * 13 + 10 : 0
      ensure(280 + legendHeight + noteHeight)
      heading(title + (data.labels.length > 8 ? ` (${start + 1}-${start + count})` : ''), 13)
      if (note && start === 0) paragraph(note, { size: 9, fill: palette.muted })
      paragraph(unit, { size: 8, fill: palette.muted, gap: 4 })
      data.datasets.forEach((d, i) => {
        const x = M + (i % 2) * width / 2
        const top = y - Math.floor(i / 2) * 18
        page.drawRectangle({ x, y: top - 9, width: 8, height: 8, color: color(d.backgroundColor) })
        draw(d.label, x + 13, top, 8)
      })
      y -= legendHeight + 14
      const plotX = M + 38, plotWidth = width - 42, plotHeight = 165, baseline = y - plotHeight
      for (let tick = 0; tick <= 5; tick++) {
        const tickY = baseline + plotHeight * tick / 5
        page.drawLine({ start: { x: plotX, y: tickY }, end: { x: M + width, y: tickY }, thickness: .4, color: color(palette.border) })
        draw(Number((max * tick / 5).toFixed(1)), M, tickY + 4, 8, regular, palette.muted)
      }
      const slot = plotWidth / count, bar = slot * .75 / data.datasets.length
      for (let i = 0; i < count; i++) {
        data.datasets.forEach((d, j) => {
          const value = d.data[start + i]
          if (Number.isFinite(value) && value > 0) page.drawRectangle({ x: plotX + i * slot + slot * .12 + j * bar,
            y: baseline, width: Math.max(1, bar - 1), height: value / max * plotHeight, color: color(d.backgroundColor) })
        })
        wrap(data.labels[start + i], slot - 5, 7).forEach((line, j) => draw(line, plotX + i * slot + 2, baseline - 8 - j * 10, 7, regular, palette.muted))
      }
      if (!data.datasets.some(d => d.data.slice(start, start + count).some(Number.isFinite))) draw('Sin muestras válidas para este período.', plotX + 20, baseline + 90, 10, regular, palette.muted)
      y = baseline - 43
    }
    y -= 8
  }

  newPage()
  heading(model.title, 22)
  paragraph(model.profileName, { size: 17, font: bold })
  paragraph(`${model.activityName} | Evolución ${model.grouping.toLowerCase()} | ${model.period}`, { size: 11, fill: palette.red })
  paragraph(`Generado: ${model.generatedAt} | Horario de Chile`, { size: 8, fill: palette.muted })
  paragraph(`Registros incluidos: ${model.range}`, { size: 8, fill: palette.muted })
  ensure(130)
  model.overview.forEach(([label, value], i) => {
    const x = M + (i % 3) * (width + 9) / 3, top = y - Math.floor(i / 3) * 58
    page.drawRectangle({ x, y: top - 49, width: (width - 18) / 3, height: 49, color: color(palette.cream) })
    draw(label, x + 9, top - 8, 8, regular, palette.muted)
    draw(value, x + 9, top - 23, 17, bold, palette.red)
  })
  y -= Math.ceil(model.overview.length / 3) * 58 + 8
  heading('Lectura para el profesional', 13)
  paragraph(model.comparison, { size: 9 })
  paragraph(model.clinicalNote, { size: 8, fill: palette.muted })
  chart(model.charts.primary)
  if (model.game === 'walk') chart(model.charts.mobility)
  heading('Avance por período')
  paragraph('Horario de Chile. Las semanas comienzan el lunes.', { size: 8, fill: palette.muted })
  table(model.progress.headers, model.progress.rows)
  chart(model.charts.timing)
  if (model.session) {
    const firstRows = model.details[0]?.rows || []
    const detailHeight = firstRows.reduce((height, row) => height + Math.max(wrap(row[0], width * .58 - 14, 9).length, wrap(row[1], width * .42 - 14, 9).length) * 12.5 + 14, 0)
    ensure(Math.min(H - 105, detailHeight + 170))
    heading(`Detalle de sesión #${model.session.id} - ${model.session.status}`)
    paragraph(`${model.session.start} - ${model.session.end}`, { size: 9, fill: palette.muted })
    paragraph('La amplitud se expresa respecto a la calibración de cada intento. Torso y centro corporal son estimaciones de la cámara.', { size: 8, fill: palette.muted })
    for (const detail of model.details) {
      heading(detail.title, 13)
      paragraph(`Inicio: ${detail.start} | Fin: ${detail.end}`, { size: 8, fill: palette.muted })
      if (detail.description) paragraph(detail.description, { size: 9 })
      table(['Indicador', 'Resultado'], detail.rows, [width * .58, width * .42])
    }
  }
  const pages = doc.getPages()
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 35 }, end: { x: W - M, y: 35 }, thickness: .5, color: color(palette.border) })
    p.drawText('SIAM | Seguimiento por actividad', { x: M, y: 22, size: 8, font: regular, color: color(palette.muted) })
    p.drawText(`${i + 1} / ${pages.length}`, { x: W - M - 30, y: 22, size: 8, font: regular, color: color(palette.muted) })
  })
  return doc.save()
}
