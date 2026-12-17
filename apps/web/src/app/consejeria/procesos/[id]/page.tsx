import { ProtectedShell } from "../../../../features/auth/ProtectedShell";
import { ProcesoPastoralDetalleView } from "../../../../features/consejeria/ProcesoPastoralDetalleView";

export default function ProcesoPastoralDetallePage({
  params
}: {
  params: { id: string };
}) {
  return (
    <ProtectedShell>
      <ProcesoPastoralDetalleView procesoId={params.id} />
    </ProtectedShell>
  );
}
