import './globals.css';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { BRAND_NAME } from '@/lib/brand';

const inter = localFont({
  src: './fonts/inter-variable.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-inter',
  display: 'swap',
});

const manrope = localFont({
  src: './fonts/manrope-variable.ttf',
  weight: '600 800',
  style: 'normal',
  variable: '--font-manrope',
  display: 'swap',
});

const notoDevanagari = localFont({
  src: './fonts/noto-sans-devanagari.woff2',
  weight: '500 700',
  style: 'normal',
  variable: '--font-noto-devanagari',
  display: 'swap',
});

export const metadata: Metadata = {
  title: `${BRAND_NAME} — Tax & Compliance Services`,
  applicationName: BRAND_NAME,
  description:
    'Prepare your income tax return, import Form 16, compare old and new tax regimes, and manage compliance workflows with TAXVA.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${manrope.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen bg-white font-sans text-[#092645] antialiased">
        {children}
      </body>
    </html>
  );
}
