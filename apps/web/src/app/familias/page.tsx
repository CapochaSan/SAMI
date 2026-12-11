import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { FamiliasView } from "../../features/familias/FamiliasView";
import { RolSistema } from "../../shared/contracts";

export default function FamiliasPage() {
  return (
    <ProtectedShell rolesPermitidos={[RolSistema.ADMIN_PASTOR]}>
      <FamiliasView />
    </ProtectedShell>
  );
}
