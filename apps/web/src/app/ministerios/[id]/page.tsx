"use client";

import { useParams } from "next/navigation";
import { ProtectedShell } from "../../../features/auth/ProtectedShell";
import { DetalleMinisterioView } from "../../../features/ministerios/DetalleMinisterioView";
import { RolSistema } from "../../../shared/contracts";

export default function DetalleMinisterioPage() {
  const params = useParams<{ id: string }>();
  const ministerioId = typeof params?.id === "string" ? params.id : "";

  return (
    <ProtectedShell
      rolesPermitidos={[
        RolSistema.ADMIN_PASTOR,
        RolSistema.LIDER_MINISTERIO,
        RolSistema.SERVIDOR
      ]}
    >
      <DetalleMinisterioView ministerioId={ministerioId} />
    </ProtectedShell>
  );
}
