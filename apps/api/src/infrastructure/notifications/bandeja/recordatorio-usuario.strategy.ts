import { RolSistema } from "@sami/contracts";

export interface ContextoRecordatorioUsuario {
  usuarioId: string;
  iglesiaId: string;
  personaId: string | null;
  rol: RolSistema;
  ahora: Date;
  /**
   * False si la persona vinculada está eliminada o enDisciplina (RN-06:
   * exclusión silenciosa de recordatorios operativos de servicio).
   */
  esPersonaElegible: boolean;
}

export interface IRecordatorioUsuarioStrategy<TResultado> {
  readonly clave: string;
  proyectar(ctx: ContextoRecordatorioUsuario): Promise<TResultado>;
}
