import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { UsuariosInvitacionesView } from "../../features/usuarios/UsuariosInvitacionesView";
import { RolSistema } from "../../shared/contracts";

export default function UsuariosPage() {
  return (
    <ProtectedShell rolesPermitidos={[RolSistema.ADMIN_PASTOR]}>
      <UsuariosInvitacionesView />
    </ProtectedShell>
  );
}
