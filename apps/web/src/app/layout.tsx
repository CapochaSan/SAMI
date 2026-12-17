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
    { media: "(prefers-color-scheme: light)", color: "#005A70" },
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
    document.documentElement.dataset.theme = theme;
    var isDark = (theme === 'oscuro' || theme === 'petroleo_noche');
    if (theme === 'personalizado') {
      var rawC = window.localStorage.getItem('sami_custom_theme_v1');
      if (rawC) {
        var c = JSON.parse(rawC);
        if (c && c.basePreset === 'oscuro') isDark = true;
      }
    }
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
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
      <body className="min-h-screen bg-[#F7F5F0] font-sans text-base text-[#1C1B18] antialiased dark:bg-[#141514] dark:text-[#F3F2EE]">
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
