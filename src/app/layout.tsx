import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';

// Self-hosted at build time by next/font: no request to Google at runtime (CSP font-src 'self').
const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', weight: ['600', '700'], display: 'swap' });

// Every page is rendered per request: the CSP nonce (src/proxy.ts) must be fresh each time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi biblioteca · qué jugar',
  description: 'Tu biblioteca de Steam y la de tu familia, con reseñas, duración y logros.',
  robots: { index: false, follow: false },
  referrer: 'strict-origin-when-cross-origin',
};

export const viewport: Viewport = { themeColor: '#0a0d14', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${grotesk.variable}`}>
      <body>
        <a href="#main" className="skip">Saltar a los resultados</a>
        {children}
      </body>
    </html>
  );
}
