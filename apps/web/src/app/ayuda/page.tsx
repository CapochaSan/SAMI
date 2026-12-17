import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { ManualAyudaView } from "../../features/ayuda/ManualAyudaView";

export default function AyudaPage() {
  return (
    <ProtectedShell>
      <ManualAyudaView />
    </ProtectedShell>
  );
}
