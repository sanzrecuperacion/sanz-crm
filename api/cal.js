// Devuelve un archivo de calendario (.ics) con la cita ya rellenada.
// En iPhone, al abrir el enlace sale "Añadir al calendario" (calendario de Apple).
// Parámetros: s/e = inicio/fin en UTC (AAAAMMDDTHHMMSSZ), t = título, l = lugar, d = detalles.
const STAMP = /^\d{8}T\d{6}Z$/;
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
const esc = v => v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = line => { const out = []; let rest = line; while (Buffer.byteLength(rest) > 74) { let cut = 74; while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--; out.push(rest.slice(0, cut)); rest = ' ' + rest.slice(cut); } out.push(rest); return out.join('\r\n'); };

module.exports = (req, res) => {
  const q = req.query || {};
  const s = clip(q.s, 16), e = clip(q.e, 16);
  if (!STAMP.test(s) || !STAMP.test(e)) { res.statusCode = 400; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Enlace de cita no válido'); }
  const t = clip(q.t, 120) || 'Cita SANZ', l = clip(q.l, 200), d = clip(q.d, 500);
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SANZ//Citas//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${s}-${Buffer.from(t + l).toString('hex').slice(0, 24)}@sanz-crm.vercel.app`, `DTSTAMP:${now}`,
    `DTSTART:${s}`, `DTEND:${e}`, `SUMMARY:${esc(t)}`, l && `LOCATION:${esc(l)}`, d && `DESCRIPTION:${esc(d)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Recordatorio: ' + t)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].filter(Boolean).map(fold);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="cita-sanz.ics"');
  res.setHeader('Cache-Control', 'no-store');
  res.end(lines.join('\r\n') + '\r\n');
};
