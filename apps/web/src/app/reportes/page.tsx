import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { ReportesView } from "../../features/reportes/ReportesView";
import { RolSistema } from "../../shared/contracts";

export default function ReportesPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <ReportesView />
    </ProtectedShell>
  );
}
