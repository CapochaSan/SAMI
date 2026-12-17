import {
  AceptarConfidencialidadDto,
  ArchivarNotasLoteDto,
  CompartirLoteNotasConfidencialesDto,
  EditarNotaConfidencialDto,
  ReglaComparticionResumenDto,
  RevocarReglaComparticionDto
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  CategoriaNotaConfidencial,
  ComparticionInvalidaError,
  DomainError,
  NotaPastoralConfidencial,
  ReglaComparticionConsejeria,
  RolSistema,
  TipoAlcanceComparticion,
  TipoEventoAuditoriaConfidencial,
  UsuarioInactivoError
} from "@sami/domain";
import { ICipherService } from "../../ports/cipher-service.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { empaquetarContenidoConfidencial } from "./payload-nota-confidencial";

const ROLES_DESTINATARIOS_CONSEJERIA: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

export interface CompartirLoteNotasConfidencialesInput {
  actorUsuarioId: string;
  datos: CompartirLoteNotasConfidencialesDto;
  fecha?: Date;
}

export interface CompartirLoteNotasConfidencialesOutput {
  regla: ReglaComparticionResumenDto;
  notasCompartidasCount: number;
  mensaje: string;
}

/**
 * Compartición granular (individual, por persona con opción de futuras notas o por lote filtrado)
 * bajo RN-06 hacia Pastores/Ancianos o Líderes/Encargados autorizados.
 */
export class CompartirLoteNotasConfidencialesUseCase
  implements
    UseCase<
      CompartirLoteNotasConfidencialesInput,
      CompartirLoteNotasConfidencialesOutput
    >
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: CompartirLoteNotasConfidencialesInput
  ): Promise<CompartirLoteNotasConfidencialesOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const idsUnicos = [...new Set(entrada.datos.notaIds.map((id) => id.trim()))].filter(
        Boolean
      );
      if (idsUnicos.length === 0) {
        throw new ComparticionInvalidaError(
          "Seleccioná al menos una nota confidencial para compartir."
        );
      }

      const [actor, destinatario, notas] = await Promise.all([
        repos.usuarioRepository.buscarPorId(entrada.actorUsuarioId),
        repos.usuarioRepository.buscarPorId(
          entrada.datos.destinatarioUsuarioId
        ),
        repos.notasPastorales.listarNotasPorIds(idsUnicos)
      ]);

      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario que intenta compartir las notas."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      if (!destinatario) {
        throw new ComparticionInvalidaError(
          "No se encontró la cuenta destinataria seleccionada."
        );
      }
      if (!destinatario.activo) {
        throw new ComparticionInvalidaError(
          "No se puede compartir notas confidenciales con una cuenta inactiva."
        );
      }
      if (!ROLES_DESTINATARIOS_CONSEJERIA.includes(destinatario.rol)) {
        throw new ComparticionInvalidaError(
          "Solo podés compartir notas confidenciales con Pastores/Ancianos o Líderes/Encargados habilitados."
        );
      }
      if (destinatario.id === actor.id) {
        throw new ComparticionInvalidaError(
          "No podés compartir notas confidenciales con tu propio usuario."
        );
      }

      if (notas.length !== idsUnicos.length) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_NO_ENCONTRADA",
          "Alguna de las notas seleccionadas no existe o no está disponible."
        );
      }

      // Regla estricta RN-06: prohibida la re-compartición transitiva por terceros
      for (const nota of notas) {
        if (nota.autorUsuarioId !== actor.id) {
          throw new AccesoConfidencialDenegadoError(
            "Solo el pastor o anciano autor original puede compartir sus notas confidenciales."
          );
        }
      }

      const fechaOperacion = entrada.fecha ?? new Date();
      const regla = new ReglaComparticionConsejeria({
        autorUsuarioId: actor.id,
        destinatarioUsuarioId: destinatario.id,
        tipoAlcance: entrada.datos.tipoAlcance as TipoAlcanceComparticion,
        personaId: entrada.datos.personaId ?? null,
        ministerioId: entrada.datos.ministerioId ?? null,
        etiquetaResumen: entrada.datos.etiquetaResumen,
        incluirFuturasNotas: Boolean(entrada.datos.incluirFuturasNotas),
        motivo: entrada.datos.motivo,
        activa: true,
        fechaCreacion: fechaOperacion
      });

      await repos.notasPastorales.guardarReglaComparticion(regla);

      let notasCompartidasCount = 0;
      for (const nota of notas) {
        const yaTieneActivo = nota.accesosActivos.some(
          (a) => a.destinatarioUsuarioId === destinatario.id
        );
        if (yaTieneActivo) {
          continue;
        }
        nota.compartirCon(
          actor.id,
          destinatario.id,
          entrada.datos.motivo,
          fechaOperacion,
          regla.id,
          null
        );
        await repos.notasPastorales.guardar(nota);
        await repos.notasPastorales.registrarAuditoria(
          new AuditoriaAccesoConfidencial({
            notaId: nota.id,
            personaId: nota.personaId,
            actorUsuarioId: actor.id,
            destinatarioUsuarioId: destinatario.id,
            tipoEvento: TipoEventoAuditoriaConfidencial.ACCESO_OTORGADO,
            fecha: fechaOperacion,
            motivoOperacion: entrada.datos.motivo
          })
        );
        notasCompartidasCount += 1;
      }

      return {
        regla: {
          id: regla.id,
          autorUsuarioId: regla.autorUsuarioId,
          autorEmail: actor.email.valor,
          destinatarioUsuarioId: regla.destinatarioUsuarioId,
          destinatarioEmail: destinatario.email.valor,
          destinatarioRol: destinatario.rol,
          tipoAlcance: regla.tipoAlcance,
          personaId: regla.personaId,
          ministerioId: regla.ministerioId,
          etiquetaResumen: regla.etiquetaResumen,
          incluirFuturasNotas: regla.incluirFuturasNotas,
          motivo: regla.motivo,
          activa: regla.activa,
          cantidadNotas: notasCompartidasCount,
          fechaCreacion: regla.fechaCreacion.toISOString(),
          fechaRevocacion: null,
          fechaAceptacionConfidencialidad: null
        },
        notasCompartidasCount,
        mensaje: `Se compartieron ${notasCompartidasCount} nota(s) confidencial(es) con ${destinatario.email.valor}.`
      };
    });
  }
}

