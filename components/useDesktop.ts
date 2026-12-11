'use client';

import { useEffect, useState } from 'react';

/** True on wide screens (the web layout). False on first render so the server and phone markup match. */
export function useDesktop(min = 900) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const q = window.matchMedia(`(min-width:${min}px)`);
    const f = () => setOn(q.matches);
    f();
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, [min]);
  return on;
}
