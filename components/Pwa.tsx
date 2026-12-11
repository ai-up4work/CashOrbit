'use client';

import { useEffect, useState } from 'react';
import { Icon } from './ui';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function OfflineBanner() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const u = () => setOff(!navigator.onLine);
    u();
    window.addEventListener('online', u);
    window.addEventListener('offline', u);
    return () => {
      window.removeEventListener('online', u);
      window.removeEventListener('offline', u);
    };
  }, []);
  return off ? <div className="offline">You are offline. Changes will not save until you reconnect.</div> : null;
}

/** "Install CashOrbit" prompt: native on Android/desktop, instructions on iPhone. */
export function InstallBanner() {
  const [ev, setEv] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    let dismissed = false;
    try { dismissed = localStorage.getItem('co-install-dismissed') === '1'; } catch {}
    if (standalone || dismissed) return;
    const onBip = (e: Event) => { e.preventDefault(); setEv(e as BIPEvent); setHidden(false); };
    window.addEventListener('beforeinstallprompt', onBip);
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) { setIos(true); setHidden(false); }
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);
  if (hidden) return null;
  const close = () => { setHidden(true); try { localStorage.setItem('co-install-dismissed', '1'); } catch {} };
  return (
    <div className="glass install">
      <Icon name="down" />
      <span className="m">
        <b>Install CashOrbit</b>
        <div className="muted">{ios ? 'Tap Share, then Add to Home Screen.' : 'Add it to your home screen for a full-screen app.'}</div>
      </span>
      {ev && <button className="btn w sm" onClick={async () => { await ev.prompt(); await ev.userChoice; setHidden(true); }}>Install</button>}
      <button className="ib sm" onClick={close} aria-label="Dismiss"><Icon name="plus" className="x" /></button>
    </div>
  );
}
