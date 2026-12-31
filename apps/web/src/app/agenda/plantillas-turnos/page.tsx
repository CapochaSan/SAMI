import { PlantillasTurnosView } from "../../../features/agenda/PlantillasTurnosView";
import { ProtectedShell } from "../../../features/auth/ProtectedShell";
import { RolSistema } from "../../../shared/contracts";

export default function PlantillasTurnosPage() {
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
      <PlantillasTurnosView />
    </ProtectedShell>
  );
}
