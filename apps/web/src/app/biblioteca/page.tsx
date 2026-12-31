import { Suspense } from "react";
import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { BibliotecaPortalView } from "../../features/biblioteca/BibliotecaPortalView";
import { RolSistema } from "../../shared/contracts";

export default function BibliotecaPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.ADMIN_SISTEMA,
        RolSistema.PASTOR_ANCIANO,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <Suspense fallback={null}>
        <BibliotecaPortalView />
      </Suspense>
    </ProtectedShell>
  );
}
