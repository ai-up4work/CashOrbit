'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CSSProperties, ReactNode } from 'react';
import { cut, ds, fmt, hueOf, ini } from '@/lib/format';
import { desc, isPlus, type DTx, type Model } from '@/lib/model';
import type { Person } from '@/types';

const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  flow: 'M7 6c6 0 5 6 10 6M7 18c6 0 5-6 10-6',
  plus: 'M12 5v14M5 12h14',
  people: 'M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M17 14c2.6 0 4.5 2 4.5 5',
  wallet: 'M3 10h18M16 14.5h2',
  back: 'M15 5l-7 7 7 7',
  up: 'M7 17L17 7M9 7h8v8',
  down: 'M17 7L7 17M15 17H7V9',
  swap: 'M7 7h12l-3-3M17 17H5l3 3',
  check: 'M5 12.5l4.5 4.5L19 7',
  send: 'M21 3L3 10.5l7 2.5 2.5 7z',
  arch: 'M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4',
  flag: 'M5 21V4M5 5h11l-2 4 2 4H5',
  in: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  lend: 'M12 20V8M7 13l5-5 5 5M5 4h14',
  borrow: 'M12 8v8M9 12h6',
  ret: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9',
  repay: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
};

export function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg className={'ic ' + (className ?? '')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'flow' && (
        <>
          <circle cx="5" cy="6" r="2" />
          <circle cx="5" cy="18" r="2" />
          <circle cx="19" cy="12" r="2" />
        </>
      )}
      {name === 'people' && (
        <>
          <circle cx="9" cy="8" r="3.2" />
          <circle cx="17" cy="9" r="2.4" />
        </>
      )}
      {name === 'wallet' && <rect x="3" y="6" width="18" height="13" rx="3" />}
      {name === 'arch' && <rect x="3" y="4" width="18" height="5" rx="1.5" />}
      {name === 'borrow' && <circle cx="12" cy="12" r="8" />}
      {name === 'sliders' && (
        <>
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </>
      )}
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

export function AvatarView({ name, photo, hue, size = 40, style }: { name: string; photo?: string | null; hue?: number | null; size?: number; style?: CSSProperties }) {
  const h = hueOf(name, hue);
  const base: CSSProperties = { width: size, height: size, fontSize: Math.round(size * 0.36), ...style };
  if (photo) return <span className="av" style={{ ...base, backgroundImage: `url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />;
  return (
    <span className="av" style={{ ...base, background: `linear-gradient(135deg,hsl(${h} 72% 64%),hsl(${(h + 40) % 360} 70% 46%))` }}>
      {ini(name)}
    </span>
  );
}

export function PersonAvatar({ person, name, size }: { person?: Person; name?: string; size?: number }) {
  return <AvatarView name={person?.name ?? name ?? '?'} photo={person?.photo} hue={person?.hue} size={size} />;
}

const SEG_COLS = ['#35d5c6', '#5fe0a8', '#9be58a', '#d9d98a', '#f0c58a'];
export function SegBar({ frac, thin, n = 18 }: { frac: number; thin?: boolean; n?: number }) {
  const f = Math.max(0, Math.min(1, isFinite(frac) ? frac : 0));
  const k = Math.round(f * n);
  return (
    <div className={'seg ' + (thin ? 'thin' : '')}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={i < k ? { background: SEG_COLS[Math.min(4, Math.floor((i / Math.max(1, k)) * 5))] } : undefined} />
      ))}
    </div>
  );
}

export function Pill({ st }: { st: string }) {
  if (!st) return null;
  return <span className={'pill ' + st.split(' ')[0]}>{st}</span>;
}

const dotCls = (x: DTx) => (x.kind === 'income' || x.kind === 'return' ? 'in' : x.kind === 'out' ? 'out' : x.kind === 'transfer' ? 'tr' : 'bor');
const dotIc = (x: DTx) => (x.kind === 'income' || x.kind === 'return' || x.kind === 'borrow' ? 'down' : x.kind === 'transfer' ? 'swap' : 'up');

export function TxRow({ x, m }: { x: DTx; m: Model }) {
  return (
    <Link href={`/tx/${x.id}`} className="li">
      <span className={'dot ' + dotCls(x)}>
        <Icon name={dotIc(x)} />
      </span>
      <span className="m">
        <div className="t">{desc(x, m)}</div>
        <div className="s">
          {ds(x.tx_date)} · {x.account_id ? m.aname(x.account_id) : x.kind === 'transfer' ? '' : 'No account'}
          {x.st && x.kind !== 'income' ? ' · ' + x.st : ''}
        </div>
      </span>
      <span className="a" style={{ color: x.kind === 'transfer' ? 'var(--tr)' : isPlus(x) ? 'var(--in)' : '#fff' }}>
        {x.kind === 'transfer' ? '' : isPlus(x) ? '+ ' : '− '}
        {fmt(x.amount)}
      </span>
    </Link>
  );
}

export function TxList({ items, m, empty = 'Nothing here.' }: { items: DTx[]; m: Model; empty?: string }) {
  return <div className="glass list">{items.length ? items.map((x) => <TxRow key={x.id} x={x} m={m} />) : <div className="muted" style={{ padding: '14px 0' }}>{empty}</div>}</div>;
}

export function PageHead({ title, right }: { title: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <div className="back">
      <button onClick={() => router.back()} aria-label="Back">
        <Icon name="back" />
      </button>
      <h1 style={{ flex: 1 }}>{title}</h1>
      {right}
    </div>
  );
}

export const short = (s: string, n: number) => cut(s, n);
