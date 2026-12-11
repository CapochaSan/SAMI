import { CodigoVerificacionEmail } from "../entities/codigo-verificacion-email.entity";
import { Iglesia } from "../entities/iglesia.entity";
import { InvitacionIglesia } from "../entities/invitacion-iglesia.entity";
import { Email } from "../value-objects/email.vo";

export interface IIglesiaRepository {
  guardar(iglesia: Iglesia): Promise<void>;
  buscarPorId(id: string): Promise<Iglesia | null>;
  listarActivas(): Promise<Iglesia[]>;
}

export interface IInvitacionIglesiaRepository {
  guardar(invitacion: InvitacionIglesia): Promise<void>;
  buscarPorId(id: string): Promise<InvitacionIglesia | null>;
  buscarPorToken(token: string): Promise<InvitacionIglesia | null>;
  buscarPendientesPorEmail(email: Email): Promise<InvitacionIglesia[]>;
  listarPorIglesia(iglesiaId: string): Promise<InvitacionIglesia[]>;
}

export interface ICodigoVerificacionRepository {
  guardar(codigo: CodigoVerificacionEmail): Promise<void>;
  buscarUltimoActivoPorEmail(
    email: Email
  ): Promise<CodigoVerificacionEmail | null>;
  contarSolicitudesRecientes(email: Email, desde: Date): Promise<number>;
}
