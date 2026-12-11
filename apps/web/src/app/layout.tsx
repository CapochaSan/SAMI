import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { AuthProvider } from "../features/auth/AuthContext";
import { DemoModeProvider } from "../features/demo/DemoModeContext";
import { PwaProvider } from "../shared/pwa/PwaProvider";
import { ThemeProvider } from "../shared/theme/ThemeProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap"
});

export const metadata: Metadata = {
  title: "SAMI · Iglesia Río de Vida (Río II)",
  description:
    "Software de Administración de Miembros para Iglesias — Portal Pastoral de Iglesia Río de Vida (Río II)",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SAMI"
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
        <ThemeProvider>
          <PwaProvider>
            <AuthProvider>
              <DemoModeProvider>{children}</DemoModeProvider>
            </AuthProvider>
          </PwaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
