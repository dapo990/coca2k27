import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { StoreProvider } from '@/components/StoreProvider';
import { Navbar } from '@/components/Navbar';
import { SourcesDrawer } from '@/components/SourcesDrawer';
import { AdminUsersDrawer } from '@/components/AdminUsersDrawer';
import { QuickViewModal } from '@/components/QuickViewModal';
import { PwaRegister } from '@/components/PwaRegister';
import { ChristmasDecor } from '@/components/ChristmasDecor';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { AuthModal } from '@/components/AuthModal';

const beVietnam = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
});

export const viewport: Viewport = {
  themeColor: '#0D0E12',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://coca2k7.vercel.app'),
  title: 'PhimGộp — Xem phim đa nguồn không quảng cáo',
  description:
    'Web app xem phim cá nhân gộp nhiều nguồn phim Việt, phát trực tiếp HLS sạch quảng cáo, chuyển nguồn mượt và tải tập phim.',
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: 'https://coca2k7.vercel.app',
    siteName: 'PhimGộp',
    title: 'PhimGộp — Xem phim đa nguồn không quảng cáo',
    description:
      'Web app xem phim cá nhân gộp nhiều nguồn phim Việt, phát trực tiếp HLS sạch quảng cáo, chuyển nguồn mượt và tải tập phim.',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'PhimGộp',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${beVietnam.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-cinema-bg font-sans text-cinema-text antialiased">
        <StoreProvider>
          <PwaRegister />
          <ChristmasDecor />
          <Navbar />
          <main className="min-h-[calc(100vh-4rem)] pb-20 lg:pb-0">{children}</main>
          <MobileBottomNav />
          <SourcesDrawer />
          <AdminUsersDrawer />
          <QuickViewModal />
          <AuthModal />
        </StoreProvider>
      </body>
    </html>
  );
}
