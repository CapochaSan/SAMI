import { VerificarCodigoYCrearUsuarioSchema } from "@sami/contracts";
import {
  DomainError,
  Email,
  EstadoVinculacion,
  ICodigoVerificacionRepository,
  IInvitacionIglesiaRepository,
  ProveedorAuth,
  RolSistema,
  Usuario
} from "@sami/domain";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { ITokenService } from "../../ports/token-service.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { LoginOutput } from "../auth/login.use-case";

export interface CompletarRegistroConCodigoInput {
  email: string;
  codigo: string;
  password: string;
  ahora?: Date;
}

export class CompletarRegistroConCodigoUseCase
  implements UseCase<CompletarRegistroConCodigoInput, LoginOutput>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly codigoRepository: ICodigoVerificacionRepository,
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService
  ) {}

  public async ejecutar(
    input: CompletarRegistroConCodigoInput
  ): Promise<LoginOutput> {
    const validacion = VerificarCodigoYCrearUsuarioSchema.safeParse(input);
    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Revisá los datos ingresados para completar tu registro."
      );
    }

    const ahora = input.ahora ?? new Date();
    const emailVo = Email.crear(validacion.data.email);

    const yaExiste = await this.usuarioRepository.buscarPorEmail(emailVo);
    if (yaExiste) {
      throw new DomainError(
        "EMAIL_DUPLICADO",
        "Ya existe una cuenta registrada con ese correo electrónico."
      );
    }

    const registroCodigo =
      await this.codigoRepository.buscarUltimoActivoPorEmail(emailVo);
    if (!registroCodigo) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "No encontramos un código activo para este correo. Solicitá uno nuevo."
      );
    }

    registroCodigo.validarDisponibilidad(ahora);

    const coincide = await this.passwordHasher.comparar(
      validacion.data.codigo,
      registroCodigo.codigoHash
    );
    if (!coincide) {
      registroCodigo.registrarIntentoFallido();
      await this.codigoRepository.guardar(registroCodigo);
      throw new DomainError(
        "CREDENCIALES_INVALIDAS",
        "El código de 6 dígitos ingresado no es correcto. Verificalo e intentá nuevamente."
      );
    }

    registroCodigo.marcarUsado();
    await this.codigoRepository.guardar(registroCodigo);

    const passwordHash = await this.passwordHasher.hash(
      validacion.data.password
    );

    // Verificar si ya existe una invitación pendiente vigente para este correo
    const invitacionesPendientes =
      await this.invitacionRepository.buscarPendientesPorEmail(emailVo);
    const invitacionVigente = invitacionesPendientes.find((i) =>
      i.estaVigente(ahora)
    );

    let usuario: Usuario;
    if (invitacionVigente) {
      invitacionVigente.aceptar(ahora);
      await this.invitacionRepository.guardar(invitacionVigente);

      usuario = new Usuario({
        email: emailVo,
        passwordHash,
        rol: invitacionVigente.rolAsignado,
        activo: true,
        esAncianoOPastor: invitacionVigente.rolAsignado === RolSistema.ADMIN_PASTOR,
        personaId: invitacionVigente.personaIdOpcional,
        iglesiaId: invitacionVigente.iglesiaId,
        proveedorAuth: ProveedorAuth.LOCAL,
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      });
    } else {
      usuario = new Usuario({
        email: emailVo,
        passwordHash,
        rol: RolSistema.SERVIDOR,
        activo: true,
        esAncianoOPastor: false,
        personaId: null,
        iglesiaId: null,
        proveedorAuth: ProveedorAuth.LOCAL,
        estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
      });
    }

    await this.usuarioRepository.guardar(usuario);

    const tokens = await this.tokenService.generarTokens({
      sub: usuario.id,
      email: usuario.email.valor,
      rol: usuario.rol,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      estadoVinculacion: usuario.estadoVinculacion,
      esSuperAdmin: usuario.esSuperAdmin
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      usuario: {
        id: usuario.id,
        email: usuario.email.valor,
        rol: usuario.rol,
        activo: usuario.activo,
        esAncianoOPastor: usuario.esAncianoOPastor,
        esSuperAdmin: usuario.esSuperAdmin,
        personaId: usuario.personaId,
        iglesiaId: usuario.iglesiaId,
        proveedorAuth: usuario.proveedorAuth,
        estadoVinculacion: usuario.estadoVinculacion,
        avatarUrl: usuario.avatarUrl
      }
    };
  }
}
