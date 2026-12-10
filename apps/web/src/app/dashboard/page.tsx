import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { DashboardView } from "../../features/dashboard/DashboardView";
import { RolSistema } from "../../shared/contracts";

export default function DashboardPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <DashboardView />
    </ProtectedShell>
  );
}
