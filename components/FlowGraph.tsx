'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { cut, fmt, hueOf, ini, rs } from '@/lib/format';
import { desc, type DTx, type Model } from '@/lib/model';
import type { Person } from '@/types';

export type Filter = 'all' | 'in' | 'out' | 'borrow';
const GROUP: Record<string, Filter | 'all'> = { income: 'in', return: 'in', out: 'out', borrow: 'borrow', repay: 'borrow', transfer: 'all' };

interface N {
  id: string;
  type: 'acc' | 'ext' | 'src' | 'party' | 'spent';
  row: 'T' | 'C' | 'B';
  label: string;
  sub: string;
  href: string;
  over?: boolean;
  person?: Person;
  x: number;
  y: number;
}
interface L {
  i: number;
  x: DTx;
  from: string;
  to: string;
  fs?: 'T' | 'B';
  ts?: 'T' | 'B';
  fd?: number;
  td?: number;
}

export default function FlowGraph({ m, filter, people }: { m: Model; filter: Filter; people: Person[] }) {
  const router = useRouter();
  const [reduce, setReduce] = useState(false);
  useEffect(() => setReduce(window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);

  const g = useMemo(() => {
    const pmap = new Map(people.map((p) => [p.id, p]));
    const cashId = m.accounts[0]?.id ?? '';
    const endsOf = (x: DTx): [string, string] => {
      const A = 'a:' + (x.account_id ?? cashId);
      const P = 'p:' + x.pid;
      switch (x.kind) {
        case 'income':
          return ['src:' + x.pid, A];
        case 'out':
          return [A, x.cat === 'Spent' ? 'x:spent' : P];
        case 'return':
          return [P, A];
        case 'borrow':
          return [P, x.account_id ? A : 'x:ext'];
        case 'repay':
          return [x.account_id ? A : 'x:ext', P];
        default:
          return [A, 'a:' + (x.account2_id ?? cashId)];
      }
    };
    const lines: L[] = m.tx.map((x, i) => {
      const [from, to] = endsOf(x);
      return { i, x, from, to };
    });
    const used = new Set<string>();
    lines.forEach((l) => (used.add(l.from), used.add(l.to)));

    const N: Record<string, N> = {};
    const mk = (n: Omit<N, 'x' | 'y'>) => (N[n.id] = { ...n, x: 0, y: 0 });
    m.accounts.forEach((a) => mk({ id: 'a:' + a.id, type: 'acc', row: 'C', label: a.name, sub: rs(m.bal[a.id]), href: '/account/' + a.id }));
    if (used.has('x:ext')) mk({ id: 'x:ext', type: 'ext', row: 'C', label: 'Not in an account', sub: 'paid directly', href: '/list/ext' });
    Object.entries(m.srcs).forEach(([pid, v]) => {
      const p = pmap.get(pid);
      mk({ id: 'src:' + pid, type: 'src', row: 'T', label: p?.name ?? '?', sub: '+' + fmt(v), href: '/person/' + pid, person: p });
    });
    Object.values(m.parties).forEach((p) => {
      const net = p.left - p.owe;
      const sub =
        p.hasOut && p.hasLoan ? (net >= 0 ? 'owes ' : 'I owe ') + fmt(Math.abs(net)) : p.hasLoan ? (p.owe > 0 ? 'I owe ' + fmt(p.owe) : 'paid') : p.left > 0 ? 'owes ' + fmt(p.left) : 'settled';
      mk({ id: 'p:' + p.id, type: 'party', row: p.hasOut ? 'B' : 'T', label: p.name, sub, href: '/person/' + p.id, over: p.over > 0 || p.overOwe > 0, person: pmap.get(p.id) });
    });
    const spent = m.tx.filter((x) => x.kind === 'out' && x.cat === 'Spent');
    if (spent.length) mk({ id: 'x:spent', type: 'spent', row: 'B', label: 'Spent', sub: fmt(spent.reduce((s, x) => s + x.amount, 0)), href: '/list/spent' });

    const rows: Record<'T' | 'C' | 'B', N[]> = { T: [], C: [], B: [] };
    Object.values(N).forEach((n) => rows[n.row].push(n));
    rows.T.sort((a, b) => (a.type === 'src' ? 0 : 1) - (b.type === 'src' ? 0 : 1));
    rows.B.sort((a, b) => (a.type === 'spent' ? 1 : 0) - (b.type === 'spent' ? 1 : 0));
    const W = Math.max(340, Math.max(rows.T.length, rows.B.length, rows.C.length) * 78);
    const Y = { T: 84, C: 268, B: 452 };
    const H = 548;
    (Object.keys(rows) as ('T' | 'C' | 'B')[]).forEach((r) => rows[r].forEach((n, i) => ((n.x = ((i + 0.5) * W) / rows[r].length), (n.y = Y[r]))));

    const box = (n: N) => n.type === 'acc' || n.type === 'ext';
    const vis = lines.filter((l) => N[l.from] && N[l.to] && (filter === 'all' || GROUP[l.x.kind] === filter || GROUP[l.x.kind] === 'all'));
    const ends: Record<string, { l: L; e: 'f' | 't'; ox: number }[]> = {};
    vis.forEach((l) => {
      (
        [
          ['f', l.from, l.to],
          ['t', l.to, l.from],
        ] as const
      ).forEach(([e, a, b]) => {
        const na = N[a];
        const nb = N[b];
        const side: 'T' | 'B' = box(na) ? (na.row === nb.row ? 'B' : nb.y < na.y ? 'T' : 'B') : na.row === 'T' ? 'B' : 'T';
        if (e === 'f') l.fs = side;
        else l.ts = side;
        (ends[a + '|' + side] ||= []).push({ l, e, ox: nb.x });
      });
    });
    Object.entries(ends).forEach(([k, arr]) => {
      arr.sort((p, q) => p.ox - q.ox || p.l.i - q.l.i);
      const nd = N[k.split('|')[0]];
      const n = arr.length;
      const span = box(nd) ? 88 : 22;
      const st = n > 1 ? Math.min(10, span / (n - 1)) : 0;
      arr.forEach((o, i) => {
        const d = (i - (n - 1) / 2) * st;
        if (o.e === 'f') o.l.fd = d;
        else o.l.td = d;
      });
    });
    const pt = (n: N, side: 'T' | 'B', dx: number): [number, number] => [n.x + dx, n.y + (side === 'B' ? 1 : -1) * (box(n) ? 27 : 21)];
    const paths = vis.map((l) => {
      const a = N[l.from];
      const b = N[l.to];
      const p1 = pt(a, l.fs ?? 'B', l.fd ?? 0);
      const p2 = pt(b, l.ts ?? 'T', l.td ?? 0);
      let d: string;
      if (box(a) && box(b) && a.row === b.row) {
        const yb = p1[1] + 56;
        d = `M${p1[0]},${p1[1]} C${p1[0]},${yb} ${p2[0]},${yb} ${p2[0]},${p2[1]}`;
      } else {
        const ym = (p1[1] + p2[1]) / 2;
        d = `M${p1[0]},${p1[1]} C${p1[0]},${ym} ${p2[0]},${ym} ${p2[0]},${p2[1]}`;
      }
      return { l, d };
    });
    return { N, W, H, paths };
  }, [m, filter, people]);

  const nodes = Object.values(g.N);
  return (
    <svg id="fg" viewBox={`0 0 ${g.W} ${g.H}`} style={{ minWidth: g.W > 400 ? g.W : 0 }} role="img" aria-label="Animated flow of money between accounts and people">
      <g>
        {g.paths.map(({ l, d }) => {
          const x = l.x;
          const col = x.over ? 'var(--over)' : x.kind === 'out' ? (x.cat === 'Spent' ? 'var(--sp)' : 'var(--out)') : x.kind === 'borrow' || x.kind === 'repay' ? 'var(--bor)' : x.kind === 'transfer' ? 'var(--tr)' : 'var(--in)';
          const lw = Math.max(2.2, Math.min(9, 1.4 + Math.sqrt(x.amount / 1000) / 5));
          const gap = Math.max(15, lw * 2.6);
          const live = x.kind === 'out' && x.cat !== 'Spent' ? x.left > 0 : x.kind === 'borrow' ? x.left > 0 : true;
          return (
            <g key={x.id}>
              <path d={d} fill="none" style={{ stroke: col }} strokeWidth={lw} opacity={live ? 0.2 : 0.1} strokeLinecap="round" />
              <path d={d} fill="none" style={{ stroke: col }} strokeWidth={lw * 0.9} strokeLinecap="round" strokeDasharray={`0.1 ${gap}`} opacity={live ? 1 : 0.3}>
                {live && !reduce && <animate attributeName="stroke-dashoffset" from="0" to={-(gap + 0.1)} dur={`${Math.max(0.9, 2.3 - x.amount / 1500000).toFixed(2)}s`} repeatCount="indefinite" />}
                {live && !reduce && x.over && <animate attributeName="opacity" values="1;.3;1" dur="1.3s" repeatCount="indefinite" />}
              </path>
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={20}
                className="hit"
                tabIndex={0}
                role="link"
                onClick={() => router.push('/tx/' + x.id)}
                onKeyDown={(e) => e.key === 'Enter' && router.push('/tx/' + x.id)}
              >
                <title>{`${rs(x.amount)} · ${desc(x, m)}`}</title>
              </path>
            </g>
          );
        })}
      </g>
      {nodes.map((n, idx) => {
        const box = n.type === 'acc' || n.type === 'ext';
        const go = () => router.push(n.href);
        const top = n.row === 'T';
        const h = hueOf(n.label, n.person?.hue);
        const photo = n.person?.photo;
        return (
          <g key={n.id} className="nd" tabIndex={0} role="link" onClick={go} onKeyDown={(e) => e.key === 'Enter' && go()}>
            {box ? (
              <>
                <rect className="c" x={n.x - 62} y={n.y - 27} width={124} height={54} rx={15} />
                <text x={n.x} y={n.y - 6} textAnchor="middle" className="fs">
                  {cut(n.label, 18)}
                </text>
                <text x={n.x} y={n.y + 15} textAnchor="middle" className="fl" style={{ fontSize: 15 }}>
                  {n.sub}
                </text>
              </>
            ) : (
              <>
                <circle className="c" cx={n.x} cy={n.y} r={20} fill={n.type === 'spent' ? '#6c6490' : `hsl(${h} 70% 55%)`} style={n.over ? { stroke: 'var(--over)', strokeWidth: 3 } : undefined} />
                {photo && n.type !== 'spent' ? (
                  <>
                    <clipPath id={`cp${idx}`}>
                      <circle cx={n.x} cy={n.y} r={19} />
                    </clipPath>
                    <image href={photo} x={n.x - 20} y={n.y - 20} width={40} height={40} clipPath={`url(#cp${idx})`} preserveAspectRatio="xMidYMid slice" />
                  </>
                ) : (
                  <text x={n.x} y={n.y + 4.5} textAnchor="middle" className="fl" style={{ fontSize: 12 }}>
                    {n.type === 'spent' ? '−' : ini(n.label)}
                  </text>
                )}
                <text x={n.x} y={n.y + (top ? -40 : 38)} textAnchor="middle" className="fl">
                  {cut(n.label, 11)}
                </text>
                <text x={n.x} y={n.y + (top ? -26 : 52)} textAnchor="middle" className="fs" style={n.over ? { fill: 'var(--over)' } : undefined}>
                  {cut(n.sub, 16)}
                </text>
              </>
            )}
            <title>{n.label + ' · ' + n.sub}</title>
          </g>
        );
      })}
      {!m.tx.length && (
        <text x={g.W / 2} y={g.H / 2 + 40} textAnchor="middle" className="fs">
          No entries yet. Tap + to start.
        </text>
      )}
    </svg>
  );
}
