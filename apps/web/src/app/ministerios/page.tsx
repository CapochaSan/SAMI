import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { MinisteriosView } from "../../features/ministerios/MinisteriosView";
import { RolSistema } from "../../shared/contracts";

export default function MinisteriosPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <MinisteriosView />
    </ProtectedShell>
  );
}
