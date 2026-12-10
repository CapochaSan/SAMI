import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { ConsejeriaView } from "../../features/consejeria/ConsejeriaView";

export default function ConsejeriaPage() {
  return (
    <ProtectedShell>
      <ConsejeriaView />
    </ProtectedShell>
  );
}
