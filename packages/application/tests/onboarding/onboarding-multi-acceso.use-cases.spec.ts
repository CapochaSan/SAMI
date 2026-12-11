import { describe, expect, it } from "vitest";
import {
  CodigoVerificacionEmail,
  Email,
  EstadoInvitacion,
  EstadoVinculacion,
  ICodigoVerificacionRepository,
  Iglesia,
  IIglesiaRepository,
  IInvitacionIglesiaRepository,
  InvitacionIglesia,
  PermisoDenegadoError,
  ProveedorAuth,
  RolSistema,
  Usuario
} from "@sami/domain";
import {
  AceptarInvitacionUseCase,
  AutenticarConGoogleUseCase,
  CompletarRegistroConCodigoUseCase,
  GoogleUsuarioVerificado,
  IGoogleTokenVerifier,
  InicializarNuevaIglesiaUseCase,
  INotificationStrategy,
  InvitacionNotificacion,
  InvitarUsuarioAIglesiaUseCase,
  RevocarInvitacionUseCase,
  SolicitarCodigoRegistroUseCase
} from "../../src";
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryPersonaRepository,
  InMemoryUsuarioRepository
} from "../helpers/in-memory-auth.fakes";

class InMemoryIglesiaRepository implements IIglesiaRepository {
  private readonly items = new Map<string, Iglesia>();
  public async guardar(iglesia: Iglesia): Promise<void> {
    this.items.set(iglesia.id, iglesia);
  }
  public async buscarPorId(id: string): Promise<Iglesia | null> {
    return this.items.get(id) ?? null;
  }
  public async listarActivas(): Promise<Iglesia[]> {
    return [...this.items.values()].filter((i) => i.activo);
  }
}

class InMemoryInvitacionRepository implements IInvitacionIglesiaRepository {
  private readonly items = new Map<string, InvitacionIglesia>();
  public async guardar(inv: InvitacionIglesia): Promise<void> {
    this.items.set(inv.id, inv);
  }
  public async buscarPorId(id: string): Promise<InvitacionIglesia | null> {
    return this.items.get(id) ?? null;
  }
  public async buscarPorToken(token: string): Promise<InvitacionIglesia | null> {
    return (
      [...this.items.values()].find((i) => i.token === token) ?? null
    );
  }
  public async buscarPendientesPorEmail(
    email: Email
  ): Promise<InvitacionIglesia[]> {
    return [...this.items.values()].filter(
      (i) =>
        i.emailInvitado.equals(email) && i.estado === EstadoInvitacion.PENDIENTE
    );
  }
  public async listarPorIglesia(iglesiaId: string): Promise<InvitacionIglesia[]> {
    return [...this.items.values()].filter((i) => i.iglesiaId === iglesiaId);
  }
}

class InMemoryCodigoRepository implements ICodigoVerificacionRepository {
  private readonly items: CodigoVerificacionEmail[] = [];
  public async guardar(codigo: CodigoVerificacionEmail): Promise<void> {
    const idx = this.items.findIndex((c) => c.id === codigo.id);
    if (idx >= 0) {
      this.items[idx] = codigo;
    } else {
      this.items.push(codigo);
    }
  }
  public async buscarUltimoActivoPorEmail(
    email: Email
  ): Promise<CodigoVerificacionEmail | null> {
    const filtrados = this.items
      .filter((c) => c.email.equals(email) && !c.usado)
      .sort((a, b) => b.creadoEn.getTime() - a.creadoEn.getTime());
    return filtrados[0] ?? null;
  }
  public async contarSolicitudesRecientes(
    email: Email,
    desde: Date
  ): Promise<number> {
    return this.items.filter(
      (c) =>
        c.email.equals(email) && c.creadoEn.getTime() >= desde.getTime()
    ).length;
  }
}

class FakeNotificationStrategy implements INotificationStrategy {
  public ultimoCodigoEnviado: string | null = null;
  public ultimaInvitacion: InvitacionNotificacion | null = null;

  public async enviarRecordatorioCumpleanos(): Promise<void> {
    return;
  }
  public async enviarCodigoVerificacionEmail(
    _email: string,
    codigo: string
  ): Promise<void> {
    this.ultimoCodigoEnviado = codigo;
  }
  public async enviarInvitacionIglesia(
    inv: InvitacionNotificacion
  ): Promise<void> {
    this.ultimaInvitacion = inv;
  }
}

