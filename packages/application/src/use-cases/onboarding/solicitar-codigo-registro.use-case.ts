import { SolicitarCodigoRegistroSchema } from "@sami/contracts";
import {
  CodigoVerificacionEmail,
  DomainError,
  Email,
  ICodigoVerificacionRepository
} from "@sami/domain";
import { INotificationStrategy } from "../../ports/notification-strategy.port";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";

export interface SolicitarCodigoRegistroInput {
  email: string;
  ahora?: Date;
}

export interface SolicitarCodigoRegistroOutput {
  email: string;
  expiraEnMinutos: number;
  mensaje: string;
}

const MINUTOS_VALIDEZ = 15;
const MAX_SOLICITUDES_VENTANA = 3;

interface GlobalConCrypto {
  crypto?: {
    getRandomValues?: (array: Uint32Array) => Uint32Array;
  };
}

function generarCodigo6Digitos(): string {
  const webCrypto = (globalThis as unknown as GlobalConCrypto).crypto;
  if (webCrypto?.getRandomValues) {
    // Muestreo sin sesgo (rejection sampling) sobre CSPRNG de 32 bits para 100000..999999
    const rango = 900000;
    const limite = Math.floor(0x100000000 / rango) * rango;
    const buf = new Uint32Array(1);
    let valor = 0;
    do {
      webCrypto.getRandomValues(buf);
      valor = buf[0] ?? 0;
    } while (valor >= limite);
    return String(100000 + (valor % rango));
  }
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

export class SolicitarCodigoRegistroUseCase
  implements
    UseCase<SolicitarCodigoRegistroInput, SolicitarCodigoRegistroOutput>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly codigoRepository: ICodigoVerificacionRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly notificationStrategy: INotificationStrategy
  ) {}

  public async ejecutar(
    input: SolicitarCodigoRegistroInput
  ): Promise<SolicitarCodigoRegistroOutput> {
    const validacion = SolicitarCodigoRegistroSchema.safeParse({
      email: input.email
    });
    if (!validacion.success) {
      throw new DomainError(
        "EMAIL_INVALIDO",
        validacion.error.issues[0]?.message ??
          "El correo electrónico ingresado no es válido."
      );
    }

    const emailVo = Email.crear(validacion.data.email);
    const ahora = input.ahora ?? new Date();

    const existente = await this.usuarioRepository.buscarPorEmail(emailVo);
    if (existente) {
      throw new DomainError(
        "EMAIL_DUPLICADO",
        "Ya existe una cuenta registrada con ese correo electrónico. Probá iniciar sesión."
      );
    }

    const hace15Min = new Date(ahora.getTime() - MINUTOS_VALIDEZ * 60 * 1000);
    const recientes = await this.codigoRepository.contarSolicitudesRecientes(
      emailVo,
      hace15Min
    );
    if (recientes >= MAX_SOLICITUDES_VENTANA) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Alcanzaste el límite de 3 códigos cada 15 minutos. Esperá unos minutos antes de pedir otro."
      );
    }

    const codigoPlano = generarCodigo6Digitos();
    const codigoHash = await this.passwordHasher.hash(codigoPlano);
    const expiracion = new Date(ahora.getTime() + MINUTOS_VALIDEZ * 60 * 1000);

    const entidadCodigo = new CodigoVerificacionEmail({
      email: emailVo,
      codigoHash,
      expiracion,
      creadoEn: ahora
    });

    await this.codigoRepository.guardar(entidadCodigo);

    if (this.notificationStrategy.enviarCodigoVerificacionEmail) {
      await this.notificationStrategy.enviarCodigoVerificacionEmail(
        emailVo.valor,
        codigoPlano,
        MINUTOS_VALIDEZ
      );
    }

    return {
      email: emailVo.valor,
      expiraEnMinutos: MINUTOS_VALIDEZ,
      mensaje: `Enviamos un código de 6 dígitos a ${emailVo.valor}. Tiene validez por ${MINUTOS_VALIDEZ} minutos.`
    };
  }
}
