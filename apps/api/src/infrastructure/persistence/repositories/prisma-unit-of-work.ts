import { Inject, Injectable } from "@nestjs/common";
import { IUnitOfWork, TransactionalRepositories } from "@sami/application";
import { PrismaService } from "../../prisma/prisma.service";
import { PrismaGrupoFamiliarRepository } from "./prisma-grupo-familiar.repository";
import { PrismaMinisterioRepository } from "./prisma-ministerio.repository";
import { PrismaNotaPastoralRepository } from "./prisma-nota-pastoral.repository";
import { PrismaPersonaRepository } from "./prisma-persona.repository";
import { PrismaSeguimientoRepository } from "./prisma-seguimiento.repository";
import { PrismaUsuarioRepository } from "./prisma-usuario.repository";

/**
 * Implementación Prisma de IUnitOfWork.
 * Ejecuta todo el caso de uso dentro de una transacción atómica `prisma.$transaction`
 * inyectando el cliente transaccional `tx` en todos los repositorios participantes.
 */
@Injectable()
export class PrismaUnitOfWork implements IUnitOfWork {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async runInTransaction<T>(
    work: (repos: TransactionalRepositories) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        const repos: TransactionalRepositories = {
          personaRepository: new PrismaPersonaRepository(tx),
          ministerioRepository: new PrismaMinisterioRepository(tx),
          seguimientoRepository: new PrismaSeguimientoRepository(tx),
          usuarioRepository: new PrismaUsuarioRepository(tx),
          notasPastorales: new PrismaNotaPastoralRepository(tx),
          grupoFamiliarRepository: new PrismaGrupoFamiliarRepository(tx)
        };

        return work(repos);
      },
      {
        maxWait: 10_000,
        timeout: 15_000
      }
    );
  }
}
