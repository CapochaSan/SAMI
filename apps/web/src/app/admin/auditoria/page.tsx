import { ProtectedShell } from "../../../features/auth/ProtectedShell";
import { AuditoriaSistemaView } from "../../../features/admin/AuditoriaSistemaView";
import { RolSistema } from "../../../shared/contracts";

export default function AdminAuditoriaPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA]}
    >
      <AuditoriaSistemaView />
    </ProtectedShell>
  );
}
