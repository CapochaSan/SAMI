import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "../features/auth/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAMI · Iglesia Río de Vida (Río II)",
  description:
    "Software de Administración de Miembros para Iglesias — Portal Pastoral de Iglesia Río de Vida (Río II)"
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-[#F8FAFC] text-base text-[#0F172A] antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
