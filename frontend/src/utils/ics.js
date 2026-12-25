const pad = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const stamp = (d) => `${day(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const escape = (v = '') => v.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Planner items as a calendar file for Google Calendar, Outlook or a phone. Rounds are given one hour. */
export function toIcs(events) {
  const lines = events.flatMap((e) => {
    const at = new Date(e.at);
    const end = new Date(at.getTime() + (e.allDay ? 864e5 : 36e5));
    return [
      'BEGIN:VEVENT', `UID:${e.id}@placementiq`, `DTSTAMP:${stamp(new Date())}`,
      e.allDay ? `DTSTART;VALUE=DATE:${day(at)}` : `DTSTART:${stamp(at)}`, e.allDay ? `DTEND;VALUE=DATE:${day(end)}` : `DTEND:${stamp(end)}`,
      `SUMMARY:${escape(e.title)}`, ...(e.venue ? [`LOCATION:${escape(e.venue)}`] : []), ...(e.link ? [`URL:${e.link}`] : []), 'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlacementIQ//Planner//EN', ...lines, 'END:VCALENDAR', ''].join('\r\n');
}
