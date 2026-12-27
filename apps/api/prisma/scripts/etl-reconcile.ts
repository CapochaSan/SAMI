import { PrismaClient } from "@prisma/client";
import { MontoMonetario } from "@sami/domain";
import { Pool } from "pg";
import {
  decimalTextToMonto,
  montoToDecimalString,
  parseLegacyAdminEmails,
  sumDecimalTexts
} from "./etl-matching";

export interface Rn06BaselineCounts {
  notasPastoralesConfidenciales: number;
  accesosCompartidosNota: number;
  auditoriaAccesosConfidenciales: number;
}

export interface ReconciliationOptions {
  saacPool?: Pool;
  prisma?: PrismaClient;
  baselineRn06?: Rn06BaselineCounts;
  legacyAdminEmails?: ReadonlyArray<string>;
}

export interface ReconciliationEventReport {
  legacySaacId: number;
  nombre: string;
  ok: boolean;
  diffs: string[];
  inscripcionesSaac: number;
  inscripcionesSami: number;
  asistenSaac: number;
  asistenSami: number;
  pagosSaac: string;
  pagosSami: string;
  ventasSaac: string;
  ventasSami: string;
  ofrendasSaac: string;
  ofrendasSami: string;
  subsidiosSaac: string;
  subsidiosSami: string;
  egresosSaac: string;
  egresosSami: string;
  saldoCajaSaac: string;
  saldoCajaSami: string;
  inscripcionesConDiff: number;
}

export interface ReconciliationResult {
  ok: boolean;
  eventos: ReconciliationEventReport[];
  seguridad: {
    rn06Ok: boolean;
    telefonosConPuntoCero: number;
    usuariosExternosConPrivilegios: number;
    cuentasAdminLegacyFantasma: string[];
  };
  erroresGlobales: string[];
}

