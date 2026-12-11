'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { DataProvider, useData } from '@/contexts/data';
import { ModalHost, UIProvider } from '@/contexts/ui';
import { Icon } from './ui';
import { InstallBanner, OfflineBanner } from './Pwa';
import AuthScreen from './AuthScreen';
import AppHeader from './AppHeader';
import CommandSheet from './CommandSheet';
import AiFab from './AiFab';
import { useDesktop } from './useDesktop';
import PullToRefresh from './PullToRefresh';

function Tabs() {
  const path = usePathname();
  const { readOnly } = useData();
  const desk = useDesktop();
  const on = (p: string) => (p === '/' ? path === '/' : path === p);
  const T = ({ href, icon, label }: { href: string; icon: string; label: string }) => (
    <Link href={href} className={'tab ' + (on(href) ? 'on' : '')} aria-label={label}>
      <Icon name={icon} />
    </Link>
  );
  return (
    <nav id="tabs" aria-label="Main">
      <T href="/" icon="home" label={desk ? 'Dashboard' : 'Home'} />
      {!desk && <T href="/flow" icon="flow" label="Flow" />}
      {readOnly ? <span /> : (
        <Link href="/new" className="plus" aria-label="Add entry">
          <Icon name="plus" />
        </Link>
      )}
      {!desk && <T href="/people" icon="people" label="People" />}
      {!desk && <T href="/accounts" icon="wallet" label="Accounts" />}
    </nav>
  );
}

function Inner({ children }: { children: ReactNode }) {
  const { status } = useData();
  const path = usePathname();
  const router = useRouter();
  const desk = useDesktop();
  // On the web layout Flow, People and Accounts live on the dashboard, so those screens just go there.
  useEffect(() => {
    if (desk && ['/flow', '/people', '/accounts'].includes(path)) router.replace('/');
  }, [desk, path, router]);
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useEffect(() => {
    document.getElementById('scr')?.scrollTo(0, 0);
  }, [path]);
  return (
    <div id="stage">
      <div id="phone" data-route={path} className={status === 'ready' ? '' : 'lightmode'}>
        <OfflineBanner />
        <div id="scr" tabIndex={-1}>
          {status === 'loading' ? <div className="splash"><div className="orbitbox"><span className="glow" /><span className="ring" />{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/mark.png" alt="CashOrbit" /></div><div className="wm2">Cash<b>Orbit</b></div><div className="bar"><i /></div></div> : status === 'signedout' ? <AuthScreen /> : (<><AppHeader />{children}</>)}
        </div>
        {status === 'ready' && <CommandSheet />}
        {status === 'ready' && path !== '/new' && <AiFab />}
        {status === 'ready' && <PullToRefresh />}
        {status === 'ready' && <InstallBanner />}
        {status === 'ready' && path !== '/new' && <Tabs />}
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <UIProvider>
      <DataProvider>
        <Inner>{children}</Inner>
        <ModalHost />
      </DataProvider>
    </UIProvider>
  );
}
