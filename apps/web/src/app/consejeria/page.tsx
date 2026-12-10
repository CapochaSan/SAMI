import { ProtectedShell } from "../../features/auth/ProtectedShell";
import { RolSistema } from "../../shared/contracts";

export default function ConsejeriaPage() {
  return (
    <ProtectedShell rolesPermitidos={[RolSistema.ADMIN_PASTOR]}>
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-[#0F172A]">
          Bóveda de Consejería Confidencial (RN-06)
        </h1>
        <p className="mt-3 text-base text-slate-600">
          La bóveda cifrada AES-256-GCM y su ACL individual revocable ya operan
          en{" "}
          <code className="rounded bg-slate-100 px-2 py-0.5">
            /api/v1/notas-confidenciales
          </code>
          . Su pantalla dedicada para pastores y ancianos se entregará en el
          Bloque 3B.
        </p>
      </div>
    </ProtectedShell>
  );
}
