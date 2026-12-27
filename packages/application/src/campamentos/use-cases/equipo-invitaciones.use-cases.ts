import {
  AceptarInvitacionExternaCampamentoInputDto,
  AuthResponseDto,
  CrearInvitacionExternaCampamentoInputDto,
  EstadoVinculacionDto,
  InvitacionExternaCampamentoDto,
  InvitacionExternaPublicaDto,
  RolEquipoCampamentoDto,
  RolSistema
} from "@sami/contracts";
import {
  DomainError,
  EstadoVinculacion,
  InvitacionExternaCampamento,
  RolEquipoCampamento
} from "@sami/domain";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { ITokenService } from "../../ports/token-service.port";
import {
  CampamentosEquipoItemDetalle,
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork
} from "../ports/campamentos-store.port";

function generarTokenSeguro(): string {
  const bytes = new Uint8Array(24);
  const g = globalThis as {
    crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
  };
  if (g.crypto && typeof g.crypto.getRandomValues === "function") {
    g.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export class EquipoInvitacionesCampamentoUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async listarEquipo(
    campamentoId: string
  ): Promise<CampamentosEquipoItemDetalle[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarEquipo(campamentoId)
    );
  }

  public async asignarMiembro(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento: RolEquipoCampamentoDto;
    activo?: boolean;
    actorUsuarioId: string;
  }): Promise<CampamentosEquipoItemDetalle> {
    const res = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.asignarMiembroEquipo({
        campamentoId: params.campamentoId,
        usuarioId: params.usuarioId,
        rolCampamento: params.rolCampamento,
        activo: params.activo ?? true
      })
    );
    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_EQUIPO_ASIGNADO",
      entidad: "EquipoCampamento",
      entidadId: res.id,
      resumen: `Usuario ${res.email} asignado como ${res.rolCampamento}.`
    });
    return res;
  }

  public async actualizarMiembro(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento?: RolEquipoCampamentoDto;
    activo?: boolean;
    actorUsuarioId: string;
  }): Promise<CampamentosEquipoItemDetalle> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      if (
        (params.activo === false ||
          (params.rolCampamento &&
            params.rolCampamento !== "ADMIN_CAMPAMENTO")) &&
        (await store.contarAdminsCampamento(params.campamentoId)) <= 1
      ) {
        const equipo = await store.listarEquipo(params.campamentoId);
        const actual = equipo.find((e) => e.usuarioId === params.usuarioId);
        if (actual?.rolCampamento === "ADMIN_CAMPAMENTO" && actual.activo) {
          throw new DomainError(
            "CAMPAMENTO_INVALIDO",
            "No podés quitar ni degradar al único administrador activo del campamento."
          );
        }
      }
      return store.actualizarMiembroEquipo({
        campamentoId: params.campamentoId,
        usuarioId: params.usuarioId,
        rolCampamento: params.rolCampamento,
        activo: params.activo
      });
    });
  }

  public async quitarMiembro(params: {
    campamentoId: string;
    usuarioId: string;
    actorUsuarioId: string;
  }): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const equipo = await store.listarEquipo(params.campamentoId);
      const actual = equipo.find((e) => e.usuarioId === params.usuarioId);
      if (
        actual?.rolCampamento === "ADMIN_CAMPAMENTO" &&
        actual.activo &&
        (await store.contarAdminsCampamento(params.campamentoId)) <= 1
      ) {
        throw new DomainError(
          "CAMPAMENTO_INVALIDO",
          "No podés quitar al único administrador activo del campamento."
        );
      }
      await store.quitarMiembroEquipo(params.campamentoId, params.usuarioId);
    });
    return { ok: true };
  }

  public async crearInvitacionExterna(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: CrearInvitacionExternaCampamentoInputDto;
  }): Promise<InvitacionExternaCampamentoDto & { token: string }> {
    const token = generarTokenSeguro();
    const expiraEn = new Date(
      Date.now() + (params.datos.diasVigencia ?? 7) * 24 * 60 * 60 * 1000
    );

    const creada = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.crearInvitacionExterna({
        campamentoId: params.campamentoId,
        email: params.datos.email,
        rolCampamento: params.datos.rolCampamento,
        token,
        expiraEn,
        creadaPorUsuarioId: params.actorUsuarioId
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_INVITACION_EXTERNA_CREADA",
      entidad: "InvitacionExternaCampamento",
      entidadId: creada.id,
      resumen: `Invitación externa emitida para ${creada.email} (${creada.rolCampamento}).`
    });

    return { ...creada, token };
  }

  public async listarInvitaciones(
    campamentoId: string
  ): Promise<InvitacionExternaCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarInvitacionesExternas(campamentoId)
    );
  }

  public async revocarInvitacion(params: {
    campamentoId: string;
    invitacionId: string;
    actorUsuarioId: string;
  }): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.revocarInvitacionExterna(params.campamentoId, params.invitacionId)
    );
    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_INVITACION_EXTERNA_REVOCADA",
      entidad: "InvitacionExternaCampamento",
      entidadId: params.invitacionId,
      resumen: "Invitación externa revocada."
    });
    return { ok: true };
  }

  public async obtenerInvitacionPublica(
    token: string
  ): Promise<InvitacionExternaPublicaDto> {
    const inv = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.obtenerInvitacionPorToken(token.trim())
    );
    if (!inv) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la invitación solicitada."
      );
    }

    const ahora = new Date();
    let estado: InvitacionExternaPublicaDto["estado"] = "VIGENTE";
    if (inv.revocada) estado = "REVOCADA";
    else if (inv.usadaEn) estado = "USADA";
    else if (inv.expiraEn.getTime() <= ahora.getTime()) estado = "EXPIRADA";

    return {
      campamentoId: inv.campamentoId,
      campamentoNombre: inv.campamentoNombre,
      rolCampamento: inv.rolCampamento,
      expiraEn: inv.expiraEn.toISOString(),
      estado
    };
  }

  public async aceptarInvitacion(params: {
    token: string;
    datos: AceptarInvitacionExternaCampamentoInputDto;
    usuarioAutenticadoId?: string | null;
  }): Promise<AuthResponseDto> {
    const usuario = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const inv = await store.obtenerInvitacionPorToken(params.token.trim());
      if (!inv) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró la invitación solicitada."
        );
      }

      const entidadInv = new InvitacionExternaCampamento({
        id: inv.id,
        campamentoId: inv.campamentoId,
        email: inv.email,
        rolCampamento: inv.rolCampamento as RolEquipoCampamento,
        token: inv.token,
        expiraEn: inv.expiraEn,
        creadaPorUsuarioId: inv.creadaPorUsuarioId,
        usadaEn: inv.usadaEn,
        revocada: inv.revocada
      });
      entidadInv.validarParaAceptar(new Date());

      const camp = await store.obtenerCampamentoDominio(inv.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "El campamento asociado a esta invitación ya no existe."
        );
      }
      camp.asegurarModificable();

      const existentePorEmail = await store.buscarUsuarioPorEmail(inv.email);
      const usuarioExistenteId =
        existentePorEmail?.id ?? params.usuarioAutenticadoId ?? null;

      let passwordHash: string | undefined;
      if (!usuarioExistenteId) {
        if (!params.datos.password || params.datos.password.length < 8) {
          throw new DomainError(
            "INVITACION_EXTERNA_INVALIDA",
            "Ingresá una contraseña de al menos 8 caracteres para crear tu cuenta de colaborador."
          );
        }
        passwordHash = await this.passwordHasher.hash(params.datos.password);
      }

      return store.aceptarInvitacionYRegistrarStaff({
        invitacionId: inv.id,
        campamentoId: inv.campamentoId,
        rolCampamento: inv.rolCampamento,
        email: inv.email,
        passwordHash,
        iglesiaId: camp.iglesiaId,
        usuarioExistenteId
      });
    });

    const tokens = await this.tokenService.generarTokens({
      sub: usuario.usuarioId,
      email: usuario.email,
      rol: usuario.rol as RolSistema,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      estadoVinculacion: usuario.estadoVinculacion as EstadoVinculacion,
      esSuperAdmin: usuario.esSuperAdmin
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      usuario: {
        id: usuario.usuarioId,
        email: usuario.email,
        rol: usuario.rol as RolSistema,
        activo: true,
        esAncianoOPastor: false,
        esSuperAdmin: usuario.esSuperAdmin,
        personaId: usuario.personaId,
        iglesiaId: usuario.iglesiaId,
        proveedorAuth: "LOCAL",
        estadoVinculacion: usuario.estadoVinculacion as EstadoVinculacionDto,
        avatarUrl: null,
        accesoTotalCampamentos: false,
        campamentosAsignados: []
      }
    };
  }
}
