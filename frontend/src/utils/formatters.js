const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFmt = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d);
}

export function formatTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  return Number.isNaN(d.getTime()) ? '—' : timeFmt.format(d);
}

export function formatCoords(coords) {
  if (!coords || coords.latitude == null || coords.longitude == null) {
    return 'Not available (unlocated)';
  }
  return `${Number(coords.latitude).toFixed(5)}, ${Number(coords.longitude).toFixed(5)}`;
}
