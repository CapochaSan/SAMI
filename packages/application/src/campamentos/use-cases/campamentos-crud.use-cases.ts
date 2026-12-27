import {
  ActualizarCampamentoInputDto,
  ActualizarEmergenciaCampamentoInputDto,
  CampamentoDto,
  CrearCampamentoInputDto,
  EstadoCampamentoDto
} from "@sami/contracts";
import {
  CampamentoFactory,
  CATEGORIAS_CRONOGRAMA_INICIALES,
  DomainError,
  EstadoCampamento,
  MontoMonetario
} from "@sami/domain";
import {
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork
} from "../ports/campamentos-store.port";

export class GestionCampamentosUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async listar(params: {
    usuarioId: string;
    iglesiaId: string | null;
    accesoTotal: boolean;
  }): Promise<Array<CampamentoDto & { rolCampamento: string }>> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarCampamentosParaUsuario(params)
    );
  }

  public async obtenerPorId(campamentoId: string): Promise<CampamentoDto> {
    const dto = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.obtenerCampamentoDto(campamentoId)
    );
    if (!dto) {
      throw new DomainError(
        "CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el campamento solicitado."
      );
    }
    return dto;
  }

  public async crear(params: {
    iglesiaId: string;
    actorUsuarioId: string;
    datos: CrearCampamentoInputDto;
  }): Promise<CampamentoDto> {
    const campamento = CampamentoFactory.crear({
      iglesiaId: params.iglesiaId,
      ministerioId: params.datos.ministerioId ?? null,
      nombre: params.datos.nombre,
      descripcion: params.datos.descripcion,
      lugar: params.datos.lugar,
      ubicacionUrl: params.datos.ubicacionUrl ?? null,
      coordenadas: params.datos.coordenadas ?? null,
      esGeneralIglesia: params.datos.esGeneralIglesia ?? true,
      sincronizarAgendaSami: params.datos.sincronizarAgendaSami ?? false,
      emergenciaInfo: params.datos.emergenciaInfo ?? null,
      fechaInicio: params.datos.fechaInicio,
      fechaFin: params.datos.fechaFin,
      horaInicio: params.datos.horaInicio ?? null,
      horaFin: params.datos.horaFin ?? null,
      costoBase: params.datos.costoBase,
      costoProfe: params.datos.costoProfe,
      permitirSolapamientoCronograma:
        params.datos.permitirSolapamientoCronograma ?? true,
      hitosCronogramaPorDia: params.datos.hitosCronogramaPorDia ?? null
    });

    const creado = await this.uow.ejecutarEnTransaccion(
      async ({ store, agendaSync }) => {
        if (campamento.sincronizarAgendaSami) {
          const reunionId = await agendaSync.sincronizarActividadEspecial({
            iglesiaId: params.iglesiaId,
            campamento,
            actorUsuarioId: params.actorUsuarioId
          });
          campamento.vincularReunionAgenda(reunionId);
        }
        return store.crearCampamento(
          campamento,
          CATEGORIAS_CRONOGRAMA_INICIALES
        );
      }
    );

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_CREADO",
      entidad: "Campamento",
      entidadId: creado.id,
      resumen: `Campamento "${creado.nombre}" creado.`
    });

    return creado;
  }

  public async actualizar(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: ActualizarCampamentoInputDto;
  }): Promise<CampamentoDto> {
    const actualizado = await this.uow.ejecutarEnTransaccion(
      async ({ store, agendaSync }) => {
        const campamento = await store.obtenerCampamentoDominio(
          params.campamentoId
        );
        if (!campamento) {
          throw new DomainError(
            "CAMPAMENTO_NO_ENCONTRADO",
            "No se encontró el campamento solicitado."
          );
        }

        const prevAgendaId = campamento.reunionAgendaId;
        campamento.actualizarDatos({
          nombre: params.datos.nombre,
          descripcion: params.datos.descripcion,
          lugar: params.datos.lugar,
          ubicacionUrl: params.datos.ubicacionUrl,
          coordenadas: params.datos.coordenadas,
          esGeneralIglesia: params.datos.esGeneralIglesia,
          sincronizarAgendaSami: params.datos.sincronizarAgendaSami,
          emergenciaInfo: params.datos.emergenciaInfo,
          ministerioId: params.datos.ministerioId,
          fechaInicio: params.datos.fechaInicio,
          fechaFin: params.datos.fechaFin,
          horaInicio: params.datos.horaInicio,
          horaFin: params.datos.horaFin,
          costoBase:
            params.datos.costoBase !== undefined
              ? MontoMonetario.desdeDecimal(params.datos.costoBase)
              : undefined,
          costoProfe:
            params.datos.costoProfe !== undefined
              ? MontoMonetario.desdeDecimal(params.datos.costoProfe)
              : undefined,
          permitirSolapamientoCronograma:
            params.datos.permitirSolapamientoCronograma
        });

        if (campamento.sincronizarAgendaSami) {
          const reunionId = await agendaSync.sincronizarActividadEspecial({
            iglesiaId: campamento.iglesiaId,
            campamento,
            actorUsuarioId: params.actorUsuarioId
          });
          campamento.vincularReunionAgenda(reunionId);
        } else if (prevAgendaId) {
          await agendaSync.desvincularOCancelar({
            reunionAgendaId: prevAgendaId,
            cancelar: false
          });
          campamento.vincularReunionAgenda(null);
        }

        return store.actualizarCampamento(campamento);
      }
    );

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_ACTUALIZADO",
      entidad: "Campamento",
      entidadId: actualizado.id,
      resumen: `Campamento "${actualizado.nombre}" actualizado.`
    });

    return actualizado;
  }

  public async cambiarEstado(params: {
    campamentoId: string;
    actorUsuarioId: string;
    estado: EstadoCampamentoDto;
  }): Promise<CampamentoDto> {
    const actualizado = await this.uow.ejecutarEnTransaccion(
      async ({ store, agendaSync }) => {
        const campamento = await store.obtenerCampamentoDominio(
          params.campamentoId
        );
        if (!campamento) {
          throw new DomainError(
            "CAMPAMENTO_NO_ENCONTRADO",
            "No se encontró el campamento solicitado."
          );
        }
        campamento.transicionarA(params.estado as EstadoCampamento);

        if (
          campamento.estado === EstadoCampamento.ARCHIVADO &&
          campamento.reunionAgendaId
        ) {
          await agendaSync.desvincularOCancelar({
            reunionAgendaId: campamento.reunionAgendaId,
            cancelar: true
          });
        }
        return store.actualizarCampamento(campamento);
      }
    );

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_ESTADO_CAMBIADO",
      entidad: "Campamento",
      entidadId: actualizado.id,
      resumen: `Campamento "${actualizado.nombre}" cambió a estado ${actualizado.estado}.`
    });

    return actualizado;
  }

  public async eliminar(params: {
    campamentoId: string;
    actorUsuarioId: string;
  }): Promise<{ ok: true }> {
    let nombre = "";
    await this.uow.ejecutarEnTransaccion(async ({ store, agendaSync }) => {
      const campamento = await store.obtenerCampamentoDominio(
        params.campamentoId
      );
      if (!campamento) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      nombre = campamento.nombre;
      if (campamento.reunionAgendaId) {
        await agendaSync.desvincularOCancelar({
          reunionAgendaId: campamento.reunionAgendaId,
          cancelar: true
        });
      }
      await store.eliminarCampamento(params.campamentoId);
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_ELIMINADO",
      entidad: "Campamento",
      entidadId: params.campamentoId,
      resumen: `Campamento "${nombre}" eliminado.`
    });

    return { ok: true };
  }

  public async obtenerEmergencia(
    campamentoId: string
  ): Promise<Record<string, unknown> | null> {
    const camp = await this.obtenerPorId(campamentoId);
    return camp.emergenciaInfo;
  }

  public async actualizarEmergencia(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: ActualizarEmergenciaCampamentoInputDto;
  }): Promise<CampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const campamento = await store.obtenerCampamentoDominio(
        params.campamentoId
      );
      if (!campamento) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      campamento.actualizarEmergenciaInfo(
        params.datos as unknown as Record<string, unknown>
      );
      return store.actualizarCampamento(campamento);
    });
  }
}
