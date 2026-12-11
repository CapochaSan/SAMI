import {
  BusquedaGlobalQuerySchema,
  BusquedaGlobalResponseDto,
  EstadoPersonaDto,
  RolSistema
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
  IMinisterioRepository,
  IPersonaRepository,
  PermisoDenegadoError
} from "@sami/domain";
import { UseCase } from "../../use-case.interface";

export interface BuscarGlobalInput {
  q: string;
  limite?: number;
  estado?: EstadoPersonaDto;
  actorUsuarioId: string;
  actorRol: RolSistema;
}

function acotarRelevancia(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Number(Math.max(0, Math.min(1, valor)).toFixed(4));
}

/**
 * Caso de uso de búsqueda global difusa (Personas + Ministerios).
 * Seguridad RN-06: Nunca consulta ni indexa NotaPastoralConfidencial ni AccesoCompartidoNota.
 * Visibilidad RBAC:
 * - SERVIDOR: accede a personas activas con datos básicos de recepción (sin email ni inactivos)
 *   y a ministerios de apoyo (no sensibles).
 * - LIDER_MINISTERIO y ADMIN_PASTOR: acceden al directorio completo de personas y ministerios activos.
 */
export class BuscarGlobalUseCase
  implements UseCase<BuscarGlobalInput, BusquedaGlobalResponseDto>
{
  constructor(
    private readonly personaRepository: IPersonaRepository,
    private readonly ministerioRepository: IMinisterioRepository
  ) {}

  public async ejecutar(
    input: BuscarGlobalInput
  ): Promise<BusquedaGlobalResponseDto> {
    if (input.actorRol === RolSistema.MIEMBRO) {
      throw new PermisoDenegadoError(
        "Tu usuario no tiene permisos para utilizar el buscador congregacional."
      );
    }

    const validacion = BusquedaGlobalQuerySchema.safeParse({
      q: input.q,
      limite: input.limite,
      estado: input.estado
    });

    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Ingresá al menos 2 caracteres para buscar."
      );
    }

    const { q, limite, estado } = validacion.data;
    const esServidor = input.actorRol === RolSistema.SERVIDOR;

    // Si un SERVIDOR solicita explícitamente INACTIVO, no devuelve resultados por visibilidad
    const personasPromise =
      esServidor && estado === "INACTIVO"
        ? Promise.resolve([])
        : this.personaRepository.buscarDifuso({
            termino: q,
            limite,
            soloActivos: esServidor,
            estado: estado as EstadoPersona | undefined
          });

    // Si se filtra específicamente por estado de persona, omitimos ministerios para no mezclar el filtro
    const ministeriosPromise = estado
      ? Promise.resolve([])
      : this.ministerioRepository.buscarDifuso({
          termino: q,
          limite,
          incluirSensibles: !esServidor
        });

    const [personasEncontradas, ministeriosEncontrados] = await Promise.all([
      personasPromise,
      ministeriosPromise
    ]);

    const personas = personasEncontradas.map(({ persona, relevancia }) => ({
      id: persona.id,
      nombre: persona.nombre,
      apellido: persona.apellido,
      nombreCompleto: persona.nombreCompleto,
      telefono: persona.telefono?.valor ?? null,
      email: esServidor ? null : (persona.email?.valor ?? null),
      estado: persona.estado as EstadoPersonaDto,
      fechaVisita: persona.fechaVisita?.toISOString() ?? null,
      relevancia: acotarRelevancia(relevancia)
    }));

    const ministerios = ministeriosEncontrados.map(
      ({ ministerio, relevancia }) => ({
        id: ministerio.id,
        nombre: ministerio.nombre,
        descripcion: ministerio.descripcion,
        esSensible: ministerio.esSensible,
        cantidadIntegrantes: ministerio.integrantes.filter((i) => i.activa)
          .length,
        relevancia: acotarRelevancia(relevancia)
      })
    );

    return {
      termino: q,
      total: personas.length + ministerios.length,
      personas,
      ministerios
    };
  }
}
