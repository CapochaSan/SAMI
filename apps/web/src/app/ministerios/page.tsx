import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { RolSistema } from "../../shared/contracts";

export default function MinisteriosPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO]}
    >
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-[#0F172A]">
          Ministerios y Equipos de Servicio
        </h1>
        <p className="mt-3 text-base text-slate-600">
          El backend REST de ministerios (RN-03) ya está disponible en{" "}
          <code className="rounded bg-slate-100 px-2 py-0.5">/api/v1/ministerios</code>.
          Esta interfaz administrativa se habilitará en el próximo Bloque 3B.
        </p>
      </div>
    </ProtectedShell>
  );
}
