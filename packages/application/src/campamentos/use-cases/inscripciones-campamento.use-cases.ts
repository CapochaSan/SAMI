import {
  ActualizarHabitacionInscripcionInputDto,
  ActualizarIdentidadInscripcionInputDto,
  ActualizarInscripcionCampamentoInputDto,
  ActualizarSaludInscripcionInputDto,
  CrearInscripcionFlexibleInputDto,
  ImportarInscripcionesLoteInputDto,
  PersonaDisponibleCampamentoDto,
  sanitizePhone
} from "@sami/contracts";
import { DomainError } from "@sami/domain";
import {
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork,
  InscripcionDetallePersistida
} from "../ports/campamentos-store.port";

export class InscripcionesCampamentoUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async buscarPersonasDisponibles(
    campamentoId: string,
    q?: string
  ): Promise<PersonaDisponibleCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.buscarPersonasDisponibles({ campamentoId, q })
    );
  }

  public async listar(
    campamentoId: string
  ): Promise<InscripcionDetallePersistida[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarInscripcionesDetalle(campamentoId)
    );
  }

  public async crear(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: CrearInscripcionFlexibleInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const creada = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();

      if (params.datos.personaId) {
        const existe = await store.existeInscripcion(
          params.campamentoId,
          params.datos.personaId
        );
        if (existe) {
          throw new DomainError(
            "INSCRIPCION_DUPLICADA",
            "Esta persona ya se encuentra inscripta en este campamento."
          );
        }
      }

      // Saneamiento estricto: jamás copiar teléfono de emergencia al personal
      const datosSanitizados: CrearInscripcionFlexibleInputDto = {
        ...params.datos,
        contactoEmergenciaTelefono: sanitizePhone(
          params.datos.contactoEmergenciaTelefono
        ),
        personaNueva: params.datos.personaNueva
          ? {
              ...params.datos.personaNueva,
              telefono: sanitizePhone(params.datos.personaNueva.telefono),
              telefonoEmergencia: sanitizePhone(
                params.datos.personaNueva.telefonoEmergencia
              )
            }
          : undefined
      };

      return store.crearInscripcionYPersonaOpcional({
        campamentoId: params.campamentoId,
        datos: datosSanitizados,
        actorUsuarioId: params.actorUsuarioId
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_INSCRIPCION_CREADA",
      entidad: "InscripcionCampamento",
      entidadId: creada.id,
      resumen: `${creada.apellido} ${creada.nombre} inscripto/a como ${creada.rol}.`
    });

    return creada;
  }

  public async actualizar(params: {
    campamentoId: string;
    inscripcionId: string;
    actorUsuarioId: string;
    datos: ActualizarInscripcionCampamentoInputDto;
  }): Promise<InscripcionDetallePersistida> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarInscripcion({
        campamentoId: params.campamentoId,
        inscripcionId: params.inscripcionId,
        datos: params.datos
      });
    });
  }

  public async actualizarIdentidad(params: {
    campamentoId: string;
    inscripcionId: string;
    actorUsuarioId: string;
    datos: ActualizarIdentidadInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const res = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();

      const sanitized: ActualizarIdentidadInscripcionInputDto = {
        ...params.datos,
        ...(params.datos.telefono !== undefined
          ? { telefono: sanitizePhone(params.datos.telefono) }
          : {}),
        ...(params.datos.telefonoEmergencia !== undefined
          ? { telefonoEmergencia: sanitizePhone(params.datos.telefonoEmergencia) }
          : {})
      };

      return store.actualizarIdentidadPersonaDesdeInscripcion({
        campamentoId: params.campamentoId,
        inscripcionId: params.inscripcionId,
        datos: sanitized
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "PERSONA_ACTUALIZADA",
      entidad: "Persona",
      entidadId: res.actualizada.personaId,
      resumen: `Datos personales de ${res.actualizada.apellido} ${res.actualizada.nombre} actualizados desde campamento.`,
      snapshotAntes: res.antes,
      snapshotDespues: res.despues
    });

    return res.actualizada;
  }

  public async actualizarSalud(params: {
    campamentoId: string;
    inscripcionId: string;
    actorUsuarioId: string;
    datos: ActualizarSaludInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarSaludInscripcion({
        campamentoId: params.campamentoId,
        inscripcionId: params.inscripcionId,
        datos: params.datos
      });
    });
  }

  public async actualizarHabitacion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarHabitacionInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarHabitacionInscripcion({
        campamentoId: params.campamentoId,
        inscripcionId: params.inscripcionId,
        datos: params.datos
      });
    });
  }

  public async importarLote(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: ImportarInscripcionesLoteInputDto;
  }): Promise<{ creadas: number; yaInscriptas: number; errores: string[] }> {
    const errores: string[] = [];
    let creadas = 0;
    let yaInscriptas = 0;

    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();

      for (let i = 0; i < params.datos.filas.length; i++) {
        const fila = params.datos.filas[i]!;
        try {
          const dniLimpio = fila.dni?.replace(/\D/g, "") || null;
          const matchPersonaId = await store.buscarPersonaMatchImportacion({
            dni: dniLimpio,
            nombre: fila.nombre,
            apellido: fila.apellido,
            fechaNacimiento: fila.fechaNacimiento ?? null
          });

          if (matchPersonaId) {
            const ya = await store.existeInscripcion(
              params.campamentoId,
              matchPersonaId
            );
            if (ya) {
              yaInscriptas++;
              continue;
            }
            await store.crearInscripcionYPersonaOpcional({
              campamentoId: params.campamentoId,
              datos: {
                personaId: matchPersonaId,
                rol: fila.rol ?? "ACAMPANTE",
                asiste: true,
                obraSocial: fila.obraSocial ?? null,
                grupoSanguineo: fila.grupoSanguineo ?? null,
                alergias: fila.alergias ?? null,
                restriccionesAlimentarias: fila.restriccionesAlimentarias ?? null,
                menuEspecial: fila.menuEspecial ?? null,
                medicacion: fila.medicacion ?? null
              },
              actorUsuarioId: params.actorUsuarioId
            });
          } else {
            await store.crearInscripcionYPersonaOpcional({
              campamentoId: params.campamentoId,
              datos: {
                personaNueva: {
                  nombre: fila.nombre,
                  apellido: fila.apellido,
                  dni: dniLimpio,
                  fechaNacimiento: fila.fechaNacimiento ?? null,
                  sexo: fila.sexo ?? null,
                  telefono: sanitizePhone(fila.telefono),
                  domicilio: fila.domicilio ?? null,
                  tutorNombre: fila.tutorNombre ?? null,
                  telefonoEmergencia: sanitizePhone(fila.telefonoEmergencia)
                },
                rol: fila.rol ?? "ACAMPANTE",
                asiste: true,
                obraSocial: fila.obraSocial ?? null,
                grupoSanguineo: fila.grupoSanguineo ?? null,
                alergias: fila.alergias ?? null,
                restriccionesAlimentarias: fila.restriccionesAlimentarias ?? null,
                menuEspecial: fila.menuEspecial ?? null,
                medicacion: fila.medicacion ?? null
              },
              actorUsuarioId: params.actorUsuarioId
            });
          }
          creadas++;
        } catch (err) {
          errores.push(
            `Fila ${i + 1} (${fila.apellido} ${fila.nombre}): ${err instanceof Error ? err.message : "error inesperado"}`
          );
        }
      }
    });

    return { creadas, yaInscriptas, errores };
  }
}
