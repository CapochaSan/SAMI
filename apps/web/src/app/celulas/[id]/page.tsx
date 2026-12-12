import { ProtectedShell } from "../../../features/auth/ProtectedShell";
import { DetalleCelulaView } from "../../../features/celulas/DetalleCelulaView";
import { RolSistema } from "../../../shared/contracts";

export default function DetalleCelulaPage({
  params
}: {
  params: { id: string };
}) {
  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <DetalleCelulaView celulaId={params.id} />
    </ProtectedShell>
  );
}
