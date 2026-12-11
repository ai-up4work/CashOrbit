import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/styles/globals.css';
import AppShell from '@/components/AppShell';

export const metadata: Metadata = {
  title: { default: 'CashOrbit', template: '%s · CashOrbit' },
  description: 'Track income, expenses, money lent and borrowed, and your accounts.',
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/favicon.png', sizes: '32x32' }, { url: '/icon-192.png', sizes: '192x192' }], apple: '/apple-touch-icon.png' },
  other: { 'mobile-web-app-capable': 'yes' },
  appleWebApp: { capable: true, title: 'CashOrbit', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: '#0a1530', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
