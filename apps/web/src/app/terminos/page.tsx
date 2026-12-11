import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Términos y Condiciones",
  description:
    "Términos y condiciones de uso del portal pastoral SAMI · Iglesia Río de Vida (Río II)."
};

export default function TerminosPage() {
  return (
    <main className="min-h-screen bg-[#F7F5F0] px-4 py-10 text-[#1C1B18] dark:bg-[#141514] dark:text-[#F3F2EE]">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac sm:p-10 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <header className="border-b border-[#EFECE6] pb-5 dark:border-[#2B2E2C]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#005A70] dark:text-[#67C6D4]">
            SAMI · Iglesia Río de Vida (Río II)
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight">
            Términos y Condiciones de Uso
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Última actualización: diciembre de 2026
          </p>
        </header>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            1. Objeto y alcance
          </h2>
          <p>
            El presente documento regula el acceso y uso de la plataforma{" "}
            <strong>SAMI</strong>, dispuesta por Iglesia Río de Vida (Río II)
            para la organización pastoral, registro de visitantes y miembros,
            coordinación de ministerios, agenda congregacional y estadísticas.
          </p>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            2. Cuentas de usuario y confidencialidad
          </h2>
          <ul className="list-disc space-y-1.5 pl-6">
            <li>
              Las credenciales de ingreso son personales e intransferibles. Cada
              usuario es responsable de custodiar su contraseña y cerrar sesión
              en dispositivos compartidos.
            </li>
            <li>
              El acceso a los datos reales de la congregación requiere una
              invitación o autorización emitida por un Pastor o Administrador.
            </li>
            <li>
              Quienes accedan a información personal o a notas pastorales
              confidenciales (RN-06) asumen el compromiso estricto de reserva,
              respeto y cuidado pastoral, prohibiéndose la difusión externa o
              captura no autorizada de datos sensibles.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            3. Uso adecuado de la plataforma
          </h2>
          <p>
            Los usuarios se comprometen a utilizar el sistema únicamente para
            las tareas ministeriales asignadas, evitar la carga de archivos no
            autorizados y notificar de inmediato a la administración ante
            cualquier sospecha de acceso indebido o error en los registros.
          </p>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            4. Disponibilidad y modificaciones
          </h2>
          <p>
            La administración podrá actualizar funcionalidades, permisos y
            presentes términos para mejorar el servicio y la seguridad de la
            información congregacional. El uso continuado de SAMI implica la
            aceptación de la versión vigente.
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-5 text-sm dark:border-[#2B2E2C]">
          <Link
            href="/login"
            className="inline-flex min-h-[42px] items-center rounded-xl bg-[#005A70] px-4 font-semibold text-white transition hover:bg-[#004657]"
          >
            Volver al portal SAMI
          </Link>
          <Link
            href="/privacidad"
            className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            Ver Política de Privacidad
          </Link>
        </footer>
      </article>
    </main>
  );
}
