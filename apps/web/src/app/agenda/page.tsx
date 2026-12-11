import { AgendaWorkspace } from "../../features/agenda/AgendaWorkspace";
import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { RolSistema } from "../../shared/contracts";

export default function AgendaPage() {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <AgendaWorkspace />
    </ProtectedShell>
  );
}
