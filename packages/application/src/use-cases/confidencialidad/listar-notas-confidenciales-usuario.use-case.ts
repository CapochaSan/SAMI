import {
  AccesoActivoNotaDto,
  FiltrosConsejeriaQueryDto,
  ListarNotasConfidencialesUsuarioOutput,
  NotaConfidencialVisibleDto,
  ReglaComparticionResumenDto
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  Persona,
  ReglaComparticionConsejeria,
  TipoEventoAuditoriaConfidencial,
  Usuario,
  UsuarioInactivoError
} from "@sami/domain";
import { ICipherService } from "../../ports/cipher-service.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { desempaquetarContenidoConfidencial } from "./payload-nota-confidencial";

export interface ListarNotasConfidencialesUsuarioInput {
  solicitanteUsuarioId: string;
  filtros?: FiltrosConsejeriaQueryDto;
  fechaConsulta?: Date;
}

/**
 * RN-06: Lista para la bóveda web/móvil (`/consejeria`) las notas propias activas
 * (`misNotas`), las compartidas activas (`compartidasConmigo`), el archivo personal
 * (`archivadas`) y las reglas de compartición (`reglasOtorgadas` / `reglasRecibidas`).
 *
 * - Aplica 6 filtros combinables (AND): Persona, Ministerio, Edad, Sexo, Fecha y Categoría.
 * - Exige aceptación explícita de confidencialidad antes de descifrar notas compartidas.
 */
