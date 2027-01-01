import { PrismaClient } from "@prisma/client";
import {
  PLAN_LECTURA_365_DIAS,
  seedPlanLecturaAnual,
  type PlanLecturaDiaSeed
} from "../../src/infrastructure/lectura-biblica/reading-plan-data";

export { PLAN_LECTURA_365_DIAS, seedPlanLecturaAnual };
export type { PlanLecturaDiaSeed };

if (typeof require !== "undefined" && require.main === module) {
  const client = new PrismaClient();
  seedPlanLecturaAnual(client)
    .then((count) => {
      console.log(
        `[SAMI Seed Lectura] ${count} días del plan anual cargados/actualizados correctamente.`
      );
    })
    .catch((err) => {
      console.error("[SAMI Seed Lectura] Error:", err);
      process.exit(1);
    })
    .finally(async () => {
      await client.$disconnect();
    });
}
