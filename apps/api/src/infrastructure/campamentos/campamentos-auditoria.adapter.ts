import { Inject, Injectable, Optional } from "@nestjs/common";
import { ICampamentosAuditoriaPort } from "@sami/application";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";

@Injectable()
export class CampamentosAuditoriaAdapter implements ICampamentosAuditoriaPort {
  constructor(
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoria?: AuditoriaSistemaService
  ) {}

  public async registrar(input: {
    usuarioId?: string | null;
    modulo: "CAMPAMENTOS";
    accion: string;
    entidad: string;
    entidadId?: string | null;
    resumen: string;
    snapshotAntes?: Record<string, unknown> | null;
    snapshotDespues?: Record<string, unknown> | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<void> {
    if (!this.auditoria) return;
    await this.auditoria.registrar({
      usuarioId: input.usuarioId ?? null,
      modulo: input.modulo,
      accion: input.accion,
      entidad: input.entidad,
      entidadId: input.entidadId ?? null,
      resumen: input.resumen,
      snapshotAntes: input.snapshotAntes ?? null,
      snapshotDespues: input.snapshotDespues ?? null,
      metadata: input.metadata ?? null
    });
  }
}