class FakeGoogleVerifier implements IGoogleTokenVerifier {
  constructor(private readonly perfil: GoogleUsuarioVerificado) {}
  public async verificarIdToken(): Promise<GoogleUsuarioVerificado> {
    return this.perfil;
  }
}

describe("Onboarding Multi-Acceso, OTP, Google, Invitaciones e Iglesia (Bloque 4D)", () => {
  it("flujo OTP completo: solicita código (máx 3 en 15m), bloquea código erróneo y crea usuario SIN_IGLESIA", async () => {
    const usuarioRepo = new InMemoryUsuarioRepository();
    const codigoRepo = new InMemoryCodigoRepository();
    const invRepo = new InMemoryInvitacionRepository();
    const hasher = new FakePasswordHasher();
    const tokens = new FakeTokenService();
    const notif = new FakeNotificationStrategy();

    const solicitar = new SolicitarCodigoRegistroUseCase(
      usuarioRepo,
      codigoRepo,
      hasher,
      notif
    );
    const completar = new CompletarRegistroConCodigoUseCase(
      usuarioRepo,
      codigoRepo,
      invRepo,
      hasher,
      tokens
    );

    const ahora = new Date("2026-12-10T15:00:00Z");

    await solicitar.ejecutar({ email: "nuevo@iglesia.org", ahora });
    const codigoValido = notif.ultimoCodigoEnviado!;
    expect(codigoValido).toMatch(/^\d{6}$/);

    // Solicitud 2 y 3 permitidas; 4ta en 15 min bloqueada
    await solicitar.ejecutar({
      email: "nuevo@iglesia.org",
      ahora: new Date(ahora.getTime() + 1000)
    });
    await solicitar.ejecutar({
      email: "nuevo@iglesia.org",
      ahora: new Date(ahora.getTime() + 2000)
    });
    const ultimoCodigo = notif.ultimoCodigoEnviado!;

    await expect(
      solicitar.ejecutar({
        email: "nuevo@iglesia.org",
        ahora: new Date(ahora.getTime() + 3000)
      })
    ).rejects.toThrow("límite de 3 códigos");

    // Código incorrecto incrementa intentos
    await expect(
      completar.ejecutar({
        email: "nuevo@iglesia.org",
        codigo: "000000",
        password: "MiPassword2026!",
        ahora
      })
    ).rejects.toThrow("no es correcto");

    // Código válido crea usuario SIN_IGLESIA
    const res = await completar.ejecutar({
      email: "nuevo@iglesia.org",
      codigo: ultimoCodigo,
      password: "MiPassword2026!",
      ahora
    });

    expect(res.usuario.estadoVinculacion).toBe(EstadoVinculacion.SIN_IGLESIA);
    expect(res.usuario.iglesiaId).toBeNull();
    expect(res.usuario.proveedorAuth).toBe(ProveedorAuth.LOCAL);
    expect(tokens.ultimoPayloadEmitido?.estadoVinculacion).toBe(
      EstadoVinculacion.SIN_IGLESIA
    );
  });

  it("AutenticarConGoogleUseCase vincula automáticamente si existe una invitación pendiente", async () => {
    const usuarioRepo = new InMemoryUsuarioRepository();
    const iglesiaRepo = new InMemoryIglesiaRepository();
    const invRepo = new InMemoryInvitacionRepository();
    const personaRepo = new InMemoryPersonaRepository();
    const tokens = new FakeTokenService();
    const notif = new FakeNotificationStrategy();

    const iglesia = new Iglesia({
      id: "ig-rio-de-vida",
      nombre: "Iglesia Río de Vida",
      localidad: "Río Segundo"
    });
    await iglesiaRepo.guardar(iglesia);

    const admin = new Usuario({
      id: "admin-1",
      email: Email.crear("pastor@riodevida.org"),
      passwordHash: "hash",
      rol: RolSistema.ADMIN_PASTOR,
      iglesiaId: iglesia.id,
      estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
    });
    await usuarioRepo.guardar(admin);

    const invitar = new InvitarUsuarioAIglesiaUseCase(
      usuarioRepo,
      iglesiaRepo,
      invRepo,
      personaRepo,
      notif
    );
    const invCreada = await invitar.ejecutar({
      actorUsuarioId: admin.id,
      emailInvitado: "lider.google@gmail.com",
      rolAsignado: RolSistema.LIDER_MINISTERIO
    });
    expect(invCreada.estado).toBe(EstadoInvitacion.PENDIENTE);
    expect(notif.ultimaInvitacion?.emailDestino).toBe("lider.google@gmail.com");

    const googleAuth = new AutenticarConGoogleUseCase(
      new FakeGoogleVerifier({
        email: "lider.google@gmail.com",
        nombre: "Líder Google",
        sub: "google-sub-123"
      }),
      usuarioRepo,
      invRepo,
      tokens
    );

    const loginRes = await googleAuth.ejecutar({
      idToken: "fake-google-id-token-12345"
    });

    expect(loginRes.usuario.estadoVinculacion).toBe(
      EstadoVinculacion.ACTIVO_EN_IGLESIA
    );
    expect(loginRes.usuario.iglesiaId).toBe(iglesia.id);
    expect(loginRes.usuario.rol).toBe(RolSistema.LIDER_MINISTERIO);
    expect(loginRes.usuario.proveedorAuth).toBe(ProveedorAuth.GOOGLE);
  });

  it("AceptarInvitacionUseCase, RevocarInvitacionUseCase e InicializarNuevaIglesiaUseCase cumplen reglas de negocio", async () => {
    const usuarioRepo = new InMemoryUsuarioRepository();
    const iglesiaRepo = new InMemoryIglesiaRepository();
    const invRepo = new InMemoryInvitacionRepository();
    const personaRepo = new InMemoryPersonaRepository();
    const tokens = new FakeTokenService();
    const notif = new FakeNotificationStrategy();

    // 1. Usuario SIN_IGLESIA inicializa su propia iglesia -> pasa a ADMIN_PASTOR activo
    const fundador = new Usuario({
      id: "u-fundador",
      email: Email.crear("fundador@nueva.org"),
      passwordHash: "hash",
      rol: RolSistema.SERVIDOR,
      estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
    });
    await usuarioRepo.guardar(fundador);

    const inicializar = new InicializarNuevaIglesiaUseCase(
      usuarioRepo,
      iglesiaRepo,
      tokens
    );
    const initRes = await inicializar.ejecutar({
      actorUsuarioId: fundador.id,
      nombre: "Iglesia Esperanza Viva",
      localidad: "Córdoba"
    });

    expect(initRes.usuario.rol).toBe(RolSistema.ADMIN_PASTOR);
    expect(initRes.usuario.estadoVinculacion).toBe(
      EstadoVinculacion.ACTIVO_EN_IGLESIA
    );
    expect(initRes.iglesia.nombre).toBe("Iglesia Esperanza Viva");

    // 2. Fundador invita a un servidor y a otro que luego revoca
    const invitar = new InvitarUsuarioAIglesiaUseCase(
      usuarioRepo,
      iglesiaRepo,
      invRepo,
      personaRepo,
      notif
    );
    const inv1 = await invitar.ejecutar({
      actorUsuarioId: fundador.id,
      emailInvitado: "servidor@nueva.org",
      rolAsignado: RolSistema.SERVIDOR
    });
    const inv2 = await invitar.ejecutar({
      actorUsuarioId: fundador.id,
      emailInvitado: "revocado@nueva.org",
      rolAsignado: RolSistema.SERVIDOR
    });

    const revocar = new RevocarInvitacionUseCase(usuarioRepo, invRepo);
    const revRes = await revocar.ejecutar({
      actorUsuarioId: fundador.id,
      invitacionId: inv2.id
    });
    expect(revRes.estado).toBe(EstadoInvitacion.REVOCADA);

    // 3. Usuario SIN_IGLESIA acepta inv1
    const servidorSinIglesia = new Usuario({
      id: "u-serv",
      email: Email.crear("servidor@nueva.org"),
      passwordHash: "hash",
      rol: RolSistema.SERVIDOR,
      estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
    });
    await usuarioRepo.guardar(servidorSinIglesia);

    const aceptar = new AceptarInvitacionUseCase(usuarioRepo, invRepo, tokens);

    // Otro usuario no puede aceptar invitación ajena
    await expect(
      aceptar.ejecutar({ actorUsuarioId: fundador.id, token: inv1.token })
    ).rejects.toThrow(PermisoDenegadoError);

    const aceptado = await aceptar.ejecutar({
      actorUsuarioId: servidorSinIglesia.id,
      token: inv1.token
    });
    expect(aceptado.usuario.iglesiaId).toBe(initRes.iglesia.id);
    expect(aceptado.usuario.estadoVinculacion).toBe(
      EstadoVinculacion.ACTIVO_EN_IGLESIA
    );
  });
});
