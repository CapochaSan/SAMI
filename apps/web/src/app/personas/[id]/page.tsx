import { ProtectedShell } from "../../../features/auth/ProtectedShell";
import { FichaPersonaView } from "../../../features/personas/FichaPersonaView";
import { RolSistema } from "../../../shared/contracts";

export default function PersonaDetallePage({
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
      <FichaPersonaView personaId={params.id} />
    </ProtectedShell>
  );
}
