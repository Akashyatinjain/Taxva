import './globals.css';
import type { Metadata } from 'next';
import { Inter, Manrope, Noto_Sans_Devanagari } from 'next/font/google';
import { BRAND_NAME } from '@/lib/brand';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-manrope',
  display: 'swap',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['500', '600', '700'],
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
    <html lang="en" className={`${inter.variable} ${manrope.variable} ${notoDevanagari.variable}`}>
      <body className="min-h-screen bg-white font-sans text-[#092645] antialiased">
        {children}
      </body>
    </html>
  );
}
