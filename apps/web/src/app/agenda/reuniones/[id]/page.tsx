import { DetalleReunionTurnosView } from "../../../../features/agenda/DetalleReunionTurnosView";
import { ProtectedShell } from "../../../../features/auth/ProtectedShell";
import { RolSistema } from "../../../../shared/contracts";

export default function DetalleReunionPage({
  params
}: {
  params: { id: string };
}) {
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
      <DetalleReunionTurnosView mode="reunion" reunionId={params.id} />
    </ProtectedShell>
  );
}
