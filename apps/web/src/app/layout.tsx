import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { AuthProvider } from "../features/auth/AuthContext";
import { PersistentAppChrome } from "../features/auth/ProtectedShell";
import { DemoModeProvider } from "../features/demo/DemoModeContext";
import { PwaProvider } from "../shared/pwa/PwaProvider";
import { ThemeProvider } from "../shared/theme/ThemeProvider";
import { CookieNoticeBanner } from "../shared/ui/CookieNoticeBanner";
import { MobileHeaderProvider } from "../shared/ui/MobileHeaderContext";
import { TopProgressBar } from "../shared/ui/TopProgressBar";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap"
});

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://sami.iglesiariodevida.org";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "SAMI · Iglesia Río de Vida (Río II)",
    template: "%s · SAMI · Iglesia Río de Vida"
  },
  description:
    "Software de Administración de Miembros para Iglesias (SAMI) de Iglesia Río de Vida (Río II): directorio congregacional, familias, ministerios, agenda, reportes y acompañamiento pastoral.",
  keywords: [
    "SAMI",
    "Iglesia Río de Vida",
    "Río Segundo",
    "gestión de iglesias",
    "administración de miembros",
    "ministerios",
    "acompañamiento pastoral"
  ],
  applicationName: "SAMI · Iglesia Río de Vida",
  openGraph: {
    type: "website",
    locale: "es_AR",
    url: APP_URL,
    siteName: "SAMI · Iglesia Río de Vida (Río II)",
    title: "SAMI · Iglesia Río de Vida (Río II)",
    description:
      "Portal pastoral de Iglesia Río de Vida (Río II) para acompañar personas, familias y ministerios con orden y cuidado."
  },
  robots: {
    index: true,
    follow: true
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SAMI"
  },
  other: {
    "mobile-web-app-capable": "yes"
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/icons/icon-192x192.png", sizes: "192x192" }]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#141514" }
  ]
};

const ANTI_FOUC_THEME_SCRIPT = `
(function() {
  try {
    var stored = window.localStorage.getItem('sami_theme_v1');
    var map = { light: 'clasico', dark: 'oscuro', atardecer: 'personalizado' };
    var valid = ['clasico', 'turquesa', 'monocromo', 'oscuro', 'petroleo_noche', 'personalizado', 'navidad'];
    var theme = map[stored] || (valid.indexOf(stored) >= 0 ? stored : 'clasico');
    var bgMap = {
      clasico: '#F7F5F0',
      turquesa: '#F1F7F7',
      monocromo: '#F5F5F4',
      navidad: '#FAF7F2',
      oscuro: '#141514',
      petroleo_noche: '#0B1A1F'
    };
    var baseBgMap = {
      marfil: '#F7F5F0',
      blanco: '#FAFAFA',
      arena: '#FAF6F0',
      menta: '#F1F7F5',
      oscuro: '#141514'
    };
    var isDark = (theme === 'oscuro' || theme === 'petroleo_noche');
    var bgHex = bgMap[theme] || '#F7F5F0';
    if (theme === 'personalizado') {
      var rawC = window.localStorage.getItem('sami_custom_theme_v1');
      if (rawC) {
        var c = JSON.parse(rawC);
        if (c && c.basePreset === 'oscuro') isDark = true;
        if (c && typeof c.customBg === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c.customBg)) {
          bgHex = c.customBg;
        } else if (c && c.basePreset && baseBgMap[c.basePreset]) {
          bgHex = baseBgMap[c.basePreset];
        }
      }
    }
    var root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = isDark ? 'dark' : 'light';
    root.style.backgroundColor = bgHex;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length > 0) {
      for (var i = 0; i < metas.length; i++) {
        if (i === 0) {
          metas[i].removeAttribute('media');
          metas[i].setAttribute('content', bgHex);
        } else {
          metas[i].parentNode.removeChild(metas[i]);
        }
      }
    } else {
      var m = document.createElement('meta');
      m.setAttribute('name', 'theme-color');
      m.setAttribute('content', bgHex);
      document.head.appendChild(m);
    }
    var statusMetas = document.querySelectorAll('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (statusMetas.length > 0) {
      for (var j = 0; j < statusMetas.length; j++) {
        if (j === 0) {
          statusMetas[j].setAttribute('content', isDark ? 'black-translucent' : 'default');
        } else {
          statusMetas[j].parentNode.removeChild(statusMetas[j]);
        }
      }
    } else {
      var statusMeta = document.createElement('meta');
      statusMeta.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
      statusMeta.setAttribute('content', isDark ? 'black-translucent' : 'default');
      document.head.appendChild(statusMeta);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={plusJakartaSans.variable}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: ANTI_FOUC_THEME_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-[var(--background)] font-sans text-base text-[var(--foreground)] antialiased">
        <TopProgressBar />
        <PwaProvider>
          <AuthProvider>
            <ThemeProvider>
              <DemoModeProvider>
                <MobileHeaderProvider>
                  <PersistentAppChrome>{children}</PersistentAppChrome>
                </MobileHeaderProvider>
              </DemoModeProvider>
              <CookieNoticeBanner />
            </ThemeProvider>
          </AuthProvider>
        </PwaProvider>
      </body>
    </html>
  );
}
