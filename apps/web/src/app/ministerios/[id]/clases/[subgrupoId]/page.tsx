"use client";

import { useParams } from "next/navigation";
import { ProtectedShell } from "../../../../../features/auth/ProtectedShell";
import { DetalleSubgrupoView } from "../../../../../features/ministerios/DetalleSubgrupoView";
import { RolSistema } from "../../../../../shared/contracts";

export default function DetalleSubgrupoPage() {
  const params = useParams<{ id: string; subgrupoId: string }>();
  const ministerioId = typeof params?.id === "string" ? params.id : "";
  const subgrupoId =
    typeof params?.subgrupoId === "string" ? params.subgrupoId : "";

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
      <DetalleSubgrupoView
        ministerioId={ministerioId}
        subgrupoId={subgrupoId}
      />
    </ProtectedShell>
  );
}
