import { Inject, Injectable } from "@nestjs/common";
import {
  ICampamentosAgendaSyncPort,
  ICampamentosBackendUnitOfWork,
  ICampamentosStorePort
} from "@sami/application";
import { PrismaService } from "../prisma/prisma.service";
import { PrismaCampamentosStore } from "./prisma-campamentos.store";

@Injectable()
export class PrismaCampamentosUnitOfWork
  implements ICampamentosBackendUnitOfWork
{
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async ejecutarEnTransaccion<T>(
    work: (ctx: {
      store: ICampamentosStorePort;
      agendaSync: ICampamentosAgendaSyncPort;
    }) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const store = new PrismaCampamentosStore(tx);
      return work({ store, agendaSync: store });
    });
  }
}
