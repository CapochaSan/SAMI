import { Campamento } from "../entities/campamento.entity";
import { InscripcionCampamento } from "../entities/inscripcion-campamento.entity";
import {
  EstadoCampamento,
  RolParticipanteCampamento
} from "../enums/campamento.enums";
import { MontoMonetario } from "../value-objects/monto-monetario.vo";

export interface CrearCampamentoParams {
  id?: string;
  iglesiaId: string;
  ministerioId?: string | null;
  nombre: string;
  descripcion?: string;
  lugar?: string;
  ubicacionUrl?: string | null;
  coordenadas?: string | null;
  esGeneralIglesia?: boolean;
  sincronizarAgendaSami?: boolean;
  emergenciaInfo?: Record<string, unknown> | null;
  fechaInicio: string;
  fechaFin: string;
  horaInicio?: string | null;
  horaFin?: string | null;
  costoBase: number;
  costoProfe: number;
  permitirSolapamientoCronograma?: boolean;
  hitosCronogramaPorDia?: Record<string, unknown> | null;
  legacySaacId?: number | null;
}

export class CampamentoFactory {
  public static crear(params: CrearCampamentoParams): Campamento {
    return new Campamento({
      id: params.id,
      iglesiaId: params.iglesiaId,
      ministerioId: params.ministerioId ?? null,
      nombre: params.nombre,
      descripcion: params.descripcion,
      lugar: params.lugar,
      ubicacionUrl: params.ubicacionUrl ?? null,
      coordenadas: params.coordenadas ?? null,
      esGeneralIglesia: params.esGeneralIglesia ?? true,
      sincronizarAgendaSami: params.sincronizarAgendaSami ?? false,
      emergenciaInfo: params.emergenciaInfo ?? null,
      fechaInicio: params.fechaInicio,
      fechaFin: params.fechaFin,
      horaInicio: params.horaInicio ?? null,
      horaFin: params.horaFin ?? null,
      costoBase: MontoMonetario.desdeDecimal(params.costoBase),
      costoProfe: MontoMonetario.desdeDecimal(params.costoProfe),
      estado: EstadoCampamento.BORRADOR,
      permitirSolapamientoCronograma:
        params.permitirSolapamientoCronograma ?? true,
      hitosCronogramaPorDia: params.hitosCronogramaPorDia ?? null,
      legacySaacId: params.legacySaacId ?? null
    });
  }
}

export interface CrearInscripcionCampamentoParams {
  id?: string;
  campamentoId: string;
  personaId: string;
  rol: RolParticipanteCampamento;
  asiste?: boolean;
  costoPersonalizado?: number | null;
  habitacion?: string | null;
  restriccionesAlimentarias?: string | null;
  alergias?: string | null;
  medicacion?: string | null;
  obraSocial?: string | null;
  grupoSanguineo?: string | null;
  observacionesMedicas?: string | null;
  contactoEmergenciaNombre?: string | null;
  contactoEmergenciaTelefono?: string | null;
  legacySaacId?: number | null;
}

export class InscripcionCampamentoFactory {
  public static crear(
    params: CrearInscripcionCampamentoParams
  ): InscripcionCampamento {
    return new InscripcionCampamento({
      id: params.id,
      campamentoId: params.campamentoId,
      personaId: params.personaId,
      rol: params.rol,
      asiste: params.asiste ?? true,
      // Invariante: toda inscripción nueva nace sin plan de cuotas asignado.
      planCuotasId: null,
      costoPersonalizado:
        params.costoPersonalizado !== undefined &&
        params.costoPersonalizado !== null
          ? MontoMonetario.desdeDecimal(params.costoPersonalizado)
          : null,
      habitacion: params.habitacion ?? null,
      restriccionesAlimentarias: params.restriccionesAlimentarias ?? null,
      alergias: params.alergias ?? null,
      medicacion: params.medicacion ?? null,
      obraSocial: params.obraSocial ?? null,
      grupoSanguineo: params.grupoSanguineo ?? null,
      observacionesMedicas: params.observacionesMedicas ?? null,
      contactoEmergenciaNombre: params.contactoEmergenciaNombre ?? null,
      contactoEmergenciaTelefono: params.contactoEmergenciaTelefono ?? null,
      legacySaacId: params.legacySaacId ?? null
    });
  }
}
