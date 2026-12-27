import { ActividadCronogramaCampamento } from "../entities/actividad-cronograma.entity";
import { Campamento } from "../entities/campamento.entity";
import {
  MovimientoCajaCampamento,
  PagoCampamento
} from "../entities/finanzas-campamento.entity";
import { InscripcionCampamento } from "../entities/inscripcion-campamento.entity";
import { InvitacionExternaCampamento } from "../entities/invitacion-externa.entity";
import {
  RolEquipoCampamento,
  TipoGrupoCampamento,
  TipoVehiculoCampamento,
  TramoVehiculoCampamento
} from "../enums/campamento.enums";

export interface ICampamentoRepository {
  buscarPorId(id: string): Promise<Campamento | null>;
  buscarPorLegacySaacId(legacySaacId: number): Promise<Campamento | null>;
  listarPorIglesia(iglesiaId: string): Promise<Campamento[]>;
  guardar(campamento: Campamento): Promise<void>;
}

export interface IInscripcionCampamentoRepository {
  buscarPorId(id: string): Promise<InscripcionCampamento | null>;
  buscarPorCampamentoYPersona(
    campamentoId: string,
    personaId: string
  ): Promise<InscripcionCampamento | null>;
  listarPorCampamento(campamentoId: string): Promise<InscripcionCampamento[]>;
  guardar(inscripcion: InscripcionCampamento): Promise<void>;
}

export interface IFinanzasCampamentoRepository {
  listarPagosPorCampamento(campamentoId: string): Promise<PagoCampamento[]>;
  listarPagosPorInscripcion(inscripcionId: string): Promise<PagoCampamento[]>;
  guardarPago(pago: PagoCampamento): Promise<void>;
  listarMovimientosPorCampamento(
    campamentoId: string
  ): Promise<MovimientoCajaCampamento[]>;
  guardarMovimiento(movimiento: MovimientoCajaCampamento): Promise<void>;
}

export interface GrupoCampamentoResumen {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: TipoGrupoCampamento;
  capacidad: number | null;
  color: string | null;
}

export interface VehiculoCampamentoResumen {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: TipoVehiculoCampamento;
  capacidadAsientos: number;
  tramo: TramoVehiculoCampamento;
  responsableNombre: string | null;
  responsableTelefono: string | null;
}

export interface ILogisticaCampamentoRepository {
  listarGruposPorCampamento(
    campamentoId: string
  ): Promise<GrupoCampamentoResumen[]>;
  asignarInscripcionAGrupo(inscripcionId: string, grupoId: string): Promise<void>;
  quitarInscripcionDeGrupo(inscripcionId: string, grupoId: string): Promise<void>;
  listarVehiculosPorCampamento(
    campamentoId: string
  ): Promise<VehiculoCampamentoResumen[]>;
  asignarPasajeroAVehiculo(params: {
    vehiculoId: string;
    inscripcionId: string;
    presenteIda?: boolean;
    presenteVuelta?: boolean;
  }): Promise<void>;
}

export interface ICronogramaCampamentoRepository {
  listarActividadesPorCampamento(
    campamentoId: string
  ): Promise<ActividadCronogramaCampamento[]>;
  listarActividadesPorFecha(
    campamentoId: string,
    fecha: string
  ): Promise<ActividadCronogramaCampamento[]>;
  guardarActividad(actividad: ActividadCronogramaCampamento): Promise<void>;
  eliminarActividad(actividadId: string): Promise<void>;
}

export interface MiembroEquipoCampamento {
  id: string;
  campamentoId: string;
  usuarioId: string;
  rolCampamento: RolEquipoCampamento;
  activo: boolean;
}

export interface IEquipoCampamentoRepository {
  buscarMiembro(
    campamentoId: string,
    usuarioId: string
  ): Promise<MiembroEquipoCampamento | null>;
  listarEquipoPorCampamento(
    campamentoId: string
  ): Promise<MiembroEquipoCampamento[]>;
  guardarMiembro(miembro: MiembroEquipoCampamento): Promise<void>;
  buscarInvitacionPorToken(
    token: string
  ): Promise<InvitacionExternaCampamento | null>;
  guardarInvitacion(invitacion: InvitacionExternaCampamento): Promise<void>;
}
