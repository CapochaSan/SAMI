import {
  BandejaSeguimientoItemDto,
  ListarBandejaSeguimientoInput,
  ListarBandejaSeguimientoOutput
} from "@sami/contracts";
import {
  EstadoPersona,
  PermisoDenegadoError,
  Persona,
  RolSistema,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_BANDEJA_SEGUIMIENTO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

/**
 * Fase 2 (RN-04): Retorna los seguimientos operativos en estado PENDIENTE
 * ordenados por antigüedad de fecha de visita (más antiguos primero).
 * - ADMIN_PASTOR: vista global (o filtrada si indica ministerioId).
 * - LIDER_MINISTERIO: filtrado por sus ministerios asignados/titularidad (incluyendo
 *   visitantes nuevos pendientes para su acompañamiento inicial).
 */
export class ListarBandejaSeguimientoUseCase
  implements
    UseCase<ListarBandejaSeguimientoInput, ListarBandejaSeguimientoOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ListarBandejaSeguimientoInput
  ): Promise<ListarBandejaSeguimientoOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );

      if (!actor) {
        throw new PermisoDenegadoError(
          "No se pudo verificar tu usuario para consultar la bandeja de seguimiento."
        );
      }

      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      if (!ROLES_BANDEJA_SEGUIMIENTO.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para consultar la bandeja de seguimiento pastoral."
        );
      }

      const [pendientes, personas] = await Promise.all([
        repos.seguimientoRepository.listarPendientes(),
        repos.personaRepository.listarTodas()
      ]);

      const mapaPersonas = new Map<string, Persona>(
        personas.map((p) => [p.id, p])
      );

      let personasPermitidasIds: Set<string> | null = null;

      if (entrada.ministerioId) {
        const ministerio = await repos.ministerioRepository.buscarPorId(
          entrada.ministerioId
        );
        personasPermitidasIds = new Set(
          ministerio
            ? ministerio.integrantes
                .filter((i) => i.activa)
                .map((i) => i.personaId)
            : []
        );
      } else if (actor.rol === RolSistema.LIDER_MINISTERIO && actor.personaId) {
        const ministeriosPropios =
          await repos.ministerioRepository.listarPorTitular(actor.personaId);

        if (ministeriosPropios.length > 0) {
          personasPermitidasIds = new Set<string>();
          for (const ministerio of ministeriosPropios) {
            for (const integrante of ministerio.integrantes) {
              if (integrante.activa) {
                personasPermitidasIds.add(integrante.personaId);
              }
            }
          }
          // También incluir visitantes nuevos pendientes para seguimiento de bienvenida
          for (const persona of personas) {
            if (persona.estado === EstadoPersona.VISITANTE_NUEVO) {
              personasPermitidasIds.add(persona.id);
            }
          }
        }
      }

      const itemsConOrden: Array<{
        fechaVisitaMs: number;
        item: BandejaSeguimientoItemDto;
      }> = [];

      for (const seguimiento of pendientes) {
        const persona = mapaPersonas.get(seguimiento.personaId);
        if (!persona) continue;

        if (
          personasPermitidasIds !== null &&
          !personasPermitidasIds.has(persona.id)
        ) {
          continue;
        }

        const fechaRef = persona.fechaVisita ?? seguimiento.fecha;
        itemsConOrden.push({
          fechaVisitaMs: fechaRef.getTime(),
          item: {
            seguimientoId: seguimiento.id,
            personaId: persona.id,
            personaNombreCompleto: persona.nombreCompleto,
            personaTelefono: persona.telefono?.valor ?? "",
            personaEstado: persona.estado,
            fechaVisita: fechaRef.toISOString(),
            tipo: seguimiento.tipo,
            notaPendiente: seguimiento.nota,
            fechaSeguimiento: seguimiento.fecha.toISOString()
          }
        });
      }

      itemsConOrden.sort((a, b) => a.fechaVisitaMs - b.fechaVisitaMs);
      const items = itemsConOrden.map((entry) => entry.item);

      return {
        totalPendientes: items.length,
        items
      };
    });
  }
}
