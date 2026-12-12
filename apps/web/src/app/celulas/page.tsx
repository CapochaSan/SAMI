import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { CelulasView } from "../../features/celulas/CelulasView";
import { RolSistema } from "../../shared/contracts";

export default function CelulasPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <CelulasView />
    </ProtectedShell>
  );
}