export class ListarNotasConfidencialesUsuarioUseCase
  implements
    UseCase<
      ListarNotasConfidencialesUsuarioInput,
      ListarNotasConfidencialesUsuarioOutput
    >
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly cipherService: ICipherService
  ) {}

  public async ejecutar(
    entrada: ListarNotasConfidencialesUsuarioInput
  ): Promise<ListarNotasConfidencialesUsuarioOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const solicitante = await repos.usuarioRepository.buscarPorId(
        entrada.solicitanteUsuarioId
      );

      if (!solicitante) {
        throw new AccesoConfidencialDenegadoError(
          "No se pudo verificar tu identidad para consultar tus notas confidenciales."
        );
      }

      if (!solicitante.activo) {
        throw new UsuarioInactivoError();
      }

      const [
        notasCandidatas,
        todasPersonas,
        ministeriosActivos,
        reglasAutor,
        reglasDestinatario
      ] = await Promise.all([
        repos.notasPastorales.buscarAutorizadasParaUsuario(solicitante.id),
        repos.personaRepository.listarTodas(),
        repos.ministerioRepository.listarActivos(),
        repos.notasPastorales.listarReglasPorAutor(solicitante.id),
        repos.notasPastorales.listarReglasPorDestinatario(solicitante.id)
      ]);

      const notasAutorizadas = notasCandidatas.filter((n) =>
        n.puedeLeer(solicitante.id)
      );

      const mapaPersonas = new Map<string, Persona>(
        todasPersonas.map((p) => [p.id, p])
      );
      const mapaMinisteriosPersona = new Map<
        string,
        Array<{ ministerioId: string; ministerioNombre: string }>
      >();
      for (const m of ministeriosActivos) {
        for (const integ of m.integrantes) {
          if (!integ.activa) continue;
          const lista = mapaMinisteriosPersona.get(integ.personaId) ?? [];
          lista.push({ ministerioId: m.id, ministerioNombre: m.nombre });
          mapaMinisteriosPersona.set(integ.personaId, lista);
        }
      }

      const cacheUsuarios = new Map<string, Usuario | null>();
      async function obtenerUsuario(userId: string): Promise<Usuario | null> {
        if (cacheUsuarios.has(userId)) {
          return cacheUsuarios.get(userId) ?? null;
        }
        const u = await repos.usuarioRepository.buscarPorId(userId);
        cacheUsuarios.set(userId, u);
        return u;
      }

      const fechaConsulta = entrada.fechaConsulta ?? new Date();
      const filtros = entrada.filtros;

      const cumpleFiltros = (
        personaId: string,
        categoria: string,
        fechaCreacion: Date
      ): boolean => {
        if (!filtros) return true;
        if (filtros.personaId && personaId !== filtros.personaId) return false;
        if (filtros.categoria && categoria !== filtros.categoria) return false;

        const persona = mapaPersonas.get(personaId);
        const mins = mapaMinisteriosPersona.get(personaId) ?? [];
        if (
          filtros.ministerioId &&
          !mins.some((m) => m.ministerioId === filtros.ministerioId)
        ) {
          return false;
        }

        if (filtros.sexo) {
          if (!persona || persona.sexo !== filtros.sexo) return false;
        }

        if (filtros.edadMin !== undefined || filtros.edadMax !== undefined) {
          const edad = persona?.rangoEtario?.edad ?? null;
          if (edad === null) return false;
          if (filtros.edadMin !== undefined && edad < filtros.edadMin) {
            return false;
          }
          if (filtros.edadMax !== undefined && edad > filtros.edadMax) {
            return false;
          }
        }

        if (filtros.fechaDesde && fechaCreacion < filtros.fechaDesde) {
          return false;
        }
        if (filtros.fechaHasta && fechaCreacion > filtros.fechaHasta) {
          return false;
        }

        return true;
      };

      const misNotas: NotaConfidencialVisibleDto[] = [];
      const compartidasConmigo: NotaConfidencialVisibleDto[] = [];
      const archivadas: NotaConfidencialVisibleDto[] = [];

      const conteoNotasPorRegla = new Map<string, number>();
      for (const n of notasAutorizadas) {
        for (const acc of n.accesosActivos) {
          if (acc.reglaComparticionId) {
            conteoNotasPorRegla.set(
              acc.reglaComparticionId,
              (conteoNotasPorRegla.get(acc.reglaComparticionId) ?? 0) + 1
            );
          }
        }
      }

      for (const nota of notasAutorizadas) {
        const esAutor = nota.autorUsuarioId === solicitante.id;

        // Las notas archivadas del autor nunca aparecen en compartidas de terceros salvo que sigan activas
        if (!esAutor && nota.archivada) {
          continue;
        }

        if (!cumpleFiltros(nota.personaId, nota.categoria, nota.fechaCreacion)) {
          continue;
        }

        const persona = mapaPersonas.get(nota.personaId);
        const personaMinisterios =
          mapaMinisteriosPersona.get(nota.personaId) ?? [];
        const autorUsuario = await obtenerUsuario(nota.autorUsuarioId);
        const autorPersona = autorUsuario?.personaId
          ? mapaPersonas.get(autorUsuario.personaId)
          : undefined;

        const accesoActivoMio = !esAutor
          ? nota.accesosActivos.find(
              (a) => a.destinatarioUsuarioId === solicitante.id
            )
          : undefined;

        const requiereAceptacion =
          !esAutor &&
          Boolean(accesoActivoMio) &&
          accesoActivoMio!.fechaAceptacionConfidencialidad === null;

        let tituloResumen: string | null = null;
        let contenido = "";

        if (!requiereAceptacion) {
          const plain = await this.cipherService.decrypt(nota.contenidoCifrado);
          const desempaquetado = desempaquetarContenidoConfidencial(plain);
          tituloResumen = desempaquetado.tituloResumen;
          contenido = desempaquetado.contenido;

          await repos.notasPastorales.registrarAuditoria(
            new AuditoriaAccesoConfidencial({
              notaId: nota.id,
              personaId: nota.personaId,
              actorUsuarioId: solicitante.id,
              destinatarioUsuarioId: null,
              tipoEvento: TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA,
              fecha: fechaConsulta,
              motivoOperacion: null
            })
          );
        }

        let accesosActivos: AccesoActivoNotaDto[] | undefined;
        if (esAutor) {
          accesosActivos = [];
          for (const acc of nota.accesosActivos) {
            const destUsr = await obtenerUsuario(acc.destinatarioUsuarioId);
            accesosActivos.push({
              accesoId: acc.id,
              destinatarioUsuarioId: acc.destinatarioUsuarioId,
              destinatarioEmail: destUsr?.email.valor ?? acc.destinatarioUsuarioId,
              motivo: acc.motivo,
              fechaOtorgamiento: acc.fechaOtorgamiento.toISOString()
            });
          }
        }

        const dto: NotaConfidencialVisibleDto = {
          notaId: nota.id,
          personaId: nota.personaId,
          personaNombreCompleto: persona?.nombreCompleto ?? "Persona",
          personaEdad: persona?.rangoEtario?.edad ?? null,
          personaSexo: persona?.sexo ?? null,
          personaMinisterios,
          autorUsuarioId: nota.autorUsuarioId,
          autorEmail: autorUsuario?.email.valor ?? nota.autorUsuarioId,
          autorNombre:
            autorPersona?.nombreCompleto ??
            autorUsuario?.email.valor ??
            "Pastor / Consejero",
          categoria: nota.categoria,
          tituloResumen,
          contenido,
          fechaCreacion: nota.fechaCreacion.toISOString(),
          archivada: nota.archivada,
          fechaArchivado: nota.fechaArchivado?.toISOString() ?? null,
          esAutor,
          accesosActivosCount: esAutor ? nota.accesosActivos.length : 0,
          ...(accesosActivos ? { accesosActivos } : {}),
          requiereAceptacionConfidencialidad: requiereAceptacion,
          reglaComparticionId: accesoActivoMio?.reglaComparticionId ?? null,
          accesoIdDestinatario: accesoActivoMio?.id ?? null,
          procesoId: nota.procesoId ?? null
        };

        if (esAutor) {
          if (nota.archivada) {
            archivadas.push(dto);
          } else {
            misNotas.push(dto);
          }
        } else {
          compartidasConmigo.push(dto);
        }
      }

      const mapearRegla = async (
        regla: ReglaComparticionConsejeria
      ): Promise<ReglaComparticionResumenDto> => {
        const [autorUsr, destUsr] = await Promise.all([
          obtenerUsuario(regla.autorUsuarioId),
          obtenerUsuario(regla.destinatarioUsuarioId)
        ]);
        const destPersona = destUsr?.personaId
          ? mapaPersonas.get(destUsr.personaId)
          : undefined;
        const autorPersona = autorUsr?.personaId
          ? mapaPersonas.get(autorUsr.personaId)
          : undefined;

        return {
          id: regla.id,
          autorUsuarioId: regla.autorUsuarioId,
          autorEmail:
            autorPersona?.nombreCompleto ??
            autorUsr?.email.valor ??
            regla.autorUsuarioId,
          destinatarioUsuarioId: regla.destinatarioUsuarioId,
          destinatarioEmail:
            destPersona?.nombreCompleto ??
            destUsr?.email.valor ??
            regla.destinatarioUsuarioId,
          destinatarioRol: destUsr?.rol ?? "LIDER_MINISTERIO",
          tipoAlcance: regla.tipoAlcance,
          personaId: regla.personaId,
          ministerioId: regla.ministerioId,
          etiquetaResumen: regla.etiquetaResumen,
          incluirFuturasNotas: regla.incluirFuturasNotas,
          motivo: regla.motivo,
          activa: regla.activa,
          cantidadNotas: conteoNotasPorRegla.get(regla.id) ?? 0,
          fechaCreacion: regla.fechaCreacion.toISOString(),
          fechaRevocacion: regla.fechaRevocacion?.toISOString() ?? null,
          fechaAceptacionConfidencialidad:
            regla.fechaAceptacionConfidencialidad?.toISOString() ?? null
        };
      };

      const [reglasOtorgadas, reglasRecibidas] = await Promise.all([
        Promise.all(reglasAutor.map(mapearRegla)),
        Promise.all(reglasDestinatario.filter((r) => r.activa).map(mapearRegla))
      ]);

      return {
        misNotas,
        compartidasConmigo,
        archivadas,
        reglasOtorgadas,
        reglasRecibidas
      };
    });
  }
}
