import {
  GestionarFamiliaDto,
  GrupoFamiliarDetalleDto,
  IntegranteFamiliaDetalleDto
} from "@sami/contracts";
import {
  DomainError,
  GrupoFamiliar,
  PermisoDenegadoError,
  Persona,
  RolFamiliar,
  RolSistema,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork, TransactionalRepositories } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_GESTORES_FAMILIA: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];

export interface GestionarGrupoFamiliarInput {
  personaId: string;
  actorUsuarioId: string;
  operacion: GestionarFamiliaDto;
}

export interface GestionarGrupoFamiliarOutput {
  grupoFamiliar: GrupoFamiliarDetalleDto | null;
  mensaje: string;
}

export async function hidratarGrupoFamiliar(
  grupo: GrupoFamiliar,
  repos: Pick<TransactionalRepositories, "personaRepository">
): Promise<GrupoFamiliarDetalleDto> {
  const personasCargadas = await Promise.all(
    grupo.integrantes.map(async (item) => {
      const p = await repos.personaRepository.buscarPorId(item.personaId);
      return { item, persona: p };
    })
  );

  const integrantes: IntegranteFamiliaDetalleDto[] = [];
  for (const { item, persona } of personasCargadas) {
    if (!persona) continue;
    const rango = persona.rangoEtario;
    integrantes.push({
      personaId: persona.id,
      nombreCompleto: persona.nombreCompleto,
      telefono: persona.telefono?.valor ?? "",
      estado: persona.estado,
      edad: rango?.edad ?? null,
      sexo: persona.sexo,
      rolFamiliar: item.rolFamiliar,
      fechaVinculacion: item.fechaVinculacion.toISOString()
    });
  }

  return {
    id: grupo.id,
    apellidoFamilia: grupo.apellidoFamilia,
    notas: grupo.notas,
    integrantes
  };
}

/**
 * Gestiona vínculos familiares (crear grupo familiar, renombrar, agregar integrante,
 * cambiar rol familiar o desvincular) dentro de IUnitOfWork.
 */
