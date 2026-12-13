import React from 'react';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'EventOps · Operasional Event Organizer',
  description:
    'Kelola divisi, panitia, volunteer, kebutuhan antar-divisi, vendor, talent, sponsor, hari H, dan pasca-event dalam satu aplikasi.',
};

export const viewport: Viewport = {
  themeColor: '#F7F7F5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="font-sans antialiased bg-bg text-text selection:bg-accent/15">{children}</body>
    </html>
  );
}
