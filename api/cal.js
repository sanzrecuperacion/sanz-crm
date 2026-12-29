// Enlaces cortos de calendario para los mensajes de cita.
//   /g/AAMMDDHHMM[-min][d]?l=enlace&p=telefono (d = a domicilio; todo opcional; nunca direcciones)  -> abre Google Calendar con la cita rellenada
//   /a/AAMMDDHHMM[-min]?...                             -> archivo .ics (en iPhone: "Añadir al calendario")
// La hora va en hora de España; aquí se pasa a UTC. También acepta el formato largo antiguo (s/e en UTC, t, l, d).
const NEGOCIO = 'SANZ Recuperación Muscular';
const TEL_EMPRESA = '+34 650 000 671'; // se usa si el enlace no trae otro (p=0: sin teléfono)
const STAMP = /^\d{8}T\d{6}Z$/;
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
const esc = v => v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = line => { const out = []; let rest = line; while (Buffer.byteLength(rest) > 74) { let cut = 74; while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--; out.push(rest.slice(0, cut)); rest = ' ' + rest.slice(cut); } out.push(rest); return out.join('\r\n'); };
const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
// Hora de Madrid -> milisegundos UTC (tiene en cuenta horario de verano)
function madridUTC(y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]));
  const asMadrid = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return guess - (asMadrid - guess);
}

function leer(q) {
  const c = clip(q.c, 20).match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:-(\d{1,3}))?(d)?$/);
  if (c) {
    const ini = madridUTC(2000 + +c[1], +c[2], +c[3], +c[4], +c[5]);
    const dur = Math.min(+(c[6] || 60) || 60, 600);
    const serv = clip(q.s, 80), tel = q.p === '0' ? '' : (clip(q.p, 20) || TEL_EMPRESA);
    return { s: stamp(ini), e: stamp(ini + dur * 60000), t: (serv ? serv + ' · ' : 'Cita · ') + NEGOCIO, l: clip(q.l, 200) || (c[7] ? 'A domicilio' : ''), d: 'Cita' + (c[7] ? ' a domicilio' : '') + ' con ' + NEGOCIO + (tel ? '\nTeléfono: ' + tel : '') };
  }
  const s = clip(q.s, 16), e = clip(q.e, 16);
  if (STAMP.test(s) && STAMP.test(e)) return { s, e, t: clip(q.t, 120) || 'Cita ' + NEGOCIO, l: clip(q.l, 200), d: clip(q.d, 500) };
  return null;
}

module.exports = (req, res) => {
  const q = req.query || {};
  const ev = leer(q);
  if (!ev) { res.statusCode = 400; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Enlace de cita no válido'); }
  if (q.m === 'g') {
    const e = encodeURIComponent;
    res.statusCode = 302;
    res.setHeader('Location', 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + e(ev.t) + '&dates=' + ev.s + '/' + ev.e + '&details=' + e(ev.d) + (ev.l ? '&location=' + e(ev.l) : ''));
    res.setHeader('Cache-Control', 'no-store');
    return res.end();
  }
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SANZ//Citas//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${ev.s}-${Buffer.from(ev.t + ev.l).toString('hex').slice(0, 24)}@sanz-crm.vercel.app`, `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${ev.s}`, `DTEND:${ev.e}`, `SUMMARY:${esc(ev.t)}`, ev.l && `LOCATION:${esc(ev.l)}`, ev.d && `DESCRIPTION:${esc(ev.d)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Recordatorio: ' + ev.t)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].filter(Boolean).map(fold);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="cita-sanz.ics"');
  res.setHeader('Cache-Control', 'no-store');
  res.end(lines.join('\r\n') + '\r\n');
};
