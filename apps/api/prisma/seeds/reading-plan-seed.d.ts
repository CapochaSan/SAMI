import { PrismaClient } from "@prisma/client";
export interface PlanLecturaDiaSeed {
    diaDelAnio: number;
    mes: number;
    dia: number;
    pasajeNt: string;
    pasajeAt: string;
    pasajeComplementario: string;
}
export declare const PLAN_LECTURA_365_DIAS: readonly PlanLecturaDiaSeed[];
export declare function seedPlanLecturaAnual(prisma: PrismaClient): Promise<number>;
//# sourceMappingURL=reading-plan-seed.d.ts.map