export interface RevocarReglaComparticionInput {
  actorUsuarioId: string;
  datos: RevocarReglaComparticionDto;
  fecha?: Date;
}

export interface RevocarReglaComparticionOutput {
  reglaId: string;
  notasRevocadasCount: number;
  fechaRevocacion: string;
  mensaje: string;
}

/**
 * Revoca de inmediato una regla de compartición y todos sus accesos activos vinculados.
 * Solo ejecutable por el autor original o por un ADMIN_PASTOR en auditoría.
 */
export class RevocarReglaComparticionUseCase
  implements
    UseCase<RevocarReglaComparticionInput, RevocarReglaComparticionOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: RevocarReglaComparticionInput
  ): Promise<RevocarReglaComparticionOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const [actor, regla] = await Promise.all([
        repos.usuarioRepository.buscarPorId(entrada.actorUsuarioId),
        repos.notasPastorales.buscarReglaComparticionPorId(
          entrada.datos.reglaId
        )
      ]);

      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario responsable."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }
      if (!regla) {
        throw new DomainError(
          "COMPARTICION_INVALIDA",
          "No se encontró la regla de compartición solicitada."
        );
      }

      const esAdminAuditoria = actor.rol === RolSistema.ADMIN_PASTOR;
      const fechaRev = entrada.fecha ?? new Date();
      const motivoRev =
        entrada.datos.motivo?.trim() || "Revocación de acceso confidencial.";

      regla.revocar(actor.id, esAdminAuditoria, motivoRev, fechaRev);
      await repos.notasPastorales.guardarReglaComparticion(regla);

      const notasVinculadas =
        await repos.notasPastorales.listarNotasPorReglaComparticion(regla.id);

      let notasRevocadasCount = 0;
      for (const nota of notasVinculadas) {
        const tieneActivo = nota.accesosActivos.some(
          (a) =>
            a.destinatarioUsuarioId === regla.destinatarioUsuarioId &&
            (a.reglaComparticionId === regla.id || a.reglaComparticionId === null)
        );
        if (!tieneActivo) continue;

        nota.revocarAcceso(
          actor.id,
          regla.destinatarioUsuarioId,
          motivoRev,
          fechaRev,
          esAdminAuditoria
        );
        await repos.notasPastorales.guardar(nota);
        await repos.notasPastorales.registrarAuditoria(
          new AuditoriaAccesoConfidencial({
            notaId: nota.id,
            personaId: nota.personaId,
            actorUsuarioId: actor.id,
            destinatarioUsuarioId: regla.destinatarioUsuarioId,
            tipoEvento: TipoEventoAuditoriaConfidencial.ACCESO_REVOCADO,
            fecha: fechaRev,
            motivoOperacion: motivoRev
          })
        );
        notasRevocadasCount += 1;
      }

      return {
        reglaId: regla.id,
        notasRevocadasCount,
        fechaRevocacion: regla.fechaRevocacion!.toISOString(),
        mensaje:
          "Acceso revocado de inmediato. El destinatario ya no puede visualizar estas notas."
      };
    });
  }
}

