import { EstadoPersonaSchema } from "@sami/contracts";

export default function HomePage() {
  const etapas = EstadoPersonaSchema.options;

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          SAMI
        </h1>
        <p className="text-lg text-slate-600">
          Software de Administración de Miembros para Iglesias
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-800">
          Estructura inicial activa (Fase 1)
        </h2>
        <p className="mt-2 text-base text-slate-600">
          Ciclo de vida configurado con {etapas.length} estados de seguimiento
          pastoral.
        </p>
      </section>
    </main>
  );
}
