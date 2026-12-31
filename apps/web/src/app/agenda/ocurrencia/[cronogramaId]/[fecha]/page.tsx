import { DetalleReunionTurnosView } from "../../../../../features/agenda/DetalleReunionTurnosView";
import { ProtectedShell } from "../../../../../features/auth/ProtectedShell";
import { RolSistema } from "../../../../../shared/contracts";

export default function DetalleOcurrenciaPage({
  params
}: {
  params: { cronogramaId: string; fecha: string };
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
      <DetalleReunionTurnosView
        mode="ocurrencia"
        cronogramaId={params.cronogramaId}
        fecha={params.fecha}
      />
    </ProtectedShell>
  );
}
