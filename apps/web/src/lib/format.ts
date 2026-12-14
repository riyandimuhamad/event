export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function formatRupiah(n: number) {
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

export function formatDate(d: string | Date, withTime = false) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Asia/Jakarta',
  });
}

export function cleanName(name: string) {
  return name.replace(/\s*\(.*?\)\s*/g, '').trim();
}


/** Calendar day (YYYY-MM-DD) in Asia/Jakarta, used for "same day" business rules. */
export function jakartaDay(d: string | Date = new Date()) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

export function formatTime(d: string | Date) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** ISO → value for <input type="datetime-local"> in WIB, whatever the device timezone. */
export function toWibInput(d: string | Date | null | undefined) {
  if (!d) return '';
  const date = typeof d === 'string' ? new Date(d) : d;
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value interpreted as WIB → ISO string. */
export function fromWibInput(v: string) {
  if (!v) return null;
  return new Date(`${v}:00+07:00`).toISOString();
}
