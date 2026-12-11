'use client';

import Link from 'next/link';
import { useData } from '@/contexts/data';
import { useUI } from '@/contexts/ui';
import { AvatarView, Icon } from './ui';
import { ProfileSheet } from './Sheets';
import CommandSheet from './CommandSheet';

/** Logo, notifications and profile: shown at the top of every screen. */
export default function AppHeader() {
  const { me, model: m } = useData();
  const { openSheet } = useUI();
  return (
    <header className="apphead">
      <Link href="/" className="brandlink" aria-label="CashOrbit home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="brandimg" src="/brand/mark.png" alt="" />
        <span className="wm">Cash<b>Orbit</b></span>
      </Link>
      <span className="sp" />
      <button className="ib" onClick={() => openSheet(<CommandSheet />)} aria-label="Ask CashOrbit">
        <Icon name="spark" />
      </button>
      <Link href="/list/over" className="ib" aria-label="Overdue alerts">
        <Icon name="bell" />
        {m.overN ? <i className="bdot" /> : null}
      </Link>
      <button className="me" onClick={() => openSheet(<ProfileSheet target={null} />)} aria-label="My profile">
        <AvatarView name={me.name || 'Me'} photo={me.photo} hue={me.hue} size={40} />
      </button>
    </header>
  );
}