async function tableExists(pool: Pool, tableName: string): Promise<boolean> {
  const res = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS exists`,
    [tableName]
  );
  return Boolean(res.rows[0]?.exists);
}

export async function readRn06Counts(
  prisma: PrismaClient
): Promise<Rn06BaselineCounts> {
  const [notas, accesos, aud] = await Promise.all([
    prisma.notaPastoralConfidencial.count(),
    prisma.accesoCompartidoNota.count(),
    prisma.auditoriaAccesoConfidencial.count()
  ]);
  return {
    notasPastoralesConfidenciales: notas,
    accesosCompartidosNota: accesos,
    auditoriaAccesosConfidenciales: aud
  };
}

export async function runReconciliation(
  options: ReconciliationOptions = {}
): Promise<ReconciliationResult> {
  const ownsPool = !options.saacPool;
  const ownsPrisma = !options.prisma;
  const saacUrl = process.env["SAAC_SOURCE_DATABASE_URL"];

  if (ownsPool && !saacUrl) {
    throw new Error(
      "Falta la variable de entorno SAAC_SOURCE_DATABASE_URL para reconciliar."
    );
  }

  const pool =
    options.saacPool ?? new Pool({ connectionString: saacUrl, max: 3 });
  const prisma = options.prisma ?? new PrismaClient();

  const erroresGlobales: string[] = [];
  const eventosReport: ReconciliationEventReport[] = [];

  try {
    const hasExpenses = await tableExists(pool, "expense_transactions");
    const hasSales = await tableExists(pool, "sales_credits");
    const hasOfferings = await tableExists(pool, "offering_funds");
    const hasOfferingAssign = await tableExists(pool, "offering_assignments");
    const hasGroups = await tableExists(pool, "group_assignments");
    const hasVehicles = await tableExists(pool, "transport_vehicles");
    const hasVehiclePax = await tableExists(pool, "transport_vehicle_passengers");
    const hasActCats = await tableExists(pool, "activity_categories");
    const hasActivities = await tableExists(pool, "schedule_activities");

    const saacEventsRes = await pool.query<{
      id: number;
      nombre: string;
      costo_base: string;
      costo_profe: string | null;
    }>(
      `SELECT id, nombre, costo_base::text, costo_profe::text FROM events ORDER BY id ASC`
    );

    const samiCampamentos = await prisma.campamento.findMany({
      where: { legacySaacId: { not: null } },
      select: {
        id: true,
        nombre: true,
        legacySaacId: true,
        costoBase: true,
        costoProfe: true
      }
    });
    const samiCampByLegacy = new Map(
      samiCampamentos.map((c) => [c.legacySaacId!, c])
    );

    if (saacEventsRes.rows.length !== samiCampamentos.length) {
      erroresGlobales.push(
        `Cantidad de campamentos no coincide: SAAC=${saacEventsRes.rows.length}, SAMI=${samiCampamentos.length}`
      );
    }

    for (const ev of saacEventsRes.rows) {
      const diffs: string[] = [];
      const camp = samiCampByLegacy.get(ev.id);
      if (!camp) {
        erroresGlobales.push(`Campamento SAAC id=${ev.id} (${ev.nombre}) no existe en SAMI.`);
        eventosReport.push({
          legacySaacId: ev.id,
          nombre: ev.nombre,
          ok: false,
          diffs: ["No migrado a SAMI"],
          inscripcionesSaac: 0,
          inscripcionesSami: 0,
          asistenSaac: 0,
          asistenSami: 0,
          pagosSaac: "0.00",
          pagosSami: "0.00",
          ventasSaac: "0.00",
          ventasSami: "0.00",
          ofrendasSaac: "0.00",
          ofrendasSami: "0.00",
          subsidiosSaac: "0.00",
          subsidiosSami: "0.00",
          egresosSaac: "0.00",
          egresosSami: "0.00",
          saldoCajaSaac: "0.00",
          saldoCajaSami: "0.00",
          inscripcionesConDiff: 0
        });
        continue;
      }

      // 1. Inscripciones
      const saacEnrRes = await pool.query<{
        id: number;
        tarifa_asignada: string;
        estado_inscripcion: string;
      }>(
        `SELECT id, tarifa_asignada::text, estado_inscripcion
         FROM enrollments WHERE evento_id = $1`,
        [ev.id]
      );
      const samiEnrs = await prisma.inscripcionCampamento.findMany({
        where: { campamentoId: camp.id },
        select: {
          id: true,
          legacySaacId: true,
          rol: true,
          asiste: true,
          costoPersonalizado: true
        }
      });

      const asistenSaac = saacEnrRes.rows.filter(
        (r) => (r.estado_inscripcion ?? "").toLowerCase() !== "cancelada"
      ).length;
      const asistenSami = samiEnrs.filter((r) => r.asiste).length;

      if (saacEnrRes.rows.length !== samiEnrs.length) {
        diffs.push(
          `Inscripciones totales: SAAC=${saacEnrRes.rows.length}, SAMI=${samiEnrs.length}`
        );
      }
      if (asistenSaac !== asistenSami) {
        diffs.push(
          `Inscripciones asisten=true: SAAC=${asistenSaac}, SAMI=${asistenSami}`
        );
      }

      // 2. Pagos directos
      const saacPagosRes = await pool.query<{
        inscripcion_id: number;
        monto: string;
      }>(
        `SELECT inscripcion_id, monto::text FROM payments WHERE evento_id = $1`,
        [ev.id]
      );
      const samiPagos = await prisma.pagoCampamento.findMany({
        where: { campamentoId: camp.id },
        select: { inscripcionId: true, monto: true }
      });

      const pagosSaac = sumDecimalTexts(saacPagosRes.rows.map((r) => r.monto));
      const pagosSami = sumDecimalTexts(samiPagos.map((r) => r.monto.toString()));
      if (!pagosSaac.esIgualA(pagosSami)) {
        diffs.push(
          `Pagos: SAAC=${montoToDecimalString(pagosSaac)}, SAMI=${montoToDecimalString(pagosSami)}`
        );
      }

      // 3. Movimientos de caja (ventas, ofrendas pozo, subsidios ofrenda, egresos)
      const saacSalesRows = hasSales
        ? (
            await pool.query<{ inscripcion_id: number; monto: string }>(
              `SELECT inscripcion_id, monto::text FROM sales_credits WHERE evento_id = $1`,
              [ev.id]
            )
          ).rows
        : [];
      const saacOfferRows = hasOfferings
        ? (
            await pool.query<{ monto_total: string }>(
              `SELECT monto_total::text FROM offering_funds WHERE evento_id = $1`,
              [ev.id]
            )
          ).rows
        : [];
      const saacSubRows = hasOfferingAssign
        ? (
            await pool.query<{ inscripcion_id: number; monto: string }>(
              `SELECT inscripcion_id, monto::text FROM offering_assignments WHERE evento_id = $1`,
              [ev.id]
            )
          ).rows
        : [];
      const saacExpRows = hasExpenses
        ? (
            await pool.query<{ amount: string }>(
              `SELECT amount::text FROM expense_transactions WHERE event_id = $1`,
              [ev.id]
            )
          ).rows
        : [];

      const samiMovs = await prisma.movimientoCajaCampamento.findMany({
        where: { campamentoId: camp.id },
        select: { tipo: true, categoria: true, inscripcionId: true, monto: true }
      });

      const ventasSaac = sumDecimalTexts(saacSalesRows.map((r) => r.monto));
      const ventasSami = sumDecimalTexts(
        samiMovs.filter((m) => m.tipo === "VENTA").map((m) => m.monto.toString())
      );
      if (!ventasSaac.esIgualA(ventasSami)) {
        diffs.push(
          `Ventas: SAAC=${montoToDecimalString(ventasSaac)}, SAMI=${montoToDecimalString(ventasSami)}`
        );
      }

      const ofrendasSaac = sumDecimalTexts(saacOfferRows.map((r) => r.monto_total));
      const ofrendasSami = sumDecimalTexts(
        samiMovs
          .filter((m) => m.tipo === "OFRENDA")
          .map((m) => m.monto.toString())
      );
      if (!ofrendasSaac.esIgualA(ofrendasSami)) {
        diffs.push(
          `Ofrendas (pozo): SAAC=${montoToDecimalString(ofrendasSaac)}, SAMI=${montoToDecimalString(ofrendasSami)}`
        );
      }

      const subsidiosSaac = sumDecimalTexts(saacSubRows.map((r) => r.monto));
      const subsidiosSami = sumDecimalTexts(
        samiMovs
          .filter(
            (m) => m.tipo === "AJUSTE" && m.categoria === "SUBSIDIO_OFRENDA"
          )
          .map((m) => m.monto.toString())
      );
      if (!subsidiosSaac.esIgualA(subsidiosSami)) {
        diffs.push(
          `Subsidios de ofrenda: SAAC=${montoToDecimalString(subsidiosSaac)}, SAMI=${montoToDecimalString(subsidiosSami)}`
        );
      }

      const egresosSaac = sumDecimalTexts(saacExpRows.map((r) => r.amount));
      const egresosSami = sumDecimalTexts(
        samiMovs.filter((m) => m.tipo === "EGRESO").map((m) => m.monto.toString())
      );
      if (!egresosSaac.esIgualA(egresosSami)) {
        diffs.push(
          `Egresos: SAAC=${montoToDecimalString(egresosSaac)}, SAMI=${montoToDecimalString(egresosSami)}`
        );
      }

      const saldoCajaSaac = pagosSaac
        .sumar(ventasSaac)
        .sumar(ofrendasSaac)
        .restar(egresosSaac);
      const saldoCajaSami = pagosSami
        .sumar(ventasSami)
        .sumar(ofrendasSami)
        .restar(egresosSami);
      if (!saldoCajaSaac.esIgualA(saldoCajaSami)) {
        diffs.push(
          `Saldo en Caja: SAAC=${montoToDecimalString(saldoCajaSaac)}, SAMI=${montoToDecimalString(saldoCajaSami)}`
        );
      }

      // 4. Verificación acampante por acampante (0 centavos tolerancia)
      const saacCreditosPorEnr = new Map<number, MontoMonetario>();
      const addSaac = (enrId: number, raw: string) => {
        const prev = saacCreditosPorEnr.get(enrId) ?? MontoMonetario.cero();
        saacCreditosPorEnr.set(enrId, prev.sumar(decimalTextToMonto(raw)));
      };
      for (const p of saacPagosRes.rows) addSaac(p.inscripcion_id, p.monto);
      for (const s of saacSalesRows) addSaac(s.inscripcion_id, s.monto);
      for (const sub of saacSubRows) addSaac(sub.inscripcion_id, sub.monto);

      const samiEnrByLegacy = new Map(
        samiEnrs
          .filter((e) => e.legacySaacId !== null)
          .map((e) => [e.legacySaacId!, e])
      );
      const samiCreditosPorEnr = new Map<string, MontoMonetario>();
      const addSami = (id: string, raw: string) => {
        const prev = samiCreditosPorEnr.get(id) ?? MontoMonetario.cero();
        samiCreditosPorEnr.set(id, prev.sumar(decimalTextToMonto(raw)));
      };
      for (const p of samiPagos) addSami(p.inscripcionId, p.monto.toString());
      for (const m of samiMovs) {
        if (
          m.inscripcionId &&
          (m.tipo === "VENTA" ||
            (m.tipo === "AJUSTE" && m.categoria === "SUBSIDIO_OFRENDA"))
        ) {
          addSami(m.inscripcionId, m.monto.toString());
        }
      }

      let inscripcionesConDiff = 0;
      for (const sEnr of saacEnrRes.rows) {
        const mEnr = samiEnrByLegacy.get(sEnr.id);
        if (!mEnr) {
          inscripcionesConDiff++;
          continue;
        }
        const tarifaSaac = decimalTextToMonto(sEnr.tarifa_asignada);
        const tarifaSami =
          mEnr.costoPersonalizado !== null
            ? decimalTextToMonto(mEnr.costoPersonalizado.toString())
            : mEnr.rol === "PROFE"
              ? decimalTextToMonto(camp.costoProfe.toString())
              : decimalTextToMonto(camp.costoBase.toString());
        const pagadoSaac =
          saacCreditosPorEnr.get(sEnr.id) ?? MontoMonetario.cero();
        const pagadoSami =
          samiCreditosPorEnr.get(mEnr.id) ?? MontoMonetario.cero();
        const saldoSaac = tarifaSaac.restar(pagadoSaac);
        const saldoSami = tarifaSami.restar(pagadoSami);

        if (
          !tarifaSaac.esIgualA(tarifaSami) ||
          !pagadoSaac.esIgualA(pagadoSami) ||
          !saldoSaac.esIgualA(saldoSami)
        ) {
          inscripcionesConDiff++;
          if (inscripcionesConDiff <= 10) {
            diffs.push(
              `Inscripción legacyId=${sEnr.id}: tarifa(${montoToDecimalString(tarifaSaac)} vs ${montoToDecimalString(tarifaSami)}) pagado(${montoToDecimalString(pagadoSaac)} vs ${montoToDecimalString(pagadoSami)}) saldo(${montoToDecimalString(saldoSaac)} vs ${montoToDecimalString(saldoSami)})`
            );
          }
        }
      }

      // 5. Conteos operativos (grupos, vehículos, pasajeros, cronograma)
      if (hasGroups) {
        const gRes = await pool.query<{ grupos: string; rels: string }>(
          `SELECT
             COUNT(DISTINCT (tipo_grupo || ':' || LOWER(TRIM(nombre_grupo))))::text AS grupos,
             COUNT(*)::text AS rels
           FROM group_assignments WHERE evento_id = $1`,
          [ev.id]
        );
        const samiGrupos = await prisma.grupoCampamento.count({
          where: { campamentoId: camp.id }
        });
        const samiRels = await prisma.inscripcionGrupoCampamento.count({
          where: { grupo: { campamentoId: camp.id } }
        });
        if (Number(gRes.rows[0]?.grupos ?? 0) !== samiGrupos) {
          diffs.push(
            `Grupos: SAAC=${gRes.rows[0]?.grupos ?? 0}, SAMI=${samiGrupos}`
          );
        }
        if (Number(gRes.rows[0]?.rels ?? 0) !== samiRels) {
          diffs.push(
            `Asignaciones de grupo: SAAC=${gRes.rows[0]?.rels ?? 0}, SAMI=${samiRels}`
          );
        }
      }

      if (hasVehicles) {
        const vRes = await pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM transport_vehicles WHERE evento_id = $1`,
          [ev.id]
        );
        const samiVeh = await prisma.vehiculoCampamento.count({
          where: { campamentoId: camp.id }
        });
        if (Number(vRes.rows[0]?.cnt ?? 0) !== samiVeh) {
          diffs.push(
            `Vehículos: SAAC=${vRes.rows[0]?.cnt ?? 0}, SAMI=${samiVeh}`
          );
        }
      }

      if (hasVehiclePax) {
        const pRes = await pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM transport_vehicle_passengers WHERE evento_id = $1`,
          [ev.id]
        );
        const samiPax = await prisma.pasajeroVehiculoCampamento.findMany({
          where: { vehiculo: { campamentoId: camp.id } },
          select: { viajaIda: true, viajaVuelta: true }
        });
        const samiLegs = samiPax.reduce(
          (acc, row) => acc + (row.viajaIda ? 1 : 0) + (row.viajaVuelta ? 1 : 0),
          0
        );
        if (Number(pRes.rows[0]?.cnt ?? 0) !== samiLegs) {
          diffs.push(
            `Tramos pasajeros transporte: SAAC=${pRes.rows[0]?.cnt ?? 0}, SAMI=${samiLegs}`
          );
        }
      }

      if (hasActCats) {
        const cRes = await pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM activity_categories WHERE event_id = $1`,
          [ev.id]
        );
        const samiCats = await prisma.categoriaActividadCampamento.count({
          where: { campamentoId: camp.id }
        });
        if (Number(cRes.rows[0]?.cnt ?? 0) !== samiCats) {
          diffs.push(
            `Categorías cronograma: SAAC=${cRes.rows[0]?.cnt ?? 0}, SAMI=${samiCats}`
          );
        }
      }

      if (hasActivities) {
        const aRes = await pool.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM schedule_activities WHERE event_id = $1`,
          [ev.id]
        );
        const samiActs = await prisma.actividadCronogramaCampamento.count({
          where: { campamentoId: camp.id }
        });
        if (Number(aRes.rows[0]?.cnt ?? 0) !== samiActs) {
          diffs.push(
            `Actividades cronograma: SAAC=${aRes.rows[0]?.cnt ?? 0}, SAMI=${samiActs}`
          );
        }
      }

      eventosReport.push({
        legacySaacId: ev.id,
        nombre: ev.nombre,
        ok: diffs.length === 0 && inscripcionesConDiff === 0,
        diffs,
        inscripcionesSaac: saacEnrRes.rows.length,
        inscripcionesSami: samiEnrs.length,
        asistenSaac,
        asistenSami,
        pagosSaac: montoToDecimalString(pagosSaac),
        pagosSami: montoToDecimalString(pagosSami),
        ventasSaac: montoToDecimalString(ventasSaac),
        ventasSami: montoToDecimalString(ventasSami),
        ofrendasSaac: montoToDecimalString(ofrendasSaac),
        ofrendasSami: montoToDecimalString(ofrendasSami),
        subsidiosSaac: montoToDecimalString(subsidiosSaac),
        subsidiosSami: montoToDecimalString(subsidiosSami),
        egresosSaac: montoToDecimalString(egresosSaac),
        egresosSami: montoToDecimalString(egresosSami),
        saldoCajaSaac: montoToDecimalString(saldoCajaSaac),
        saldoCajaSami: montoToDecimalString(saldoCajaSami),
        inscripcionesConDiff
      });
    }

    // 6. Verificaciones de seguridad (RN-06, teléfonos .0, SOLO_CAMPAMENTO)
    let rn06Ok = true;
    if (options.baselineRn06) {
      const actualRn06 = await readRn06Counts(prisma);
      if (
        actualRn06.notasPastoralesConfidenciales !==
          options.baselineRn06.notasPastoralesConfidenciales ||
        actualRn06.accesosCompartidosNota !==
          options.baselineRn06.accesosCompartidosNota ||
        actualRn06.auditoriaAccesosConfidenciales !==
          options.baselineRn06.auditoriaAccesosConfidenciales
      ) {
        rn06Ok = false;
        erroresGlobales.push(
          "VIOLACIÓN RN-06: los conteos de tablas confidenciales cambiaron durante el ETL."
        );
      }
    }

    const telefonosConPuntoCero = await prisma.personaRecord.count({
      where: {
        OR: [
          { telefonoNormalizado: { endsWith: ".0" } },
          { telefonoEmergencia: { endsWith: ".0" } }
        ]
      }
    });
    if (telefonosConPuntoCero > 0) {
      erroresGlobales.push(
        `Se detectaron ${telefonosConPuntoCero} persona(s) con teléfono terminado en ".0".`
      );
    }

    const usuariosExternosConPrivilegios = await prisma.usuarioRecord.count({
      where: {
        estadoVinculacion: "SOLO_CAMPAMENTO",
        OR: [{ esAncianoOPastor: true }, { esSuperAdmin: true }]
      }
    });
    if (usuariosExternosConPrivilegios > 0) {
      erroresGlobales.push(
        `Se detectaron ${usuariosExternosConPrivilegios} usuario(s) SOLO_CAMPAMENTO con privilegios elevados.`
      );
    }

    const legacyAdminList =
      options.legacyAdminEmails && options.legacyAdminEmails.length > 0
        ? options.legacyAdminEmails
        : parseLegacyAdminEmails(process.env["ETL_LEGACY_ADMIN_EMAILS"]);
    const fantasmasFound = await prisma.usuarioRecord.findMany({
      where: { email: { in: [...legacyAdminList] } },
      select: { email: true }
    });
    const cuentasAdminLegacyFantasma = fantasmasFound.map((u) => u.email);
    if (cuentasAdminLegacyFantasma.length > 0) {
      erroresGlobales.push(
        `Se detectaron cuenta(s) admin legacy fantasma en SAMI.usuarios: ${cuentasAdminLegacyFantasma.join(", ")}.`
      );
    }

    const ok =
      erroresGlobales.length === 0 &&
      rn06Ok &&
      eventosReport.every((e) => e.ok);

    return {
      ok,
      eventos: eventosReport,
      seguridad: {
        rn06Ok,
        telefonosConPuntoCero,
        usuariosExternosConPrivilegios,
        cuentasAdminLegacyFantasma
      },
      erroresGlobales
    };
  } finally {
    if (ownsPool) await pool.end();
    if (ownsPrisma) await prisma.$disconnect();
  }
}

function printReport(result: ReconciliationResult): void {
  console.log("\n=== RECONCILIACIÓN SAAC -> SAMI v2.0.0 (AL CENTAVO) ===\n");
  for (const ev of result.eventos) {
    const badge = ev.ok ? "OK" : "ERROR";
    console.log(`[${badge}] #${ev.legacySaacId} ${ev.nombre}`);
    console.log(
      `  Inscriptos: SAAC ${ev.inscripcionesSaac} / SAMI ${ev.inscripcionesSami} (asisten: ${ev.asistenSaac} / ${ev.asistenSami})`
    );
    console.log(
      `  Pagos:      SAAC $${ev.pagosSaac} | SAMI $${ev.pagosSami}`
    );
    console.log(
      `  Ventas:     SAAC $${ev.ventasSaac} | SAMI $${ev.ventasSami}`
    );
    console.log(
      `  Ofrendas:   SAAC $${ev.ofrendasSaac} | SAMI $${ev.ofrendasSami} (Subsidios: $${ev.subsidiosSaac} / $${ev.subsidiosSami})`
    );
    console.log(
      `  Egresos:    SAAC $${ev.egresosSaac} | SAMI $${ev.egresosSami}`
    );
    console.log(
      `  Saldo Caja: SAAC $${ev.saldoCajaSaac} | SAMI $${ev.saldoCajaSami}`
    );
    if (ev.inscripcionesConDiff > 0) {
      console.log(`  Inscripciones con diferencia: ${ev.inscripcionesConDiff}`);
    }
    for (const d of ev.diffs) {
      console.log(`  - DIFF: ${d}`);
    }
    console.log("");
  }
  console.log(
    `Seguridad: RN-06=${result.seguridad.rn06Ok ? "OK" : "ERROR"} | Teléfonos ".0"=${result.seguridad.telefonosConPuntoCero} | Externos privilegiados=${result.seguridad.usuariosExternosConPrivilegios} | Admin legacy fantasma=${result.seguridad.cuentasAdminLegacyFantasma.length}`
  );
  if (result.erroresGlobales.length > 0) {
    console.error("\nErrores globales:");
    for (const err of result.erroresGlobales) {
      console.error(`  - ${err}`);
    }
  }
  console.log(
    `\nResultado final: ${result.ok ? "RECONCILIACIÓN EXACTA (0 diferencias)" : "DIFERENCIAS DETECTADAS"}\n`
  );
}

if (require.main === module) {
  runReconciliation()
    .then((result) => {
      printReport(result);
      process.exit(result.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error("Error fatal en reconciliación:", err);
      process.exit(1);
    });
}
