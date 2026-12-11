import {
  RegistrarMiembroDirectoInput,
  RegistrarMiembroDirectoOutput
} from "@sami/contracts";
import {
  DomainError,
  Email,
  EstadoCivil,
  PermisoDenegadoError,
  PersonaFactory,
  RolSistema,
  Sexo,
  Telefono,
  TipoIncorporacion,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_ALTA_MIEMBRO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

/**
 * Alta directa de un miembro bautizado que todavía no estaba cargado en el sistema.
 * Permite omitir la fecha de bautismo si la persona se bautizó hace tiempo y no la recuerda.
 */
export class RegistrarMiembroDirectoUseCase
  implements
    UseCase<RegistrarMiembroDirectoInput, RegistrarMiembroDirectoOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: RegistrarMiembroDirectoInput
  ): Promise<RegistrarMiembroDirectoOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const aprobador = await repos.usuarioRepository.buscarPorId(
        entrada.aprobadorUsuarioId
      );
      if (!aprobador) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario Pastor o Líder que aprueba el registro."
        );
      }
      if (!aprobador.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta está inactiva y no puede registrar miembros."
        );
      }
      if (!ROLES_ALTA_MIEMBRO.includes(aprobador.rol)) {
        throw new PermisoDenegadoError(
          "Solo Pastores/Administradores o Líderes de Ministerio pueden registrar miembros bautizados directamente."
        );
      }

      const telefonoVO = Telefono.crearOpcional(entrada.telefono);
      if (telefonoVO) {
        const existenteTel =
          await repos.personaRepository.buscarPorTelefono(telefonoVO);
        if (existenteTel) {
          throw new DomainError(
            "PERSONA_INVALIDA",
            `Ya existe una persona registrada con ese teléfono (${existenteTel.nombreCompleto}). Podés abrir su ficha y promoverla desde allí.`
          );
        }
      }

      const emailVO = Email.crearOpcional(entrada.email);
      if (emailVO) {
        const existenteEmail =
          await repos.personaRepository.buscarPorEmail(emailVO);
        if (existenteEmail) {
          throw new DomainError(
            "EMAIL_DUPLICADO",
            `El correo "${emailVO.valor}" ya pertenece a ${existenteEmail.nombreCompleto}.`
          );
        }
      }

      const { persona, seguimientoAlta } = PersonaFactory.crearMiembroDirecto({
        nombre: entrada.nombre,
        apellido: entrada.apellido,
        telefono: telefonoVO,
        email: emailVO,
        fechaVisita: entrada.fechaVisita ?? null,
        fechaNacimiento: entrada.fechaNacimiento ?? null,
        sexo: (entrada.sexo as Sexo | null) ?? null,
        estadoCivil: (entrada.estadoCivil as EstadoCivil | null) ?? null,
        tipoIncorporacion: entrada.tipoIncorporacion as TipoIncorporacion,
        fechaBautismo: entrada.fechaBautismo ?? null,
        iglesiaOrigen: entrada.iglesiaOrigen ?? null,
        aprobadorId: aprobador.id,
        notaPastoral: entrada.notaPastoral
      });

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimientoAlta);

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        telefonoNormalizado: persona.telefono?.valor ?? null,
        estado: "MIEMBRO_BAUTIZADO",
        fechaBautismo: persona.fechaBautismo?.toISOString() ?? null,
        seguimientoId: seguimientoAlta.id,
        mensaje: `¡Miembro registrado! ${persona.nombreCompleto} ya figura como Miembro Bautizado.`
      };
    });
  }
}