export class GestionarGrupoFamiliarUseCase
  implements
    UseCase<GestionarGrupoFamiliarInput, GestionarGrupoFamiliarOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: GestionarGrupoFamiliarInput
  ): Promise<GestionarGrupoFamiliarOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta gestionar el grupo familiar."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede modificar grupos familiares."
        );
      }
      if (!ROLES_GESTORES_FAMILIA.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para gestionar grupos familiares."
        );
      }

      const personaBase = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!personaBase) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona para vincular con un grupo familiar."
        );
      }

      const op = entrada.operacion;

      if (op.accion === "CREAR_GRUPO") {
        const yaPertenece =
          await repos.grupoFamiliarRepository.buscarPorPersonaId(
            personaBase.id
          );
        if (yaPertenece) {
          throw new DomainError(
            "INTEGRANTE_FAMILIA_DUPLICADO",
            `${personaBase.nombreCompleto} ya pertenece al grupo familiar "${yaPertenece.apellidoFamilia}".`
          );
        }

        const nuevoGrupo = new GrupoFamiliar({
          apellidoFamilia: op.apellidoFamilia,
          notas: op.notas ?? null
        });
        nuevoGrupo.agregarIntegrante(
          personaBase.id,
          op.rolInicial as RolFamiliar
        );

        await repos.grupoFamiliarRepository.guardar(nuevoGrupo);
        const detalle = await hidratarGrupoFamiliar(nuevoGrupo, repos);
        return {
          grupoFamiliar: detalle,
          mensaje: `¡Familia "${nuevoGrupo.apellidoFamilia}" creada correctamente!`
        };
      }

      const grupo = await repos.grupoFamiliarRepository.buscarPorId(
        op.grupoFamiliarId
      );
      if (!grupo) {
        throw new DomainError(
          "GRUPO_FAMILIAR_NO_ENCONTRADO",
          "No se encontró el grupo familiar indicado."
        );
      }

      if (op.accion === "RENOMBRAR_GRUPO") {
        grupo.actualizarDatos({
          apellidoFamilia: op.apellidoFamilia,
          notas: op.notas
        });
        await repos.grupoFamiliarRepository.guardar(grupo);
        const detalle = await hidratarGrupoFamiliar(grupo, repos);
        return {
          grupoFamiliar: detalle,
          mensaje: `Grupo familiar actualizado a "${grupo.apellidoFamilia}".`
        };
      }

      if (op.accion === "AGREGAR_INTEGRANTE") {
        const personaVinculada: Persona | null =
          await repos.personaRepository.buscarPorId(op.personaVinculadaId);
        if (!personaVinculada) {
          throw new DomainError(
            "PERSONA_NO_ENCONTRADA",
            "No se encontró la persona que querés sumar a la familia."
          );
        }

        // Si ya estaba en otro grupo distinto, advertimos en español claro
        const otroGrupo =
          await repos.grupoFamiliarRepository.buscarPorPersonaId(
            personaVinculada.id
          );
        if (otroGrupo && otroGrupo.id !== grupo.id) {
          throw new DomainError(
            "INTEGRANTE_FAMILIA_DUPLICADO",
            `${personaVinculada.nombreCompleto} ya figura en el grupo familiar "${otroGrupo.apellidoFamilia}". Desvinculalo primero si querés moverlo.`
          );
        }

        grupo.agregarIntegrante(
          personaVinculada.id,
          op.rolFamiliar as RolFamiliar
        );
        await repos.grupoFamiliarRepository.guardar(grupo);
        const detalle = await hidratarGrupoFamiliar(grupo, repos);
        return {
          grupoFamiliar: detalle,
          mensaje: `${personaVinculada.nombreCompleto} fue vinculado/a a la familia "${grupo.apellidoFamilia}".`
        };
      }

      if (op.accion === "AGREGAR_INTEGRANTES_MASIVO") {
        let agregados = 0;
        let movidos = 0;
        const conflictos: string[] = [];

        for (const item of op.integrantes) {
          const personaVinculada = await repos.personaRepository.buscarPorId(
            item.personaId
          );
          if (!personaVinculada) continue;
          if (grupo.integrantes.some((i) => i.personaId === personaVinculada.id)) {
            continue;
          }

          const otroGrupo =
            await repos.grupoFamiliarRepository.buscarPorPersonaId(
              personaVinculada.id
            );
          if (otroGrupo && otroGrupo.id !== grupo.id) {
            if (!op.moverSiEstabaEnOtraFamilia) {
              conflictos.push(
                `${personaVinculada.nombreCompleto} (en "${otroGrupo.apellidoFamilia}")`
              );
              continue;
            }
            otroGrupo.quitarIntegrante(personaVinculada.id);
            if (otroGrupo.integrantes.length === 0) {
              await repos.grupoFamiliarRepository.eliminar(otroGrupo.id);
            } else {
              await repos.grupoFamiliarRepository.guardar(otroGrupo);
            }
            movidos += 1;
          }

          grupo.agregarIntegrante(
            personaVinculada.id,
            item.rolFamiliar as RolFamiliar
          );
          agregados += 1;
        }

        if (agregados === 0 && conflictos.length > 0) {
          throw new DomainError(
            "INTEGRANTE_FAMILIA_DUPLICADO",
            `Ya pertenecen a otra familia: ${conflictos.join(", ")}. Activá la opción "Mover desde su familia anterior" si querés reubicarlos.`
          );
        }

        await repos.grupoFamiliarRepository.guardar(grupo);
        const detalle = await hidratarGrupoFamiliar(grupo, repos);
        const sufijoMovidos =
          movidos > 0
            ? ` (${movidos} movido${movidos === 1 ? "" : "s"} desde otra familia)`
            : "";
        const sufijoOmitidos =
          conflictos.length > 0
            ? `. Omitidos por pertenecer a otra familia: ${conflictos.join(", ")}.`
            : "";
        return {
          grupoFamiliar: detalle,
          mensaje:
            agregados === 1
              ? `Se sumó 1 integrante a "${grupo.apellidoFamilia}"${sufijoMovidos}${sufijoOmitidos}`
              : `Se sumaron ${agregados} integrantes a "${grupo.apellidoFamilia}"${sufijoMovidos}${sufijoOmitidos}`
        };
      }

      if (op.accion === "ACTUALIZAR_ROL") {
        grupo.actualizarRolIntegrante(
          op.personaVinculadaId,
          op.rolFamiliar as RolFamiliar
        );
        await repos.grupoFamiliarRepository.guardar(grupo);
        const detalle = await hidratarGrupoFamiliar(grupo, repos);
        return {
          grupoFamiliar: detalle,
          mensaje: "Rol familiar actualizado correctamente."
        };
      }

      // QUITAR_INTEGRANTE
      grupo.quitarIntegrante(op.personaVinculadaId);
      if (grupo.integrantes.length === 0) {
        await repos.grupoFamiliarRepository.eliminar(grupo.id);
        return {
          grupoFamiliar: null,
          mensaje: "Integrante desvinculado y grupo familiar vacío cerrado."
        };
      }

      await repos.grupoFamiliarRepository.guardar(grupo);
      const grupoRestante =
        await repos.grupoFamiliarRepository.buscarPorPersonaId(personaBase.id);
      const detalle = grupoRestante
        ? await hidratarGrupoFamiliar(grupoRestante, repos)
        : null;
      return {
        grupoFamiliar: detalle,
        mensaje: "Integrante desvinculado del grupo familiar."
      };
    });
  }
}
