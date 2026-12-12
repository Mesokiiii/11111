import type { Metadata } from 'next';
import { IBM_Plex_Mono, Onest } from 'next/font/google';
import './globals.css';

const onest = Onest({
  subsets: ['latin', 'cyrillic'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-onest',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'cyrillic'],
  weight: ['300', '400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ТвГТУ — Расписание занятий и ML-аналитика',
  description:
    'Цифровая платформа Тверского государственного технического университета: актуальное расписание групп и преподавателей, экспорт PDF / Excel / iCalendar и математическая оптимизация расписаний.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning
      className={`${onest.variable} ${ibmPlexMono.variable} dark`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='light'){var r=document.documentElement;r.setAttribute('data-theme','light');r.classList.remove('dark');r.classList.add('light');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-dvh bg-[#050303] text-white antialiased selection:bg-[#ea2845]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
