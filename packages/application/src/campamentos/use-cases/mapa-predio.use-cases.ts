import {
  ActualizarLienzoMapaInputDto,
  ActualizarPinMapaInputDto,
  CrearPinMapaInputDto,
  MapaPredioPinDto,
  MapaPredioResponseDto
} from "@sami/contracts";
import { DomainError, validarPinMapaPredio } from "@sami/domain";
import {
  ICampamentoMapaStoragePort,
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork,
  MapaPredioPersistido
} from "../ports/campamentos-store.port";

function toPublicMapaResponse(mapa: MapaPredioPersistido): MapaPredioResponseDto {
  return {
    mapaModo: mapa.mapaModo,
    mapaPredioUrl: mapa.mapaPredioUrl,
    mapaPredioActualizadoEn: mapa.mapaPredioActualizadoEn,
    mapaElementos: mapa.mapaElementos,
    mapaConfig: mapa.mapaConfig,
    pines: mapa.pines
  };
}

export class MapaPredioCampamentoUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly storage: ICampamentoMapaStoragePort,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async obtenerMapa(
    campamentoId: string
  ): Promise<MapaPredioResponseDto> {
    const mapa = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.obtenerMapaPredio(campamentoId)
    );
    return toPublicMapaResponse(mapa);
  }

  public async actualizarLienzo(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: ActualizarLienzoMapaInputDto;
  }): Promise<MapaPredioResponseDto> {
    const resultado = await this.uow.ejecutarEnTransaccion(
      async ({ store }) => {
        await store.actualizarMapaLienzo(params.campamentoId, {
          ...(params.datos.mapaModo !== undefined
            ? { mapaModo: params.datos.mapaModo }
            : {}),
          ...(params.datos.mapaElementos !== undefined
            ? { mapaElementos: params.datos.mapaElementos }
            : {}),
          ...(params.datos.mapaConfig !== undefined
            ? { mapaConfig: params.datos.mapaConfig }
            : {})
        });
        return store.obtenerMapaPredio(params.campamentoId);
      }
    );

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_MAPA_LIENZO_ACTUALIZADO",
      entidad: "Campamento",
      entidadId: params.campamentoId,
      resumen: `Se actualizó el lienzo del mapa del predio (${resultado.mapaModo}, ${resultado.mapaElementos.length} elementos).`
    });

    return toPublicMapaResponse(resultado);
  }

  public async subirImagen(params: {
    campamentoId: string;
    actorUsuarioId: string;
    buffer: Uint8Array;
    contentType: string;
    extension: string;
  }): Promise<MapaPredioResponseDto> {
    const subida = await this.storage.subirImagenMapa({
      campamentoId: params.campamentoId,
      buffer: params.buffer,
      contentType: params.contentType,
      extension: params.extension
    });

    let pathAnterior: string | null = null;
    try {
      const resultado = await this.uow.ejecutarEnTransaccion(
        async ({ store }) => {
          const actual = await store.obtenerMapaPredio(params.campamentoId);
          pathAnterior = actual.mapaPredioPath;
          const ahora = new Date();
          await store.actualizarMapaImagen(params.campamentoId, {
            mapaPredioUrl: subida.url,
            mapaPredioPath: subida.path,
            mapaPredioActualizadoEn: ahora
          });
          return store.obtenerMapaPredio(params.campamentoId);
        }
      );

      if (pathAnterior && pathAnterior !== subida.path) {
        await this.storage.eliminarImagenMapa(pathAnterior);
      }

      await this.auditoria?.registrar({
        usuarioId: params.actorUsuarioId,
        modulo: "CAMPAMENTOS",
        accion: "CAMPAMENTO_MAPA_IMAGEN_ACTUALIZADA",
        entidad: "Campamento",
        entidadId: params.campamentoId,
        resumen: "Se actualizó la imagen del mapa del predio."
      });

      return toPublicMapaResponse(resultado);
    } catch (error) {
      await this.storage.eliminarImagenMapa(subida.path);
      throw error;
    }
  }

  public async eliminarImagen(params: {
    campamentoId: string;
    actorUsuarioId: string;
    limpiarPines: boolean;
  }): Promise<MapaPredioResponseDto> {
    let pathAnterior: string | null = null;
    const resultado = await this.uow.ejecutarEnTransaccion(
      async ({ store }) => {
        const actual = await store.obtenerMapaPredio(params.campamentoId);
        pathAnterior = actual.mapaPredioPath;
        await store.actualizarMapaImagen(params.campamentoId, {
          mapaPredioUrl: null,
          mapaPredioPath: null,
          mapaPredioActualizadoEn: null,
          limpiarPines: params.limpiarPines
        });
        return store.obtenerMapaPredio(params.campamentoId);
      }
    );

    if (pathAnterior) {
      await this.storage.eliminarImagenMapa(pathAnterior);
    }

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_MAPA_IMAGEN_ELIMINADA",
      entidad: "Campamento",
      entidadId: params.campamentoId,
      resumen: params.limpiarPines
        ? "Se eliminó la imagen y todos los pines del mapa del predio."
        : "Se eliminó la imagen del mapa del predio (conservando los pines)."
    });

    return toPublicMapaResponse(resultado);
  }

  public async crearPin(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: CrearPinMapaInputDto;
  }): Promise<MapaPredioPinDto> {
    const creado = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const [actual, grupos] = await Promise.all([
        store.obtenerMapaPredio(params.campamentoId),
        store.listarGrupos(params.campamentoId)
      ]);

      let grupoTipo: string | null | undefined;
      if (params.datos.tipo === "HABITACION") {
        const grupo = grupos.find((g) => g.id === params.datos.grupoId);
        if (!grupo) {
          throw new DomainError(
            "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
            "La habitación seleccionada no pertenece a este campamento."
          );
        }
        grupoTipo = grupo.tipo;
      }

      const normalizado = validarPinMapaPredio({
        tipo: params.datos.tipo,
        titulo: params.datos.titulo,
        nota: params.datos.nota ?? null,
        iconoPersonalizado: params.datos.iconoPersonalizado ?? null,
        colorHex: params.datos.colorHex ?? null,
        xPct: params.datos.xPct,
        yPct: params.datos.yPct,
        grupoId: params.datos.grupoId ?? null,
        grupoTipo,
        pinesExistentes: actual.pines.map((p) => ({
          id: p.id,
          tipo: p.tipo,
          grupoId: p.grupoId
        }))
      });

      return store.crearPinMapa(params.campamentoId, normalizado);
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_MAPA_PIN_CREADO",
      entidad: "CampamentoMapaPin",
      entidadId: creado.id,
      resumen: `Se ubicó el pin "${creado.titulo}" (${creado.tipo}) en el mapa.`
    });

    return creado;
  }

  public async actualizarPin(params: {
    campamentoId: string;
    pinId: string;
    actorUsuarioId: string;
    datos: ActualizarPinMapaInputDto;
  }): Promise<MapaPredioPinDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const [actual, grupos] = await Promise.all([
        store.obtenerMapaPredio(params.campamentoId),
        store.listarGrupos(params.campamentoId)
      ]);

      const existente = actual.pines.find((p) => p.id === params.pinId);
      if (!existente) {
        throw new DomainError(
          "PIN_MAPA_NO_ENCONTRADO",
          "No se encontró el pin solicitado en este campamento."
        );
      }

      const tipoFinal = params.datos.tipo ?? existente.tipo;
      const grupoIdFinal =
        tipoFinal === "HABITACION"
          ? params.datos.grupoId !== undefined
            ? params.datos.grupoId
            : existente.grupoId
          : null;

      let grupoTipo: string | null | undefined;
      if (tipoFinal === "HABITACION") {
        const grupo = grupos.find((g) => g.id === grupoIdFinal);
        if (!grupo) {
          throw new DomainError(
            "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
            "La habitación seleccionada no pertenece a este campamento."
          );
        }
        grupoTipo = grupo.tipo;
      }

      const normalizado = validarPinMapaPredio({
        tipo: tipoFinal,
        titulo: params.datos.titulo ?? existente.titulo,
        nota:
          params.datos.nota !== undefined ? params.datos.nota : existente.nota,
        iconoPersonalizado:
          params.datos.iconoPersonalizado !== undefined
            ? params.datos.iconoPersonalizado
            : existente.iconoPersonalizado,
        colorHex:
          params.datos.colorHex !== undefined
            ? params.datos.colorHex
            : existente.colorHex,
        xPct: params.datos.xPct ?? existente.xPct,
        yPct: params.datos.yPct ?? existente.yPct,
        grupoId: grupoIdFinal,
        grupoTipo,
        pinesExistentes: actual.pines.map((p) => ({
          id: p.id,
          tipo: p.tipo,
          grupoId: p.grupoId
        })),
        excluirPinId: existente.id
      });

      return store.actualizarPinMapa(
        params.campamentoId,
        params.pinId,
        normalizado
      );
    });
  }

  public async eliminarPin(params: {
    campamentoId: string;
    pinId: string;
    actorUsuarioId: string;
  }): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const actual = await store.obtenerMapaPredio(params.campamentoId);
      const existente = actual.pines.find((p) => p.id === params.pinId);
      if (!existente) {
        throw new DomainError(
          "PIN_MAPA_NO_ENCONTRADO",
          "No se encontró el pin solicitado en este campamento."
        );
      }
      await store.eliminarPinMapa(params.campamentoId, params.pinId);
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_MAPA_PIN_ELIMINADO",
      entidad: "CampamentoMapaPin",
      entidadId: params.pinId,
      resumen: "Se eliminó un pin del mapa del predio."
    });

    return { ok: true };
  }
}