export interface AceptarConfidencialidadInput {
  actorUsuarioId: string;
  datos: AceptarConfidencialidadDto;
  fecha?: Date;
}

export interface AceptarConfidencialidadOutput {
  fechaAceptacion: string;
  notasDesbloqueadasCount: number;
  mensaje: string;
}

/**
 * Registra la aceptación explícita del compromiso de confidencialidad y secreto pastoral
 * antes de habilitar por primera vez la lectura descifrada de notas compartidas.
 */
export class AceptarConfidencialidadCompartidaUseCase
  implements
    UseCase<AceptarConfidencialidadInput, AceptarConfidencialidadOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: AceptarConfidencialidadInput
  ): Promise<AceptarConfidencialidadOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se pudo verificar tu usuario para aceptar el compromiso."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      const fechaAceptacion = entrada.fecha ?? new Date();
      let notasAActualizar: NotaPastoralConfidencial[] = [];

      if (entrada.datos.reglaComparticionId) {
        const regla = await repos.notasPastorales.buscarReglaComparticionPorId(
          entrada.datos.reglaComparticionId
        );
        if (!regla) {
          throw new DomainError(
            "COMPARTICION_INVALIDA",
            "No se encontró la compartición indicada."
          );
        }
        regla.aceptarConfidencialidad(actor.id, fechaAceptacion);
        await repos.notasPastorales.guardarReglaComparticion(regla);
        notasAActualizar =
          await repos.notasPastorales.listarNotasPorReglaComparticion(regla.id);
      } else {
        notasAActualizar =
          await repos.notasPastorales.buscarAutorizadasParaUsuario(actor.id);
      }

      let notasDesbloqueadasCount = 0;
      for (const nota of notasAActualizar) {
        const accesoDestino = nota.accesosActivos.find(
          (a) =>
            a.destinatarioUsuarioId === actor.id &&
            (!entrada.datos.reglaComparticionId ||
              a.reglaComparticionId === entrada.datos.reglaComparticionId) &&
            (!entrada.datos.accesoId || a.id === entrada.datos.accesoId)
        );
        if (!accesoDestino) continue;

        accesoDestino.aceptarConfidencialidad(fechaAceptacion);
        await repos.notasPastorales.guardar(nota);
        await repos.notasPastorales.registrarAuditoria(
          new AuditoriaAccesoConfidencial({
            notaId: nota.id,
            personaId: nota.personaId,
            actorUsuarioId: actor.id,
            destinatarioUsuarioId: actor.id,
            tipoEvento: TipoEventoAuditoriaConfidencial.CONFIDENCIALIDAD_ACEPTADA,
            fecha: fechaAceptacion,
            motivoOperacion:
              "Compromiso de secreto pastoral y confidencialidad aceptado."
          })
        );
        notasDesbloqueadasCount += 1;
      }

      return {
        fechaAceptacion: fechaAceptacion.toISOString(),
        notasDesbloqueadasCount,
        mensaje:
          "Compromiso de confidencialidad registrado. Ya podés leer las notas compartidas en modo solo lectura."
      };
    });
  }
}

export interface ArchivarNotasConfidencialesInput {
  actorUsuarioId: string;
  datos: ArchivarNotasLoteDto;
  fecha?: Date;
}

export interface ArchivarNotasConfidencialesOutput {
  procesadas: number;
  archivar: boolean;
  mensaje: string;
}

/**
 * Archiva o desarchiva una o varias notas confidenciales propias del autor,
 * registrando la operación en auditoría ciega sin exponer contenido.
 */
