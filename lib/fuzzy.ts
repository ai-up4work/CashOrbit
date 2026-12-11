/** Small typo-tolerant name matching: "suhal nana", "sohail", "nana" all find "Suhail Nana". */
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const tokenSim = (a: string, b: string) => (a === b ? 1 : b.startsWith(a) || a.startsWith(b) ? 0.9 : Math.max(0, 1 - lev(a, b) / Math.max(a.length, b.length)));

/** 0..1, higher is a closer match. */
export function nameScore(query: string, name: string): number {
  const q = norm(query), n = norm(name);
  if (!q || !n) return 0;
  if (q === n) return 1;
  if (n.includes(q) || q.includes(n)) return 0.85 + 0.1 * (Math.min(q.length, n.length) / Math.max(q.length, n.length));
  const qt = q.split(' '), nt = n.split(' ');
  const per = qt.map((t) => Math.max(...nt.map((u) => tokenSim(t, u))));
  return (per.reduce((a, b) => a + b, 0) / per.length) * 0.95;
}

export function fuzzyFind<T>(query: string, items: T[], getName: (t: T) => string, min = 0.62): { item: T; score: number }[] {
  return items
    .map((item) => ({ item, score: nameScore(query, getName(item)) }))
    .filter((r) => r.score >= min)
    .sort((a, b) => b.score - a.score);
}
