import { Suspense } from "react";
import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { DirectorioPersonasView } from "../../features/personas/DirectorioPersonasView";
import { RolSistema } from "../../shared/contracts";

export default function PersonasPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-600">
            Cargando directorio...
          </div>
        }
      >
        <DirectorioPersonasView />
      </Suspense>
    </ProtectedShell>
  );
}
