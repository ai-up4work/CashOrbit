'use client';

import Link from 'next/link';
import { Icon, PageHead } from '@/components/ui';
import { useData } from '@/contexts/data';
import { dd, fmt } from '@/lib/format';

export default function Flows() {
  const { flows } = useData();
  const A = flows.filter((f) => f.status === 'closed').sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''));
  return (
    <>
      <PageHead title="Finished flows" />
      {A.length ? (
        <>
          <div className="glass list">
            {A.map((f) => (
              <Link key={f.id} href={`/flows/${f.id}`} className="li">
                <span className="dot tr"><Icon name="arch" /></span>
                <span className="m"><div className="t">{f.name}</div><div className="s">Closed {dd(f.closed_at?.slice(0, 10))} · received {fmt(f.summary?.received ?? 0)}</div></span>
                <span className="a">{fmt(f.summary?.left ?? 0)}</span>
              </Link>
            ))}
          </div>
          <div className="muted" style={{ marginTop: 8 }}>Tap one to replay its whole flow.</div>
        </>
      ) : (
        <div className="muted">None yet. Use Finish flow when an income is fully used up.</div>
      )}
    </>
  );
}
