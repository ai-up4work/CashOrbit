'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useData } from '@/contexts/data';

/** Opens a finished flow read-only on the home screen. */
export default function OpenFlow() {
  const { id } = useParams<{ id: string }>();
  const { setViewFlow, flows } = useData();
  const router = useRouter();
  useEffect(() => {
    if (flows.some((f) => f.id === id)) setViewFlow(id);
    router.replace('/');
  }, [id, flows, setViewFlow, router]);
  return null;
}
