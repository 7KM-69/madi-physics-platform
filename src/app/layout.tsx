import type { Metadata } from "next";
import { Amiri, IBM_Plex_Sans_Arabic, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// Type system (documented in docs/design-notes.md):
// - Amiri: classic Naskh book face -> large display headings only. The editorial "soul".
// - IBM Plex Sans Arabic: humanist-geometric sans -> all UI, body, labels. Professional, engineered.
// - IBM Plex Mono: numerals, lecture sequence, durations, physics symbols. Scientific/lab register.
// Paired on a real contrast axis (Naskh display / humanist sans / mono), never two similar sans.

const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-display",
  display: "swap",
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "منصة الأستاذ خالد ماضي التعليمية",
  description:
    "محاضرات الفيزياء للأستاذ خالد ماضي — اشتراك شهري، محتوى منظّم شهراً بشهر، ومتابعة دقيقة لكل طالب.",
};

// Runs before first paint: sets the theme from the saved choice (or the OS
// preference) so there is no light-to-dark flash on load.
const themeInit = `(function(){try{var e=localStorage.getItem('theme');if(e!=='light'&&e!=='dark'){e=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}var r=document.documentElement;r.setAttribute('data-theme',e);r.style.colorScheme=e;}catch(_){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`h-full antialiased ${amiri.variable} ${plexArabic.variable} ${plexMono.variable}`}
    >
      <body
        className="min-h-full flex flex-col bg-paper text-ink font-sans"
        suppressHydrationWarning
      >
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        {children}
      </body>
    </html>
  );
}
