import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginView } from "../../features/auth/LoginView";

export const metadata: Metadata = {
  title: "Iniciar Sesión",
  description:
    "Ingresá al portal pastoral SAMI de Iglesia Río de Vida (Río II) con tu correo o cuenta de Google."
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F9F7F3] p-6 text-lg font-semibold text-[#57534E] dark:bg-[#141615] dark:text-stone-300">
          Cargando inicio de sesión...
        </div>
      }
    >
      <LoginView />
    </Suspense>
  );
}
