import {
  ImportarPersonasLoteDto,
  ImportarPersonasLoteOutput,
  ImportarPersonasLoteSchema,
  ResultadoFilaImportacionDto
} from "@sami/contracts";
import {
  DomainError,
  Email,
  EstadoCivil,
  EstadoPersona,
  PermisoDenegadoError,
  Persona,
  PersonaFactory,
  RolEnMinisterio,
  RolSistema,
  Seguimiento,
  Sexo,
  Telefono,
  TipoIncorporacion,
  TipoSeguimiento,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_IMPORTADORES: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

export interface ImportarPersonasLoteInput {
  actorUsuarioId: string;
  datos: ImportarPersonasLoteDto;
}

function normalizarClaveNombre(nombre: string, apellido: string): string {
  return `${nombre.trim()} ${apellido.trim()}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Importación por lote flexible (Google Forms / Google Sheets / Excel / CSV).
 * - Soporta teléfono opcional (niños, adolescentes o personas sin celular propio).
 * - Deduplica por teléfono, correo o nombre completo normalizado.
 * - Opcionalmente asigna cada persona importada a un ministerio respetando RN-03.
 */
export class ImportarPersonasLoteUseCase
  implements UseCase<ImportarPersonasLoteInput, ImportarPersonasLoteOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ImportarPersonasLoteInput
  ): Promise<ImportarPersonasLoteOutput> {
    const validacion = ImportarPersonasLoteSchema.safeParse(entrada.datos);
    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Revisá los datos del archivo a importar."
      );
    }

    const {
      estadoPorDefecto,
      politicaDuplicados,
      ministerioId,
      rolEnMinisterio,
      filas
    } = validacion.data;

    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que realiza la importación."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta está inactiva y no puede importar registros."
        );
      }
      if (!ROLES_IMPORTADORES.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Solo Pastores/Administradores o Líderes de Ministerio pueden importar personas por lote."
        );
      }

      const ministerioDestino = ministerioId
        ? await repos.ministerioRepository.buscarPorId(ministerioId)
        : null;
      if (ministerioId && !ministerioDestino) {
        throw new DomainError(
          "MINISTERIO_NO_ENCONTRADO",
          "No se encontró el ministerio seleccionado para la importación."
        );
      }

      const existentes = await repos.personaRepository.listarTodas();
      const porTelefono = new Map<string, Persona>();
      const porEmail = new Map<string, Persona>();
      const porNombre = new Map<string, Persona>();

      for (const p of existentes) {
        if (p.telefono) porTelefono.set(p.telefono.valor, p);
        if (p.email) porEmail.set(p.email.valor, p);
        porNombre.set(normalizarClaveNombre(p.nombre, p.apellido), p);
      }

      const resultados: ResultadoFilaImportacionDto[] = [];
      let creadas = 0;
      let actualizadas = 0;
      let omitidas = 0;
      let conError = 0;
      let asignadasAMinisterio = 0;
      let ministerioModificado = false;
      const ahora = new Date();

      for (let i = 0; i < filas.length; i += 1) {
        const fila = filas[i]!;
        const nombreCompleto = `${fila.nombre.trim()} ${fila.apellido.trim()}`;

        try {
          const telefonoVO = Telefono.crearOpcional(fila.telefono);
          const emailVO = Email.crearOpcional(fila.email);
          const claveNombre = normalizarClaveNombre(fila.nombre, fila.apellido);

          const existente =
            (telefonoVO ? porTelefono.get(telefonoVO.valor) : undefined) ??
            (emailVO ? porEmail.get(emailVO.valor) : undefined) ??
            porNombre.get(claveNombre);

          let personaObjetivo: Persona;
          let estadoFila: ResultadoFilaImportacionDto["estado"] = "CREADO";
          let detalleFila = "";

          if (existente) {
            personaObjetivo = existente;

            if (politicaDuplicados === "ACTUALIZAR_FALTANTES") {
              const puedeActualizarTel =
                !existente.telefono &&
                telefonoVO !== null &&
                !porTelefono.has(telefonoVO.valor);
              const puedeActualizarEmail =
                !existente.email &&
                emailVO !== null &&
                !porEmail.has(emailVO.valor);

              const hayCambios =
                puedeActualizarTel ||
                puedeActualizarEmail ||
                (!existente.fechaNacimiento && fila.fechaNacimiento !== null) ||
                (!existente.sexo && fila.sexo !== null) ||
                (!existente.estadoCivil && fila.estadoCivil !== null) ||
                (!existente.fechaBautismo && fila.fechaBautismo !== null) ||
                (!existente.iglesiaOrigen && fila.iglesiaOrigen !== null);

              if (hayCambios) {
                const seg = existente.actualizarDatosPersonales({
                  telefono: puedeActualizarTel ? telefonoVO : undefined,
                  email: puedeActualizarEmail ? emailVO : undefined,
                  fechaNacimiento:
                    !existente.fechaNacimiento && fila.fechaNacimiento
                      ? fila.fechaNacimiento
                      : undefined,
                  sexo:
                    !existente.sexo && fila.sexo
                      ? (fila.sexo as Sexo)
                      : undefined,
                  estadoCivil:
                    !existente.estadoCivil && fila.estadoCivil
                      ? (fila.estadoCivil as EstadoCivil)
                      : undefined,
                  fechaBautismo:
                    !existente.fechaBautismo && fila.fechaBautismo
                      ? fila.fechaBautismo
                      : undefined,
                  iglesiaOrigen:
                    !existente.iglesiaOrigen && fila.iglesiaOrigen
                      ? fila.iglesiaOrigen
                      : undefined,
                  autorId: actor.id,
                  nota:
                    fila.nota ??
                    "Datos completados automáticamente mediante importación por lote."
                });
                await repos.personaRepository.guardar(existente);
                await repos.seguimientoRepository.guardar(seg);
                if (puedeActualizarTel && telefonoVO) {
                  porTelefono.set(telefonoVO.valor, existente);
                }
                if (puedeActualizarEmail && emailVO) {
                  porEmail.set(emailVO.valor, existente);
                }
                estadoFila = "ACTUALIZADO";
                detalleFila = "Ya existía; se completaron datos faltantes.";
                actualizadas += 1;
              } else {
                estadoFila = "OMITIDO";
                detalleFila = "Ya existía con datos completos.";
                omitidas += 1;
              }
            } else {
              estadoFila = "OMITIDO";
              detalleFila = "Ya existía en el directorio (omitido).";
              omitidas += 1;
            }
          } else {
            const estadoDestino = (fila.estado ??
              estadoPorDefecto) as EstadoPersona;

            if (estadoDestino === EstadoPersona.MIEMBRO_BAUTIZADO) {
              const { persona, seguimientoAlta } =
                PersonaFactory.crearMiembroDirecto({
                  nombre: fila.nombre,
                  apellido: fila.apellido,
                  telefono: telefonoVO,
                  email: emailVO,
                  fechaVisita: fila.fechaVisita ?? null,
                  fechaNacimiento: fila.fechaNacimiento ?? null,
                  sexo: (fila.sexo as Sexo | null) ?? null,
                  estadoCivil: (fila.estadoCivil as EstadoCivil | null) ?? null,
                  tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
                  fechaBautismo: fila.fechaBautismo ?? null,
                  iglesiaOrigen: fila.iglesiaOrigen ?? null,
                  aprobadorId: actor.id,
                  notaPastoral:
                    fila.nota ??
                    "Miembro bautizado cargado mediante importación por lote.",
                  fechaRegistro: ahora
                });
              await repos.personaRepository.guardar(persona);
              await repos.seguimientoRepository.guardar(seguimientoAlta);
              personaObjetivo = persona;
            } else {
              const { persona, seguimientoInicial } =
                PersonaFactory.crearVisitanteNuevo({
                  nombre: fila.nombre,
                  apellido: fila.apellido,
                  telefono: telefonoVO,
                  email: emailVO,
                  fechaVisita: fila.fechaVisita ?? ahora,
                  fechaNacimiento: fila.fechaNacimiento ?? null,
                  autorId: actor.id,
                  notaSeguimientoInicial:
                    fila.nota ??
                    "Persona registrada mediante importación por lote."
                });

              const seguimientosAGuardar: Seguimiento[] = [seguimientoInicial];

              if (fila.sexo || fila.estadoCivil) {
                const segDatos = persona.actualizarDatosPersonales({
                  sexo: (fila.sexo as Sexo | null) ?? undefined,
                  estadoCivil:
                    (fila.estadoCivil as EstadoCivil | null) ?? undefined,
                  autorId: actor.id,
                  nota: "Datos demográficos cargados en la importación por lote."
                });
                seguimientosAGuardar.push(segDatos);
              }

              if (
                estadoDestino === EstadoPersona.ASISTENTE_RECURRENTE ||
                estadoDestino === EstadoPersona.EN_DISCIPULADO
              ) {
                const segEtapa = persona.avanzarEtapaEspiritual({
                  destino: estadoDestino,
                  autorId: actor.id,
                  nota: "Vínculo asignado durante la importación por lote."
                });
                seguimientosAGuardar.push(segEtapa);
              }

              await repos.personaRepository.guardar(persona);
              for (const seg of seguimientosAGuardar) {
                await repos.seguimientoRepository.guardar(seg);
              }
              personaObjetivo = persona;
            }

            if (personaObjetivo.telefono) {
              porTelefono.set(personaObjetivo.telefono.valor, personaObjetivo);
            }
            if (personaObjetivo.email) {
              porEmail.set(personaObjetivo.email.valor, personaObjetivo);
            }
            porNombre.set(claveNombre, personaObjetivo);
            estadoFila = "CREADO";
            detalleFila = "Registrado correctamente.";
            creadas += 1;
          }

          // Asignación opcional al ministerio seleccionado
          if (
            ministerioDestino &&
            !ministerioDestino.tieneIntegranteActivo(personaObjetivo.id)
          ) {
            try {
              ministerioDestino.incorporarMiembro(personaObjetivo, {
                rolEnMinisterio: rolEnMinisterio as RolEnMinisterio,
                asignadoPorId: actor.id,
                fechaAsignacion: ahora
              });
              const segMin = new Seguimiento({
                personaId: personaObjetivo.id,
                tipo: TipoSeguimiento.ASIGNACION_MINISTERIO,
                fecha: ahora,
                autorId: actor.id,
                nota: `Sumado a "${ministerioDestino.nombre}" durante la importación por lote.`,
                estadoAnterior: personaObjetivo.estado,
                estadoNuevo: personaObjetivo.estado,
                completado: true,
                fechaCompletado: ahora
              });
              await repos.seguimientoRepository.guardar(segMin);
              ministerioModificado = true;
              asignadasAMinisterio += 1;
              detalleFila += ` Sumado a ${ministerioDestino.nombre}.`;
            } catch (errMin) {
              const motivo =
                errMin instanceof Error ? errMin.message : "Restricción RN-03.";
              detalleFila += ` (No se asignó al ministerio: ${motivo})`;
            }
          }

          resultados.push({
            indice: i + 1,
            nombreCompleto,
            estado: estadoFila,
            detalle: detalleFila.trim(),
            personaId: personaObjetivo.id
          });
        } catch (err) {
          conError += 1;
          resultados.push({
            indice: i + 1,
            nombreCompleto,
            estado: "ERROR",
            detalle:
              err instanceof Error
                ? err.message
                : "No pudimos procesar esta fila."
          });
        }
      }

      if (ministerioDestino && ministerioModificado) {
        await repos.ministerioRepository.guardar(ministerioDestino);
      }

      const partesResumen: string[] = [];
      if (creadas > 0) partesResumen.push(`${creadas} creada(s)`);
      if (actualizadas > 0)
        partesResumen.push(`${actualizadas} actualizada(s)`);
      if (omitidas > 0) partesResumen.push(`${omitidas} omitida(s)`);
      if (asignadasAMinisterio > 0 && ministerioDestino) {
        partesResumen.push(
          `${asignadasAMinisterio} sumada(s) a ${ministerioDestino.nombre}`
        );
      }
      if (conError > 0) partesResumen.push(`${conError} con error`);

      return {
        totalProcesadas: filas.length,
        creadas,
        actualizadas,
        omitidas,
        conError,
        asignadasAMinisterio,
        mensaje: `Importación finalizada: ${partesResumen.join(" · ") || "sin cambios"}.`,
        resultados
      };
    });
  }
}
