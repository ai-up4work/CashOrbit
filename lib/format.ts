export const HUES = [265, 300, 330, 15, 45, 160, 190, 215];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');

export const fmt = (n: number) => Math.round(n || 0).toLocaleString('en-US');
export const rs = (n: number) => 'Rs ' + fmt(n);

export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};

export const dd = (s?: string | null) => {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${+d} ${MON[+m - 1]} ${y}`;
};
export const ds = (s?: string | null) => {
  if (!s) return '';
  const [, m, d] = s.split('-');
  return `${+d} ${MON[+m - 1]}`;
};

export const days = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

export const relDue = (s: string, today = todayStr()) => {
  const d = days(s, today);
  if (d < 0) return `${-d} ${d === -1 ? 'day' : 'days'} late`;
  if (d === 0) return 'due today';
  return `due in ${d} ${d === 1 ? 'day' : 'days'}`;
};

export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const ini = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

export const hueOf = (name: string, override?: number | null) =>
  override != null ? override : HUES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
