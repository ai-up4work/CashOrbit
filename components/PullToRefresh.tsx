'use client';

import { useEffect, useRef } from 'react';
import { useData } from '@/contexts/data';
import { useUI } from '@/contexts/ui';

const TRIGGER = 80;

/** Pull down from the top of any screen to reload everything from the database. */
export default function PullToRefresh() {
  const { refresh } = useData();
  const { toast } = useUI();
  const el = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const run = useRef(refresh);
  run.current = refresh;

  useEffect(() => {
    const scr = document.getElementById('scr');
    const ind = el.current;
    if (!scr || !ind) return;
    let y0 = 0;
    let dy = 0;
    let on = false;

    const place = (d: number, spin = false) => {
      ind.style.opacity = String(Math.min(1, d / 50));
      ind.style.transform = `translateY(${Math.min(d, 110) - 50 + 14}px)`;
      ind.firstElementChild?.setAttribute('style', `transform:rotate(${d * 3}deg)`);
      ind.classList.toggle('spin', spin);
    };
    const reset = () => {
      ind.classList.add('snap');
      ind.style.opacity = '0';
      ind.style.transform = 'translateY(-50px)';
      ind.classList.remove('spin');
      setTimeout(() => ind.classList.remove('snap'), 320);
    };
    const start = (e: TouchEvent) => {
      if (busy.current || scr.scrollTop > 0 || document.getElementById('modal')?.classList.contains('on')) return;
      y0 = e.touches[0].clientY;
      dy = 0;
      on = true;
      ind.classList.remove('snap');
    };
    const move = (e: TouchEvent) => {
      if (!on) return;
      dy = (e.touches[0].clientY - y0) * 0.5;
      if (dy <= 0 || scr.scrollTop > 0) { dy = 0; place(0); return; }
      place(dy);
    };
    const end = async () => {
      if (!on) return;
      on = false;
      if (dy >= TRIGGER / 2 && !busy.current) {
        busy.current = true;
        ind.classList.add('snap');
        place(TRIGGER / 2 + 8, true);
        const ok = await run.current();
        busy.current = false;
        reset();
        toast(ok ? 'Up to date' : 'Could not refresh');
      } else reset();
      dy = 0;
    };
    scr.addEventListener('touchstart', start, { passive: true });
    scr.addEventListener('touchmove', move, { passive: true });
    scr.addEventListener('touchend', end);
    scr.addEventListener('touchcancel', end);
    return () => {
      scr.removeEventListener('touchstart', start);
      scr.removeEventListener('touchmove', move);
      scr.removeEventListener('touchend', end);
      scr.removeEventListener('touchcancel', end);
    };
  }, [toast]);

  return (
    <div className="ptr" ref={el} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v5h-5" /></svg>
    </div>
  );
}
