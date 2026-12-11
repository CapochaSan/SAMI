import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidad",
  description:
    "Política de privacidad, resguardo de datos personales y confidencialidad pastoral (RN-06) de SAMI · Iglesia Río de Vida (Río II)."
};

export default function PrivacidadPage() {
  return (
    <main className="min-h-screen bg-[#F7F5F0] px-4 py-10 text-[#1C1B18] dark:bg-[#141514] dark:text-[#F3F2EE]">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac sm:p-10 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <header className="border-b border-[#EFECE6] pb-5 dark:border-[#2B2E2C]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#005A70] dark:text-[#67C6D4]">
            SAMI · Iglesia Río de Vida (Río II)
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight">
            Política de Privacidad
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Última actualización: diciembre de 2026
          </p>
        </header>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            1. Finalidad del tratamiento de datos
          </h2>
          <p>
            SAMI (Software de Administración de Miembros para Iglesias) es una
            herramienta interna utilizada por <strong>Iglesia Río de Vida (Río II)</strong>{" "}
            para acompañar a visitantes, miembros, familias y equipos de
            servicio ministerial. Los datos recopilados se utilizan
            exclusivamente para fines pastorales, organizativos y de
            comunicación congregacional, y nunca se venden ni ceden a terceros
            con fines comerciales.
          </p>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            2. Datos que resguardamos
          </h2>
          <ul className="list-disc space-y-1.5 pl-6">
            <li>
              <strong>Datos de contacto e identificación:</strong> nombre,
              apellido, teléfono, correo electrónico (opcional), fecha de
              nacimiento, sexo, estado civil y vínculo familiar.
            </li>
            <li>
              <strong>Participación congregacional:</strong> fechas de visita o
              bautismo (opcionales), equipos o ministerios en los que participa
              y notas operativas de bienvenida.
            </li>
            <li>
              <strong>Notas pastorales confidenciales (RN-06):</strong> se
              almacenan cifradas en reposo (AES-256-GCM) con acceso restringido
              únicamente al pastor/anciano autor y a quienes este autorice de
              manera explícita y revocable, con registro de auditoría ciega.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            3. Seguridad y control de acceso
          </h2>
          <p>
            El acceso al sistema requiere autenticación personal mediante correo
            y contraseña cifrada (bcrypt) o Google OAuth 2.0, más invitación
            expresa de un administrador de la iglesia. Cada usuario accede
            únicamente a las vistas y ministerios autorizados para su rol
            (RBAC). Las comunicaciones en producción se protegen bajo HTTPS.
          </p>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            4. Cookies y almacenamiento local
          </h2>
          <p>
            SAMI utiliza únicamente almacenamiento técnico esencial del
            navegador para mantener tu sesión iniciada y recordar tus
            preferencias personales de apariencia (tema visual y logo). No
            utilizamos cookies publicitarias ni rastreadores de terceros.
          </p>
        </section>

        <section className="space-y-3 text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
          <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            5. Derechos del titular de los datos
          </h2>
          <p>
            En cumplimiento de la Ley N.º 25.326 de Protección de Datos
            Personales de la República Argentina, cualquier persona registrada
            puede solicitar el acceso, actualización, rectificación o supresión
            de sus datos personales comunicándose con la secretaría o liderazgo
            pastoral de Iglesia Río de Vida (Río II).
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
            href="/terminos"
            className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            Ver Términos y Condiciones
          </Link>
        </footer>
      </article>
    </main>
  );
}
