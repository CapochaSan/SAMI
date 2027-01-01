import { Suspense } from "react";
import { ProtectedShell } from "../../../../features/auth/ProtectedShell";
import { CancionEditorPageView } from "../../../../features/cancionero/CancionEditorPageView";
import { RolSistema } from "../../../../shared/contracts";

export default function EditarCancionPage({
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
      <Suspense fallback={null}>
        <CancionEditorPageView cancionId={decodeURIComponent(params.id)} />
      </Suspense>
    </ProtectedShell>
  );
}