export class ArchivarNotasConfidencialesUseCase
  implements
    UseCase<
      ArchivarNotasConfidencialesInput,
      ArchivarNotasConfidencialesOutput
    >
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ArchivarNotasConfidencialesInput
  ): Promise<ArchivarNotasConfidencialesOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const idsUnicos = [...new Set(entrada.datos.notaIds.map((id) => id.trim()))].filter(
        Boolean
      );
      const [actor, notas] = await Promise.all([
        repos.usuarioRepository.buscarPorId(entrada.actorUsuarioId),
        repos.notasPastorales.listarNotasPorIds(idsUnicos)
      ]);

      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario responsable."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }
      if (notas.length !== idsUnicos.length) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_NO_ENCONTRADA",
          "Alguna de las notas seleccionadas no existe."
        );
      }

      const fechaOperacion = entrada.fecha ?? new Date();
      let procesadas = 0;

      for (const nota of notas) {
        if (entrada.datos.archivar) {
          if (!nota.archivada) {
            nota.archivar(actor.id, fechaOperacion);
            await repos.notasPastorales.guardar(nota);
            await repos.notasPastorales.registrarAuditoria(
              new AuditoriaAccesoConfidencial({
                notaId: nota.id,
                personaId: nota.personaId,
                actorUsuarioId: actor.id,
                destinatarioUsuarioId: null,
                tipoEvento: TipoEventoAuditoriaConfidencial.NOTA_ARCHIVADA,
                fecha: fechaOperacion,
                motivoOperacion: null
              })
            );
            procesadas += 1;
          }
        } else if (nota.archivada) {
          nota.desarchivar(actor.id);
          await repos.notasPastorales.guardar(nota);
          await repos.notasPastorales.registrarAuditoria(
            new AuditoriaAccesoConfidencial({
              notaId: nota.id,
              personaId: nota.personaId,
              actorUsuarioId: actor.id,
              destinatarioUsuarioId: null,
              tipoEvento: TipoEventoAuditoriaConfidencial.NOTA_DESARCHIVADA,
              fecha: fechaOperacion,
              motivoOperacion: null
            })
          );
          procesadas += 1;
        }
      }

      return {
        procesadas,
        archivar: entrada.datos.archivar,
        mensaje: entrada.datos.archivar
          ? `Se archivaron ${procesadas} nota(s) confidencial(es).`
          : `Se devolvieron ${procesadas} nota(s) a Notas Activas.`
      };
    });
  }
}

export interface EditarNotaPastoralInput {
  notaId: string;
  actorUsuarioId: string;
  datos: EditarNotaConfidencialDto;
}

export interface EditarNotaPastoralOutput {
  notaId: string;
  mensaje: string;
}

/**
 * Permite al autor editar contenido, título resumen, categoría o proceso de una nota propia (RN-06).
 */
export class EditarNotaPastoralConfidencialUseCase
  implements UseCase<EditarNotaPastoralInput, EditarNotaPastoralOutput>
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly cipherService: ICipherService
  ) {}

  public async ejecutar(
    entrada: EditarNotaPastoralInput
  ): Promise<EditarNotaPastoralOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario responsable."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      const nota = await repos.notasPastorales.buscarPorId(entrada.notaId);
      if (!nota) {
        throw new DomainError(
          "NOTA_NO_ENCONTRADA",
          "No se encontró la nota confidencial solicitada."
        );
      }

      const textoPlano = empaquetarContenidoConfidencial(
        entrada.datos.contenido.trim(),
        entrada.datos.tituloResumen ?? undefined
      );
      const contenidoCifrado = await this.cipherService.encrypt(textoPlano);

      nota.editarContenido(actor.id, {
        contenidoCifrado,
        categoria: entrada.datos.categoria as
          | CategoriaNotaConfidencial
          | undefined,
        procesoId: entrada.datos.procesoId
      });

      await repos.notasPastorales.guardar(nota);
      await repos.notasPastorales.registrarAuditoria(
        new AuditoriaAccesoConfidencial({
          notaId: nota.id,
          personaId: nota.personaId,
          actorUsuarioId: actor.id,
          destinatarioUsuarioId: null,
          tipoEvento: TipoEventoAuditoriaConfidencial.NOTA_EDITADA,
          fecha: new Date(),
          motivoOperacion: null
        })
      );

      return {
        notaId: nota.id,
        mensaje: "Nota confidencial actualizada correctamente."
      };
    });
  }
}

export interface EliminarNotaPastoralInput {
  notaId: string;
  actorUsuarioId: string;
}

export interface EliminarNotaPastoralOutput {
  notaId: string;
  mensaje: string;
}

/**
 * Eliminación lógica confirmada de una nota confidencial propia (solo su autor).
 */
export class EliminarNotaPastoralConfidencialUseCase
  implements UseCase<EliminarNotaPastoralInput, EliminarNotaPastoralOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: EliminarNotaPastoralInput
  ): Promise<EliminarNotaPastoralOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario responsable."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      const nota = await repos.notasPastorales.buscarPorId(entrada.notaId);
      if (!nota) {
        throw new DomainError(
          "NOTA_NO_ENCONTRADA",
          "No se encontró la nota confidencial solicitada."
        );
      }

      nota.eliminarLogicamente(actor.id);
      await repos.notasPastorales.guardar(nota);
      await repos.notasPastorales.registrarAuditoria(
        new AuditoriaAccesoConfidencial({
          notaId: nota.id,
          personaId: nota.personaId,
          actorUsuarioId: actor.id,
          destinatarioUsuarioId: null,
          tipoEvento: TipoEventoAuditoriaConfidencial.NOTA_ELIMINADA,
          fecha: new Date(),
          motivoOperacion: null
        })
      );

      return {
        notaId: nota.id,
        mensaje: "Nota confidencial eliminada."
      };
    });
  }
}
