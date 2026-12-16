import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { ConfiguracionView } from "../../features/configuracion/ConfiguracionView";

export default function ConfiguracionPage() {
  
  return (
    <ProtectedShell>
      <ConfiguracionView />
    </ProtectedShell>
    
  );
}
