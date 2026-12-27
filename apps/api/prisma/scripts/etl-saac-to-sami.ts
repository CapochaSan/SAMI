import { Prisma, PrismaClient } from "@prisma/client";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";
import {
  buildLegacyGrupoKey,
  buildNonDestructivePersonaPatch,
  buildSamiPersonLookupIndex,
  decimalTextToMonto,
  deduplicateEquipoRoles,
  mapEstadoCampamento,
  mapRolEquipo,
  mapRolParticipante,
  mapTipoGrupo,
  matchPersonCascade,
  mergeEquipoCampamentoRole,
  montoToDecimalString,
  normalizeDni,
  normalizeEmail,
  normalizeSexoSaacToSami,
  parseLegacyAdminEmails,
  PersonOverrideEntry,
  resolveCostoPersonalizadoText,
  resolvePersonalAndEmergencyPhones,
  resolveSaacUserAction,
  RolEquipoCampamentoEtl,
  SaacPersonInput,
  SamiPersonIndexEntry,
  splitApellidoNombre,
  sumDecimalTexts
} from "./etl-matching";
import { readRn06Counts, runReconciliation } from "./etl-reconcile";

interface CliArgs {
  mode: "dry-run" | "apply";
  allowNameOnlyMatch: boolean;
  overridesPath: string | null;
}

function parseArgs(argv: string[]): CliArgs {
  const hasDryRun = argv.includes("--dry-run");
  const hasApply = argv.includes("--apply");
  if (hasDryRun === hasApply) {
    throw new Error(
      "Debés indicar exactamente un modo: --dry-run o --apply."
    );
  }
  const ovIdx = argv.indexOf("--overrides");
  const overridesPath =
    ovIdx >= 0 && argv[ovIdx + 1] ? resolve(argv[ovIdx + 1]!) : null;
  return {
    mode: hasApply ? "apply" : "dry-run",
    allowNameOnlyMatch: argv.includes("--allow-name-only-match"),
    overridesPath
  };
}

function loadOverrides(path: string | null): Map<number, PersonOverrideEntry> {
  const map = new Map<number, PersonOverrideEntry>();
  if (!path) return map;
  const raw = JSON.parse(readFileSync(path, "utf8")) as Record<
    string,
    PersonOverrideEntry
  >;
  for (const [key, val] of Object.entries(raw)) {
    const id = Number(key);
    if (Number.isInteger(id) && (val.action === "LINK" || val.action === "CREATE")) {
      map.set(id, val);
    }
  }
  return map;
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

async function getColumns(pool: Pool, tableName: string): Promise<Set<string>> {
  const res = await pool.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [tableName]
  );
  return new Set(res.rows.map((r) => r.column_name));
}

function toUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

function formatDateIso(dt: Date | null): string | null {
  return dt ? dt.toISOString().slice(0, 10) : null;
}

function safeJsonParse(raw: string | null | undefined): Prisma.InputJsonValue | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as Prisma.InputJsonValue;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const saacUrl = process.env["SAAC_SOURCE_DATABASE_URL"];
  const legacyAdminEmail = normalizeEmail(
    process.env["ETL_LEGACY_ADMIN_EMAIL"] || "santyvagnich@gmail.com"
  );
  const legacyAdminEmails = parseLegacyAdminEmails(
    process.env["ETL_LEGACY_ADMIN_EMAILS"]
  );
  const envIglesiaId = process.env["ETL_IGLESIA_ID"]?.trim() || null;

  if (!saacUrl) {
    throw new Error("Falta la variable de entorno SAAC_SOURCE_DATABASE_URL.");
  }
  if (!process.env["DATABASE_URL"]) {
    throw new Error("Falta la variable de entorno DATABASE_URL.");
  }

  const overrides = loadOverrides(args.overridesPath);
  const pool = new Pool({ connectionString: saacUrl, max: 4 });
  const prisma = new PrismaClient();
  const warnings: string[] = [];

  try {
    // =========================================================================
    // Paso 1: Iglesia destino y snapshot previo RN-06
    // =========================================================================
    let iglesiaId = envIglesiaId;
    if (!iglesiaId) {
      const iglesias = await prisma.iglesiaRecord.findMany({
        where: { activo: true },
        select: { id: true, nombre: true }
      });
      if (iglesias.length !== 1) {
        throw new Error(
          `Se esperaba exactamente 1 iglesia activa (encontradas: ${iglesias.length}). Indicá ETL_IGLESIA_ID.`
        );
      }
      iglesiaId = iglesias[0]!.id;
    }

    const baselineRn06 = await readRn06Counts(prisma);
    console.log(
      `[1/10] Iglesia destino: ${iglesiaId} | Snapshot RN-06: notas=${baselineRn06.notasPastoralesConfidenciales}, accesos=${baselineRn06.accesosCompartidosNota}, auditoria=${baselineRn06.auditoriaAccesosConfidenciales}`
    );

    // Detectar tablas y columnas opcionales en origen SAAC
    const hasMedical = await tableExists(pool, "medical_records");
    const hasUserEventRoles = await tableExists(pool, "user_event_roles");
    const hasExternalInvites = await tableExists(pool, "external_invites");
    const hasInstallmentTemplates = await tableExists(pool, "installment_templates");
    const hasInstallmentPlans = await tableExists(pool, "event_installment_plans");
    const hasSalesCredits = await tableExists(pool, "sales_credits");
    const hasOfferingFunds = await tableExists(pool, "offering_funds");
    const hasOfferingAssignments = await tableExists(pool, "offering_assignments");
    const hasExpenses = await tableExists(pool, "expense_transactions");
    const hasGroups = await tableExists(pool, "group_assignments");
    const hasVehicles = await tableExists(pool, "transport_vehicles");
    const hasVehiclePax = await tableExists(pool, "transport_vehicle_passengers");
    const hasTransportLogistics = await tableExists(pool, "transport_logistics");
    const hasActCats = await tableExists(pool, "activity_categories");
    const hasActivities = await tableExists(pool, "schedule_activities");

    const personCols = await getColumns(pool, "persons");
    const eventCols = await getColumns(pool, "events");
    const userCols = await getColumns(pool, "users");
    const enrCols = await getColumns(pool, "enrollments");
    const payCols = await getColumns(pool, "payments");

    // =========================================================================
    // Paso 2: Análisis / Migración de Usuarios
    // =========================================================================
    const saacUsersRes = await pool.query<{
      id: number;
      username: string;
      email: string;
      nombre_completo: string;
      hashed_password: string;
      avatar_url: string | null;
      google_sub: string | null;
      activo: boolean;
    }>(
      `SELECT
         id,
         username,
         email,
         nombre_completo,
         hashed_password,
         ${userCols.has("avatar_url") ? "avatar_url" : "NULL::text AS avatar_url"},
         ${userCols.has("google_sub") ? "google_sub" : "NULL::text AS google_sub"},
         activo
       FROM users ORDER BY id ASC`
    );

    const samiUsers = await prisma.usuarioRecord.findMany({
      select: { id: true, email: true }
    });
    const samiUsersByEmail = new Map(
      samiUsers.map((u) => [normalizeEmail(u.email), u])
    );

    const legacyAdminUser = samiUsersByEmail.get(legacyAdminEmail);
    if (!legacyAdminUser) {
      throw new Error(
        `No existe el usuario administrador destino "${legacyAdminEmail}" en SAMI.`
      );
    }

    const saacUserIdToSamiId = new Map<number, string>();
    const usersSummary = {
      reutilizados: 0,
      remapeadosAdminLegacy: 0,
      creadosSoloCampamento: 0
    };
    const usersToCreate: Array<{ saacId: number; email: string }> = [];

    for (const su of saacUsersRes.rows) {
      const resolution = resolveSaacUserAction(
        su,
        samiUsersByEmail,
        legacyAdminEmail,
        legacyAdminEmails
      );
      if (resolution.action === "REMAP_LEGACY_ADMIN") {
        saacUserIdToSamiId.set(su.id, legacyAdminUser.id);
        usersSummary.remapeadosAdminLegacy++;
      } else if (resolution.action === "REUSE_EXISTING") {
        saacUserIdToSamiId.set(su.id, resolution.samiUserId);
        usersSummary.reutilizados++;
      } else {
        usersSummary.creadosSoloCampamento++;
        usersToCreate.push({ saacId: su.id, email: resolution.payload.email });
        if (args.mode === "apply") {
          const created = await prisma.usuarioRecord.upsert({
            where: { email: resolution.payload.email },
            update: {}, // Jamás degradar ni sobrescribir usuarios existentes
            create: {
              email: resolution.payload.email,
              passwordHash: resolution.payload.passwordHash,
              avatarUrl: resolution.payload.avatarUrl,
              googleSub: resolution.payload.googleSub,
              activo: resolution.payload.activo,
              rol: "SERVIDOR",
              estadoVinculacion: "SOLO_CAMPAMENTO",
              esAncianoOPastor: false,
              esSuperAdmin: false,
              iglesiaId
            },
            select: { id: true, email: true }
          });
          saacUserIdToSamiId.set(su.id, created.id);
          samiUsersByEmail.set(normalizeEmail(created.email), created);
        }
      }
    }
    const resolveActor = (saacUserId: number | null | undefined): string =>
      (saacUserId ? saacUserIdToSamiId.get(saacUserId) : undefined) ??
      legacyAdminUser.id;

    console.log(
      `[2/10] Usuarios: reutilizados=${usersSummary.reutilizados}, adminLegacy=${usersSummary.remapeadosAdminLegacy}, nuevosSOLO_CAMPAMENTO=${usersSummary.creadosSoloCampamento}`
    );

    // =========================================================================
    // Paso 3: Matching en Cascada y Fusión No Destructiva de Personas
    // =========================================================================
    const saacPersonsRes = await pool.query<SaacPersonInput>(
      `SELECT
         p.id,
         ${personCols.has("sami_persona_id") ? "p.sami_persona_id" : "NULL::text AS sami_persona_id"},
         p.dni,
         p.nombre_completo,
         ${personCols.has("apellido") ? "p.apellido" : "NULL::text AS apellido"},
         ${personCols.has("nombre") ? "p.nombre" : "NULL::text AS nombre"},
         p.fecha_nacimiento::text AS fecha_nacimiento,
         p.sexo,
         ${personCols.has("direccion") ? "p.direccion" : "NULL::text AS direccion"},
         ${personCols.has("tutor_nombre") ? "p.tutor_nombre" : "NULL::text AS tutor_nombre"},
         ${personCols.has("tutor_telefono") ? "p.tutor_telefono" : "NULL::text AS tutor_telefono"},
         ${personCols.has("telefono_personal") ? "p.telefono_personal" : "NULL::text AS telefono_personal"}
         ${
           hasMedical
             ? `, m.tutor_nombre AS medical_tutor_nombre, m.tutor_telefono_emergencia AS medical_tutor_telefono`
             : `, NULL::text AS medical_tutor_nombre, NULL::text AS medical_tutor_telefono`
         }
       FROM persons p
       ${hasMedical ? "LEFT JOIN medical_records m ON m.persona_id = p.id" : ""}
       ORDER BY p.id ASC`
    );

    const samiPersonasRaw = await prisma.personaRecord.findMany({
      where: { eliminado: false },
      select: {
        id: true,
        dni: true,
        nombre: true,
        apellido: true,
        fechaNacimiento: true,
        sexo: true,
        telefonoNormalizado: true,
        domicilio: true,
        tutorNombre: true,
        telefonoEmergencia: true
      }
    });
    const samiPersonasIndex: SamiPersonIndexEntry[] = samiPersonasRaw.map((p) => ({
      id: p.id,
      dni: p.dni,
      nombre: p.nombre,
      apellido: p.apellido,
      fechaNacimiento: formatDateIso(p.fechaNacimiento),
      sexo: p.sexo,
      telefonoNormalizado: p.telefonoNormalizado,
      domicilio: p.domicilio,
      tutorNombre: p.tutorNombre,
      telefonoEmergencia: p.telefonoEmergencia
    }));
    const personIndex = buildSamiPersonLookupIndex(samiPersonasIndex);

    const personPlan: Array<{
      saac: SaacPersonInput;
      method: string;
      samiId: string | null;
      reason: string;
      patch: Record<string, unknown>;
      conflicts: Array<{ campo: string; valorSami: string; valorSaac: string }>;
    }> = [];
    const matchCounts: Record<string, number> = {};
    const nameOnlyCases: Array<{
      saacId: number;
      saacNombre: string;
      saacDni: string;
      saacDob: string | null;
      samiId: string;
      samiNombre: string;
      samiDni: string | null;
      samiDob: string | null;
    }> = [];

    for (const sp of saacPersonsRes.rows) {
      const m = matchPersonCascade(sp, personIndex, overrides);
      matchCounts[m.method] = (matchCounts[m.method] ?? 0) + 1;

      if (m.method === "MATCH_BY_NAME_ONLY" && m.samiPerson) {
        nameOnlyCases.push({
          saacId: sp.id,
          saacNombre: sp.nombre_completo,
          saacDni: sp.dni,
          saacDob: sp.fecha_nacimiento,
          samiId: m.samiPerson.id,
          samiNombre: `${m.samiPerson.apellido} ${m.samiPerson.nombre}`,
          samiDni: m.samiPerson.dni,
          samiDob: m.samiPerson.fechaNacimiento
        });
      }

      if (m.samiPerson) {
        const nd = buildNonDestructivePersonaPatch(m.samiPerson, sp);
        personPlan.push({
          saac: sp,
          method: m.method,
          samiId: m.samiPerson.id,
          reason: m.reason,
          patch: nd.patch,
          conflicts: nd.conflicts
        });
      } else {
        personPlan.push({
          saac: sp,
          method: m.method,
          samiId: null,
          reason: m.reason,
          patch: {},
          conflicts: []
        });
      }
    }

    // Lectura de eventos para proyección en dry-run y migración
    const saacEventsRes = await pool.query<{
      id: number;
      nombre: string;
      anio: number;
      costo_base: string;
      costo_profe: string | null;
      ubicacion: string | null;
      ubicacion_url: string | null;
      coordenadas: string | null;
      es_general_iglesia: boolean;
      ministerio_id: string | null;
      fecha_inicio: string;
      fecha_fin: string;
      hora_inicio: string | null;
      hora_fin: string | null;
      sami_agenda_event_id: string | null;
      permitir_solapamiento_cronograma: boolean;
      cronograma_hitos_por_dia: string | null;
      activo: boolean;
      status: string | null;
    }>(
      `SELECT
         id,
         nombre,
         anio,
         costo_base::text AS costo_base,
         ${eventCols.has("costo_profe") ? "costo_profe::text" : "NULL::text"} AS costo_profe,
         ${eventCols.has("ubicacion") ? "ubicacion" : "NULL::text"} AS ubicacion,
         ${eventCols.has("ubicacion_url") ? "ubicacion_url" : "NULL::text"} AS ubicacion_url,
         ${eventCols.has("coordenadas") ? "coordenadas" : "NULL::text"} AS coordenadas,
         ${eventCols.has("es_general_iglesia") ? "es_general_iglesia" : "TRUE"} AS es_general_iglesia,
         ${eventCols.has("ministerio_id") ? "ministerio_id" : "NULL::text"} AS ministerio_id,
         fecha_inicio::text AS fecha_inicio,
         fecha_fin::text AS fecha_fin,
         ${eventCols.has("hora_inicio") ? "hora_inicio" : "NULL::text"} AS hora_inicio,
         ${eventCols.has("hora_fin") ? "hora_fin" : "NULL::text"} AS hora_fin,
         ${eventCols.has("sami_agenda_event_id") ? "sami_agenda_event_id" : "NULL::text"} AS sami_agenda_event_id,
         ${eventCols.has("permitir_solapamiento_cronograma") ? "permitir_solapamiento_cronograma" : "TRUE"} AS permitir_solapamiento_cronograma,
         ${eventCols.has("cronograma_hitos_por_dia") ? "cronograma_hitos_por_dia" : "NULL::text"} AS cronograma_hitos_por_dia,
         activo,
         ${eventCols.has("status") ? "status" : "'ACTIVE'"} AS status
       FROM events ORDER BY id ASC`
    );

    const pagosTotalesSaac = await pool.query<{ monto: string }>(
      `SELECT monto::text FROM payments`
    );
    const ventasTotalesSaac = hasSalesCredits
      ? await pool.query<{ monto: string }>(`SELECT monto::text FROM sales_credits`)
      : { rows: [] };
    const ofrendasTotalesSaac = hasOfferingFunds
      ? await pool.query<{ monto_total: string }>(`SELECT monto_total::text FROM offering_funds`)
      : { rows: [] };
    const egresosTotalesSaac = hasExpenses
      ? await pool.query<{ amount: string }>(`SELECT amount::text FROM expense_transactions`)
      : { rows: [] };

    const totalPagos = sumDecimalTexts(pagosTotalesSaac.rows.map((r) => r.monto));
    const totalVentas = sumDecimalTexts(ventasTotalesSaac.rows.map((r) => r.monto));
    const totalOfrendas = sumDecimalTexts(
      ofrendasTotalesSaac.rows.map((r) => r.monto_total)
    );
    const totalEgresos = sumDecimalTexts(
      egresosTotalesSaac.rows.map((r) => r.amount)
    );

    if (args.mode === "dry-run") {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const reportsDir = resolve(__dirname, "reports");
      mkdirSync(reportsDir, { recursive: true });
      const jsonPath = resolve(reportsDir, `etl-dry-run-${stamp}.json`);
      const mdPath = resolve(reportsDir, `etl-dry-run-${stamp}.md`);

      const conflictsTotal = personPlan.reduce(
        (acc, p) => acc + p.conflicts.length,
        0
      );

      const personasACrear = personPlan
        .filter((p) => p.samiId === null)
        .map((p) => {
          const { apellido, nombre } = splitApellidoNombre(
            p.saac.apellido,
            p.saac.nombre,
            p.saac.nombre_completo
          );
          return {
            saacId: p.saac.id,
            nombre,
            apellido,
            dni: normalizeDni(p.saac.dni) ?? p.saac.dni,
            fechaNacimiento: p.saac.fecha_nacimiento?.slice(0, 10) ?? null
          };
        });

      const reportData = {
        generadoEn: new Date().toISOString(),
        modo: "dry-run",
        iglesiaId,
        baselineRn06,
        usuarios: { ...usersSummary, aCrear: usersToCreate },
        personas: {
          totalSaac: saacPersonsRes.rows.length,
          matchCounts,
          totalConflictosNoDestructivos: conflictsTotal,
          casosSoloPorNombre: nameOnlyCases,
          personasACrear,
          conflictos: personPlan
            .filter((p) => p.conflicts.length > 0)
            .map((p) => ({
              saacId: p.saac.id,
              nombre: p.saac.nombre_completo,
              samiId: p.samiId,
              conflicts: p.conflicts
            }))
        },
        eventos: saacEventsRes.rows.length,
        totalesFinancieros: {
          pagos: montoToDecimalString(totalPagos),
          ventas: montoToDecimalString(totalVentas),
          ofrendasPozo: montoToDecimalString(totalOfrendas),
          egresos: montoToDecimalString(totalEgresos)
        },
        advertencias: warnings
      };

      writeFileSync(jsonPath, JSON.stringify(reportData, null, 2), "utf8");

      const mdLines = [
        `# Reporte Dry-Run ETL: SAAC → SAMI v2.0.0`,
        ``,
        `- **Fecha:** ${reportData.generadoEn}`,
        `- **Iglesia destino:** \`${iglesiaId}\``,
        `- **Snapshot RN-06 previo:** notas=${baselineRn06.notasPastoralesConfidenciales}, accesos=${baselineRn06.accesosCompartidosNota}, auditoria=${baselineRn06.auditoriaAccesosConfidenciales}`,
        ``,
        `## 1. Usuarios`,
        `| Acción | Cantidad |`,
        `| :--- | ---: |`,
        `| Reutilizados (existían en SAMI) | ${usersSummary.reutilizados} |`,
        `| Remapeados desde cuentas admin legacy | ${usersSummary.remapeadosAdminLegacy} |`,
        `| Nuevos \`SOLO_CAMPAMENTO\` | ${usersSummary.creadosSoloCampamento} |`,
        ``,
        `## 2. Personas (${saacPersonsRes.rows.length} en SAAC)`,
        `| Método de matching | Cantidad |`,
        `| :--- | ---: |`,
        ...Object.entries(matchCounts).map(([k, v]) => `| \`${k}\` | ${v} |`),
        ``,
        `- **Conflictos no destructivos detectados (se conserva el dato de SAMI):** ${conflictsTotal}`,
        `- **Casos \`MATCH_BY_NAME_ONLY\` para revisión humana:** ${nameOnlyCases.length}`,
        `- **Personas nuevas a crear (\`CREATED_NEW\`):** ${personasACrear.length}`,
        ``
      ];

      if (personasACrear.length > 0) {
        mdLines.push(`### Personas nuevas a crear (auditoría previa)`);
        mdLines.push(`| SAAC ID | Apellido | Nombre | DNI | Fecha de nacimiento |`);
        mdLines.push(`| ---: | :--- | :--- | :--- | :--- |`);
        for (const p of personasACrear) {
          mdLines.push(
            `| ${p.saacId} | ${p.apellido} | ${p.nombre} | ${p.dni} | ${p.fechaNacimiento ?? "—"} |`
          );
        }
        mdLines.push(``);
      }

      if (nameOnlyCases.length > 0) {
        mdLines.push(`### Casos MATCH_BY_NAME_ONLY`);
        mdLines.push(`| SAAC ID | Nombre SAAC | DNI SAAC | Nac. SAAC | SAMI ID | Nombre SAMI | DNI SAMI | Nac. SAMI |`);
        mdLines.push(`| ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |`);
        for (const c of nameOnlyCases) {
          mdLines.push(
            `| ${c.saacId} | ${c.saacNombre} | ${c.saacDni} | ${c.saacDob ?? "—"} | \`${c.samiId}\` | ${c.samiNombre} | ${c.samiDni ?? "—"} | ${c.samiDob ?? "—"} |`
          );
        }
        mdLines.push(``);
      }

      mdLines.push(`## 3. Totales financieros origen (SAAC)`);
      mdLines.push(`| Concepto | Total ARS |`);
      mdLines.push(`| :--- | ---: |`);
      mdLines.push(`| Pagos directos | $${montoToDecimalString(totalPagos)} |`);
      mdLines.push(`| Ventas autogestión | $${montoToDecimalString(totalVentas)} |`);
      mdLines.push(`| Ofrendas (pozo) | $${montoToDecimalString(totalOfrendas)} |`);
      mdLines.push(`| Egresos | $${montoToDecimalString(totalEgresos)} |`);
      mdLines.push(``);
      mdLines.push(`> **Sin escrituras realizadas.** Revisá este reporte antes de ejecutar \`--apply\`.`);

      writeFileSync(mdPath, mdLines.join("\n"), "utf8");
      console.log(`\n[DRY-RUN COMPLETO] Reportes generados:\n  - ${mdPath}\n  - ${jsonPath}\n`);
      return;
    }

    // Guardia de seguridad en --apply para casos ambiguos MATCH_BY_NAME_ONLY
    if (nameOnlyCases.length > 0 && !args.allowNameOnlyMatch) {
      throw new Error(
        `Se detectaron ${nameOnlyCases.length} coincidencia(s) MATCH_BY_NAME_ONLY sin resolver. Ejecutá --dry-run, revisalas con --overrides o confirmá explícitamente con --allow-name-only-match.`
      );
    }

    // Aplicar Personas
    const saacPersonIdToSamiId = new Map<number, string>();
    let personasCreadas = 0;
    let personasActualizadas = 0;

    for (const item of personPlan) {
      const sp = item.saac;
      if (item.samiId) {
        saacPersonIdToSamiId.set(sp.id, item.samiId);
        if (Object.keys(item.patch).length > 0) {
          const updateData: Prisma.PersonaRecordUpdateInput = {};
          if (typeof item.patch["dni"] === "string") updateData.dni = item.patch["dni"];
          if (typeof item.patch["fechaNacimiento"] === "string") {
            updateData.fechaNacimiento = toUtcDate(item.patch["fechaNacimiento"]);
          }
          if (
            item.patch["sexo"] === "MASCULINO" ||
            item.patch["sexo"] === "FEMENINO"
          ) {
            updateData.sexo = item.patch["sexo"];
          }
          if (typeof item.patch["domicilio"] === "string") {
            updateData.domicilio = item.patch["domicilio"];
          }
          if (typeof item.patch["tutorNombre"] === "string") {
            updateData.tutorNombre = item.patch["tutorNombre"];
          }
          if (typeof item.patch["telefonoEmergencia"] === "string") {
            updateData.telefonoEmergencia = item.patch["telefonoEmergencia"];
          }
          if (typeof item.patch["telefonoNormalizado"] === "string") {
            updateData.telefonoNormalizado = item.patch["telefonoNormalizado"];
          }
          await prisma.personaRecord.update({
            where: { id: item.samiId },
            data: updateData
          });
          personasActualizadas++;
        }
      } else {
        const { apellido, nombre } = splitApellidoNombre(
          sp.apellido,
          sp.nombre,
          sp.nombre_completo
        );
        const { telefonoPersonal, telefonoEmergencia } =
          resolvePersonalAndEmergencyPhones({
            telefonoPersonal: sp.telefono_personal,
            tutorTelefono: sp.tutor_telefono,
            medicalTutorTelefono: sp.medical_tutor_telefono
          });
        const dniClean = normalizeDni(sp.dni);
        const created = await prisma.personaRecord.create({
          data: {
            dni: dniClean,
            nombre,
            apellido,
            fechaNacimiento: sp.fecha_nacimiento
              ? toUtcDate(sp.fecha_nacimiento)
              : null,
            sexo: normalizeSexoSaacToSami(sp.sexo),
            telefonoNormalizado: telefonoPersonal,
            domicilio: sp.direccion?.trim() || null,
            tutorNombre:
              (sp.tutor_nombre || sp.medical_tutor_nombre || "").trim() || null,
            telefonoEmergencia,
            estado: "VISITANTE_NUEVO"
          },
          select: { id: true }
        });
        await prisma.seguimientoOperativo.create({
          data: {
            personaId: created.id,
            tipo: "SEGUIMIENTO_INICIAL",
            estadoTarea: "COMPLETADA",
            fecha: new Date(),
            fechaCompletado: new Date(),
            autorId: legacyAdminUser.id,
            nota: `Migrado desde historial SAAC v1 (SAAC person_id=${sp.id}).`
          }
        });
        saacPersonIdToSamiId.set(sp.id, created.id);
        personasCreadas++;
      }
    }
    console.log(
      `[3/10] Personas: creadas=${personasCreadas}, completadasNoDestructivo=${personasActualizadas}`
    );

    // =========================================================================
    // Paso 4: Campamentos (SAAC.events -> camp_campamentos)
    // =========================================================================
    const ministeriosValidos = new Set(
      (await prisma.ministerioRecord.findMany({ select: { id: true } })).map(
        (m) => m.id
      )
    );
    const reunionesValidas = new Set(
      (await prisma.reunionAgendaRecord.findMany({ select: { id: true } })).map(
        (r) => r.id
      )
    );

    const saacEventIdToSamiId = new Map<number, string>();
    const saacEventCosts = new Map<
      number,
      { costoBase: string; costoProfe: string }
    >();

    for (const ev of saacEventsRes.rows) {
      const costoBaseText = montoToDecimalString(decimalTextToMonto(ev.costo_base));
      const costoProfeText = ev.costo_profe
        ? montoToDecimalString(decimalTextToMonto(ev.costo_profe))
        : montoToDecimalString(
            decimalTextToMonto(ev.costo_base).centavos > 0
              ? decimalTextToMonto(
                  `${Math.round(decimalTextToMonto(ev.costo_base).centavos / 2) / 100}`
                )
              : decimalTextToMonto("0")
          );
      saacEventCosts.set(ev.id, {
        costoBase: costoBaseText,
        costoProfe: costoProfeText
      });

      let ministerioId: string | null = null;
      if (ev.ministerio_id) {
        if (ministeriosValidos.has(ev.ministerio_id)) {
          ministerioId = ev.ministerio_id;
        } else {
          warnings.push(
            `Evento SAAC #${ev.id}: ministerio_id "${ev.ministerio_id}" no existe en SAMI; se guarda null.`
          );
        }
      }

      const reunionAgendaId =
        ev.sami_agenda_event_id && reunionesValidas.has(ev.sami_agenda_event_id)
          ? ev.sami_agenda_event_id
          : null;

      const camp = await prisma.campamento.upsert({
        where: { legacySaacId: ev.id },
        update: {
          nombre: ev.nombre,
          ministerioId,
          reunionAgendaId,
          lugar: ev.ubicacion?.trim() || "",
          ubicacionUrl: ev.ubicacion_url?.trim() || null,
          coordenadas: ev.coordenadas?.trim() || null,
          esGeneralIglesia: Boolean(ev.es_general_iglesia),
          fechaInicio: toUtcDate(ev.fecha_inicio),
          fechaFin: toUtcDate(ev.fecha_fin),
          horaInicio: ev.hora_inicio || null,
          horaFin: ev.hora_fin || null,
          costoBase: new Prisma.Decimal(costoBaseText),
          costoProfe: new Prisma.Decimal(costoProfeText),
          estado: mapEstadoCampamento(ev.status, ev.activo),
          permitirSolapamientoCronograma: Boolean(
            ev.permitir_solapamiento_cronograma
          ),
          hitosCronogramaPorDia: safeJsonParse(ev.cronograma_hitos_por_dia)
        },
        create: {
          iglesiaId,
          legacySaacId: ev.id,
          nombre: ev.nombre,
          ministerioId,
          reunionAgendaId,
          lugar: ev.ubicacion?.trim() || "",
          ubicacionUrl: ev.ubicacion_url?.trim() || null,
          coordenadas: ev.coordenadas?.trim() || null,
          esGeneralIglesia: Boolean(ev.es_general_iglesia),
          fechaInicio: toUtcDate(ev.fecha_inicio),
          fechaFin: toUtcDate(ev.fecha_fin),
          horaInicio: ev.hora_inicio || null,
          horaFin: ev.hora_fin || null,
          costoBase: new Prisma.Decimal(costoBaseText),
          costoProfe: new Prisma.Decimal(costoProfeText),
          estado: mapEstadoCampamento(ev.status, ev.activo),
          permitirSolapamientoCronograma: Boolean(
            ev.permitir_solapamiento_cronograma
          ),
          hitosCronogramaPorDia: safeJsonParse(ev.cronograma_hitos_por_dia)
        },
        select: { id: true }
      });
      saacEventIdToSamiId.set(ev.id, camp.id);
    }
    console.log(`[4/10] Campamentos migrados: ${saacEventIdToSamiId.size}`);

    // =========================================================================
    // Paso 5: Equipo de campamento e invitaciones externas
    // =========================================================================
    let equiposCount = 0;
    if (hasUserEventRoles) {
      const rolesRes = await pool.query<{
        user_id: number;
        evento_id: number;
        rol_evento_acceso: string;
      }>(`SELECT user_id, evento_id, rol_evento_acceso FROM user_event_roles`);

      const rawEquipos: Array<{
        campamentoId: string;
        usuarioId: string;
        rolCampamento: RolEquipoCampamentoEtl;
      }> = [];
      for (const r of rolesRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(r.evento_id);
        const usuarioId = saacUserIdToSamiId.get(r.user_id);
        if (!campamentoId || !usuarioId) continue;
        rawEquipos.push({
          campamentoId,
          usuarioId,
          rolCampamento: mapRolEquipo(r.rol_evento_acceso)
        });
      }

      const equiposConsolidados = deduplicateEquipoRoles(rawEquipos);
      for (const eq of equiposConsolidados) {
        const existente = await prisma.equipoCampamento.findUnique({
          where: {
            campamentoId_usuarioId: {
              campamentoId: eq.campamentoId,
              usuarioId: eq.usuarioId
            }
          },
          select: { rolCampamento: true }
        });
        const rolFinal = existente
          ? mergeEquipoCampamentoRole(
              existente.rolCampamento as RolEquipoCampamentoEtl,
              eq.rolCampamento
            )
          : eq.rolCampamento;

        await prisma.equipoCampamento.upsert({
          where: {
            campamentoId_usuarioId: {
              campamentoId: eq.campamentoId,
              usuarioId: eq.usuarioId
            }
          },
          update: {
            rolCampamento: rolFinal,
            activo: true
          },
          create: {
            campamentoId: eq.campamentoId,
            usuarioId: eq.usuarioId,
            rolCampamento: rolFinal,
            activo: true
          }
        });
        equiposCount++;
      }
    }

    let invCount = 0;
    if (hasExternalInvites) {
      const invRes = await pool.query<{
        token: string;
        event_id: number;
        email: string | null;
        role: string;
        expires_at: Date;
        used_at: Date | null;
        created_by_user_id: number | null;
        revoked: boolean;
      }>(
        `SELECT token, event_id, email, role, expires_at, used_at, created_by_user_id, revoked
         FROM external_invites`
      );
      for (const inv of invRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(inv.event_id);
        if (!campamentoId) continue;
        await prisma.invitacionExternaCampamento.upsert({
          where: { token: inv.token },
          update: {
            usadaEn: inv.used_at,
            revocada: Boolean(inv.revoked)
          },
          create: {
            campamentoId,
            email: normalizeEmail(inv.email || "sin-email@saac.local"),
            rolCampamento: mapRolEquipo(inv.role),
            token: inv.token,
            expiraEn: new Date(inv.expires_at),
            usadaEn: inv.used_at ? new Date(inv.used_at) : null,
            revocada: Boolean(inv.revoked),
            creadaPorUsuarioId: resolveActor(inv.created_by_user_id)
          }
        });
        invCount++;
      }
    }
    console.log(
      `[5/10] Equipos=${equiposCount}, Invitaciones externas=${invCount}`
    );

    // =========================================================================
    // Paso 6: Planes de cuotas (plantillas sin auto-asignar)
    // =========================================================================
    const saacTemplateIdToSamiId = new Map<number, string>();
    if (hasInstallmentTemplates) {
      const tplRes = await pool.query<{
        id: number;
        evento_id: number;
        nombre: string;
        descripcion: string | null;
      }>(`SELECT id, evento_id, nombre, descripcion FROM installment_templates`);
      const planRows = hasInstallmentPlans
        ? (
            await pool.query<{
              template_id: number | null;
              nombre: string;
              monto: string;
              fecha_vencimiento: string;
              orden: number;
            }>(
              `SELECT template_id, nombre, monto::text AS monto, fecha_vencimiento::text AS fecha_vencimiento, orden
               FROM event_installment_plans ORDER BY orden ASC`
            )
          ).rows
        : [];

      for (const tpl of tplRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(tpl.evento_id);
        if (!campamentoId) continue;
        const cuotas = planRows.filter((p) => p.template_id === tpl.id);
        const montoTotal = sumDecimalTexts(cuotas.map((c) => c.monto));
        const saved = await prisma.planCuotasCampamento.upsert({
          where: { legacySaacId: tpl.id },
          update: {
            nombre: tpl.nombre,
            descripcion: tpl.descripcion?.trim() || "",
            cantidadCuotas: cuotas.length || 1,
            montoTotal: new Prisma.Decimal(montoToDecimalString(montoTotal)),
            detalleCuotas: cuotas.map((c, idx) => ({
              numero: c.orden || idx + 1,
              descripcion: c.nombre,
              monto: montoToDecimalString(decimalTextToMonto(c.monto)),
              vencimiento: c.fecha_vencimiento.slice(0, 10)
            }))
          },
          create: {
            campamentoId,
            legacySaacId: tpl.id,
            nombre: tpl.nombre,
            descripcion: tpl.descripcion?.trim() || "",
            cantidadCuotas: cuotas.length || 1,
            montoTotal: new Prisma.Decimal(montoToDecimalString(montoTotal)),
            detalleCuotas: cuotas.map((c, idx) => ({
              numero: c.orden || idx + 1,
              descripcion: c.nombre,
              monto: montoToDecimalString(decimalTextToMonto(c.monto)),
              vencimiento: c.fecha_vencimiento.slice(0, 10)
            })),
            activo: true
          },
          select: { id: true }
        });
        saacTemplateIdToSamiId.set(tpl.id, saved.id);
      }
    }
    console.log(`[6/10] Planes de cuotas: ${saacTemplateIdToSamiId.size}`);

    // =========================================================================
    // Paso 7: Inscripciones (camp_inscripciones)
    // =========================================================================
    const habitacionPorEnr = new Map<number, string>();
    if (hasGroups) {
      const habRes = await pool.query<{
        inscripcion_id: number;
        nombre_grupo: string;
      }>(
        `SELECT inscripcion_id, nombre_grupo FROM group_assignments WHERE tipo_grupo = 'HABITACION'`
      );
      for (const h of habRes.rows) {
        habitacionPorEnr.set(h.inscripcion_id, h.nombre_grupo);
      }
    }

    const saacEnrRes = await pool.query<{
      id: number;
      evento_id: number;
      persona_id: number;
      rol_evento: string;
      estado_inscripcion: string;
      tarifa_asignada: string;
      installment_template_id: number | null;
      obra_social: string | null;
      grupo_sanguineo: string | null;
      alergias_condiciones: string | null;
      restriccion_alimentaria: string | null;
      med_obra_social: string | null;
      med_grupo_sanguineo: string | null;
      med_alergias: string | null;
      med_restricciones: string | null;
      med_menu_especial: string | null;
      med_observaciones: string | null;
      med_tutor_nombre: string | null;
      med_tutor_tel: string | null;
    }>(
      `SELECT
         e.id,
         e.evento_id,
         e.persona_id,
         e.rol_evento,
         e.estado_inscripcion,
         e.tarifa_asignada::text AS tarifa_asignada,
         ${enrCols.has("installment_template_id") ? "e.installment_template_id" : "NULL::int AS installment_template_id"},
         e.obra_social,
         e.grupo_sanguineo,
         e.alergias_condiciones,
         e.restriccion_alimentaria
         ${
           hasMedical
             ? `, m.obra_social AS med_obra_social,
                  m.grupo_sanguineo AS med_grupo_sanguineo,
                  m.alergias AS med_alergias,
                  m.restricciones_alimentarias AS med_restricciones,
                  m.menu_especial AS med_menu_especial,
                  m.observaciones_medicas AS med_observaciones,
                  m.tutor_nombre AS med_tutor_nombre,
                  m.tutor_telefono_emergencia AS med_tutor_tel`
             : `, NULL::text AS med_obra_social,
                  NULL::text AS med_grupo_sanguineo,
                  NULL::text AS med_alergias,
                  NULL::text AS med_restricciones,
                  NULL::text AS med_menu_especial,
                  NULL::text AS med_observaciones,
                  NULL::text AS med_tutor_nombre,
                  NULL::text AS med_tutor_tel`
         }
       FROM enrollments e
       ${hasMedical ? "LEFT JOIN medical_records m ON m.persona_id = e.persona_id" : ""}
       ORDER BY e.id ASC`
    );

    const saacEnrIdToSamiId = new Map<number, string>();
    for (const e of saacEnrRes.rows) {
      const campamentoId = saacEventIdToSamiId.get(e.evento_id);
      const personaId = saacPersonIdToSamiId.get(e.persona_id);
      const costs = saacEventCosts.get(e.evento_id);
      if (!campamentoId || !personaId || !costs) continue;

      const rol = mapRolParticipante(e.rol_evento);
      const costoPersText = resolveCostoPersonalizadoText({
        rolSami: rol,
        tarifaSaacText: e.tarifa_asignada,
        costoBaseText: costs.costoBase,
        costoProfeText: costs.costoProfe
      });
      const planCuotasId = e.installment_template_id
        ? saacTemplateIdToSamiId.get(e.installment_template_id) ?? null
        : null;
      const asiste = (e.estado_inscripcion ?? "").toLowerCase() !== "cancelada";

      const data = {
        rol,
        estadoInscripcion: e.estado_inscripcion || "PENDIENTE",
        asiste,
        planCuotasId,
        costoPersonalizado: costoPersText
          ? new Prisma.Decimal(costoPersText)
          : null,
        habitacion: habitacionPorEnr.get(e.id) ?? null,
        obraSocial: e.med_obra_social || e.obra_social || null,
        grupoSanguineo: e.med_grupo_sanguineo || e.grupo_sanguineo || null,
        alergias: e.med_alergias || e.alergias_condiciones || null,
        restriccionesAlimentarias:
          e.med_restricciones || e.restriccion_alimentaria || null,
        menuEspecial: e.med_menu_especial || null,
        observacionesMedicas: e.med_observaciones || null,
        contactoEmergenciaNombre: e.med_tutor_nombre || null,
        contactoEmergenciaTelefono: e.med_tutor_tel || null,
        legacySaacId: e.id
      };

      const saved = await prisma.inscripcionCampamento.upsert({
        where: { campamentoId_personaId: { campamentoId, personaId } },
        update: data,
        create: { campamentoId, personaId, ...data },
        select: { id: true }
      });
      saacEnrIdToSamiId.set(e.id, saved.id);
    }
    console.log(`[7/10] Inscripciones migradas: ${saacEnrIdToSamiId.size}`);

    // =========================================================================
    // Paso 8: Finanzas (camp_pagos y camp_movimientos_caja)
    // =========================================================================
    const saacPayRes = await pool.query<{
      id: number;
      inscripcion_id: number;
      evento_id: number;
      monto: string;
      metodo_pago: string;
      fecha_pago: string;
      comprobante: string | null;
      concepto: string | null;
      observaciones: string | null;
      registrado_por_id: number | null;
    }>(
      `SELECT
         id, inscripcion_id, evento_id, monto::text AS monto, metodo_pago,
         fecha_pago::text AS fecha_pago, comprobante,
         ${payCols.has("concepto") ? "concepto" : "NULL::text AS concepto"},
         observaciones, registrado_por_id
       FROM payments ORDER BY id ASC`
    );

    for (const p of saacPayRes.rows) {
      const campamentoId = saacEventIdToSamiId.get(p.evento_id);
      const inscripcionId = saacEnrIdToSamiId.get(p.inscripcion_id);
      if (!campamentoId || !inscripcionId) continue;
      const montoStr = montoToDecimalString(decimalTextToMonto(p.monto));
      await prisma.pagoCampamento.upsert({
        where: { legacySaacId: p.id },
        update: {
          monto: new Prisma.Decimal(montoStr),
          fecha: toUtcDate(p.fecha_pago),
          medioPago: p.metodo_pago,
          concepto: p.concepto || p.observaciones || null,
          comprobante: p.comprobante || null
        },
        create: {
          campamentoId,
          inscripcionId,
          legacySaacId: p.id,
          monto: new Prisma.Decimal(montoStr),
          fecha: toUtcDate(p.fecha_pago),
          medioPago: p.metodo_pago,
          concepto: p.concepto || p.observaciones || null,
          comprobante: p.comprobante || null,
          registradoPorUsuarioId: resolveActor(p.registrado_por_id)
        }
      });
    }

    let movsCount = 0;
    if (hasSalesCredits) {
      const scRes = await pool.query<{
        id: number;
        inscripcion_id: number;
        evento_id: number;
        actividad: string;
        monto: string;
        fecha_acreditacion: string;
        registrado_por_id: number | null;
      }>(
        `SELECT id, inscripcion_id, evento_id, actividad, monto::text AS monto,
                fecha_acreditacion::text AS fecha_acreditacion, registrado_por_id
         FROM sales_credits ORDER BY id ASC`
      );
      for (const s of scRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(s.evento_id);
        const inscripcionId = saacEnrIdToSamiId.get(s.inscripcion_id) ?? null;
        if (!campamentoId) continue;
        const montoStr = montoToDecimalString(decimalTextToMonto(s.monto));
        await prisma.movimientoCajaCampamento.upsert({
          where: {
            legacyTabla_legacySaacId: {
              legacyTabla: "sales_credits",
              legacySaacId: s.id
            }
          },
          update: {
            inscripcionId,
            monto: new Prisma.Decimal(montoStr),
            descripcion: s.actividad,
            fecha: toUtcDate(s.fecha_acreditacion)
          },
          create: {
            campamentoId,
            inscripcionId,
            tipo: "VENTA",
            categoria: "VENTA_AUTOGESTION",
            descripcion: s.actividad,
            monto: new Prisma.Decimal(montoStr),
            fecha: toUtcDate(s.fecha_acreditacion),
            registradoPorUsuarioId: resolveActor(s.registrado_por_id),
            legacyTabla: "sales_credits",
            legacySaacId: s.id
          }
        });
        movsCount++;
      }
    }

    if (hasOfferingFunds) {
      const ofRes = await pool.query<{
        id: number;
        evento_id: number;
        origen: string;
        monto_total: string;
        fecha_ingreso: string;
        registrado_por_id: number | null;
      }>(
        `SELECT id, evento_id, origen, monto_total::text AS monto_total,
                fecha_ingreso::text AS fecha_ingreso, registrado_por_id
         FROM offering_funds ORDER BY id ASC`
      );
      for (const o of ofRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(o.evento_id);
        if (!campamentoId) continue;
        const montoStr = montoToDecimalString(decimalTextToMonto(o.monto_total));
        await prisma.movimientoCajaCampamento.upsert({
          where: {
            legacyTabla_legacySaacId: {
              legacyTabla: "offering_funds",
              legacySaacId: o.id
            }
          },
          update: {
            monto: new Prisma.Decimal(montoStr),
            descripcion: o.origen,
            fecha: toUtcDate(o.fecha_ingreso)
          },
          create: {
            campamentoId,
            tipo: "OFRENDA",
            categoria: "POZO_OFRENDA",
            descripcion: o.origen,
            monto: new Prisma.Decimal(montoStr),
            fecha: toUtcDate(o.fecha_ingreso),
            registradoPorUsuarioId: resolveActor(o.registrado_por_id),
            legacyTabla: "offering_funds",
            legacySaacId: o.id
          }
        });
        movsCount++;
      }
    }

    if (hasOfferingAssignments) {
      const oaRes = await pool.query<{
        id: number;
        evento_id: number;
        inscripcion_id: number;
        monto: string;
        motivo: string;
        fecha_asignacion: string;
        asignado_por_id: number | null;
      }>(
        `SELECT id, evento_id, inscripcion_id, monto::text AS monto, motivo,
                fecha_asignacion::text AS fecha_asignacion, asignado_por_id
         FROM offering_assignments ORDER BY id ASC`
      );
      for (const oa of oaRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(oa.evento_id);
        const inscripcionId = saacEnrIdToSamiId.get(oa.inscripcion_id) ?? null;
        if (!campamentoId) continue;
        const montoStr = montoToDecimalString(decimalTextToMonto(oa.monto));
        await prisma.movimientoCajaCampamento.upsert({
          where: {
            legacyTabla_legacySaacId: {
              legacyTabla: "offering_assignments",
              legacySaacId: oa.id
            }
          },
          update: {
            inscripcionId,
            monto: new Prisma.Decimal(montoStr),
            descripcion: oa.motivo,
            fecha: toUtcDate(oa.fecha_asignacion)
          },
          create: {
            campamentoId,
            inscripcionId,
            tipo: "AJUSTE",
            categoria: "SUBSIDIO_OFRENDA",
            descripcion: oa.motivo,
            monto: new Prisma.Decimal(montoStr),
            fecha: toUtcDate(oa.fecha_asignacion),
            registradoPorUsuarioId: resolveActor(oa.asignado_por_id),
            legacyTabla: "offering_assignments",
            legacySaacId: oa.id
          }
        });
        movsCount++;
      }
    }

    if (hasExpenses) {
      const exRes = await pool.query<{
        id: number;
        event_id: number;
        amount: string;
        concept: string;
        category: string;
        payment_method: string;
        date: string;
        created_by_id: number | null;
      }>(
        `SELECT id, event_id, amount::text AS amount, concept, category,
                payment_method, date::text AS date, created_by_id
         FROM expense_transactions ORDER BY id ASC`
      );
      for (const ex of exRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(ex.event_id);
        if (!campamentoId) continue;
        const montoStr = montoToDecimalString(decimalTextToMonto(ex.amount));
        await prisma.movimientoCajaCampamento.upsert({
          where: {
            legacyTabla_legacySaacId: {
              legacyTabla: "expense_transactions",
              legacySaacId: ex.id
            }
          },
          update: {
            monto: new Prisma.Decimal(montoStr),
            categoria: ex.category,
            descripcion: ex.concept,
            medioPago: ex.payment_method,
            fecha: toUtcDate(ex.date)
          },
          create: {
            campamentoId,
            tipo: "EGRESO",
            categoria: ex.category,
            descripcion: ex.concept,
            monto: new Prisma.Decimal(montoStr),
            medioPago: ex.payment_method,
            fecha: toUtcDate(ex.date),
            registradoPorUsuarioId: resolveActor(ex.created_by_id),
            legacyTabla: "expense_transactions",
            legacySaacId: ex.id
          }
        });
        movsCount++;
      }
    }
    console.log(
      `[8/10] Finanzas: pagos=${saacPayRes.rows.length}, movimientosCaja=${movsCount}`
    );

    // =========================================================================
    // Paso 9: Grupos y Transporte
    // =========================================================================
    let gruposCount = 0;
    let grupoRelsCount = 0;
    if (hasGroups) {
      const gRes = await pool.query<{
        id: number;
        evento_id: number;
        inscripcion_id: number;
        tipo_grupo: string;
        nombre_grupo: string;
        color: string | null;
        es_capitan: boolean;
        cupo_maximo: number | null;
        sexo_permitido: string | null;
        notas: string | null;
      }>(`SELECT * FROM group_assignments ORDER BY id ASC`);

      const grupoIdByKey = new Map<string, string>();
      for (const g of gRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(g.evento_id);
        const inscripcionId = saacEnrIdToSamiId.get(g.inscripcion_id);
        if (!campamentoId || !inscripcionId) continue;

        const key = buildLegacyGrupoKey(
          g.evento_id,
          g.tipo_grupo,
          g.nombre_grupo
        );
        let grupoId = grupoIdByKey.get(key);
        if (!grupoId) {
          const saved = await prisma.grupoCampamento.upsert({
            where: { legacyClave: key },
            update: {
              nombre: g.nombre_grupo,
              capacidad: g.cupo_maximo,
              restriccionSexo: g.sexo_permitido,
              color: g.color
            },
            create: {
              campamentoId,
              legacyClave: key,
              nombre: g.nombre_grupo,
              tipo: mapTipoGrupo(g.tipo_grupo),
              capacidad: g.cupo_maximo,
              restriccionSexo: g.sexo_permitido,
              color: g.color,
              descripcion: g.notas?.trim() || ""
            },
            select: { id: true }
          });
          grupoId = saved.id;
          grupoIdByKey.set(key, grupoId);
          gruposCount++;
        }

        await prisma.inscripcionGrupoCampamento.upsert({
          where: { inscripcionId_grupoId: { inscripcionId, grupoId } },
          update: { esCapitan: Boolean(g.es_capitan) },
          create: {
            inscripcionId,
            grupoId,
            esCapitan: Boolean(g.es_capitan)
          }
        });
        grupoRelsCount++;
      }
    }

    let vehiculosCount = 0;
    let pasajerosCount = 0;
    if (hasVehicles) {
      const vCols = await getColumns(pool, "transport_vehicles");
      const vRes = await pool.query<{
        id: number;
        evento_id: number;
        nombre: string;
        tipo: string;
        capacidad_asientos: number;
        patente_opcional: string | null;
        responsable_nombre: string | null;
        responsable_telefono: string | null;
        observaciones: string | null;
        tramo: string;
      }>(
        `SELECT
           id, evento_id, nombre, tipo, capacidad_asientos, patente_opcional,
           ${vCols.has("responsable_nombre") ? "responsable_nombre" : "NULL::text AS responsable_nombre"},
           ${vCols.has("responsable_telefono") ? "responsable_telefono" : "NULL::text AS responsable_telefono"},
           observaciones, tramo
         FROM transport_vehicles ORDER BY id ASC`
      );
      const saacVehIdToSamiId = new Map<number, string>();
      for (const v of vRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(v.evento_id);
        if (!campamentoId) continue;
        const saved = await prisma.vehiculoCampamento.upsert({
          where: { legacySaacId: v.id },
          update: {
            nombre: v.nombre,
            tipo: v.tipo,
            capacidadAsientos: v.capacidad_asientos,
            patente: v.patente_opcional || null,
            tramo: v.tramo || "AMBOS",
            responsableNombre: v.responsable_nombre || null,
            responsableTelefono: v.responsable_telefono || null,
            observaciones: v.observaciones || null
          },
          create: {
            campamentoId,
            legacySaacId: v.id,
            nombre: v.nombre,
            tipo: v.tipo,
            capacidadAsientos: v.capacidad_asientos,
            patente: v.patente_opcional || null,
            tramo: v.tramo || "AMBOS",
            responsableNombre: v.responsable_nombre || null,
            responsableTelefono: v.responsable_telefono || null,
            observaciones: v.observaciones || null
          },
          select: { id: true }
        });
        saacVehIdToSamiId.set(v.id, saved.id);
        vehiculosCount++;
      }

      if (hasVehiclePax) {
        const pRes = await pool.query<{
          vehicle_id: number;
          inscripcion_id: number;
          tramo: string;
          subio: boolean;
        }>(
          `SELECT vehicle_id, inscripcion_id, tramo, subio FROM transport_vehicle_passengers`
        );
        const agg = new Map<
          string,
          {
            vehiculoId: string;
            inscripcionId: string;
            viajaIda: boolean;
            viajaVuelta: boolean;
            presenteIda: boolean;
            presenteVuelta: boolean;
          }
        >();
        for (const p of pRes.rows) {
          const vehiculoId = saacVehIdToSamiId.get(p.vehicle_id);
          const inscripcionId = saacEnrIdToSamiId.get(p.inscripcion_id);
          if (!vehiculoId || !inscripcionId) continue;
          const k = `${vehiculoId}:${inscripcionId}`;
          const row = agg.get(k) ?? {
            vehiculoId,
            inscripcionId,
            viajaIda: false,
            viajaVuelta: false,
            presenteIda: false,
            presenteVuelta: false
          };
          if (p.tramo.toUpperCase() === "IDA") {
            row.viajaIda = true;
            row.presenteIda = Boolean(p.subio);
          } else if (p.tramo.toUpperCase() === "VUELTA") {
            row.viajaVuelta = true;
            row.presenteVuelta = Boolean(p.subio);
          }
          agg.set(k, row);
        }
        for (const row of agg.values()) {
          await prisma.pasajeroVehiculoCampamento.upsert({
            where: {
              vehiculoId_inscripcionId: {
                vehiculoId: row.vehiculoId,
                inscripcionId: row.inscripcionId
              }
            },
            update: {
              viajaIda: row.viajaIda,
              viajaVuelta: row.viajaVuelta,
              presenteIda: row.presenteIda,
              presenteVuelta: row.presenteVuelta
            },
            create: row
          });
          pasajerosCount++;
        }
      } else if (hasTransportLogistics) {
        warnings.push(
          "No existe transport_vehicle_passengers; se usó transport_logistics como referencia sin vehículos asignados."
        );
      }
    }
    console.log(
      `[9/10] Grupos=${gruposCount} (rels=${grupoRelsCount}), Vehículos=${vehiculosCount}, Pasajeros=${pasajerosCount}`
    );

    // =========================================================================
    // Paso 10: Cronograma (categorías y actividades)
    // =========================================================================
    const saacCatIdToSamiId = new Map<number, string>();
    if (hasActCats) {
      const cRes = await pool.query<{
        id: number;
        event_id: number;
        nombre: string;
        color: string;
        icono: string | null;
        orden: number;
      }>(`SELECT id, event_id, nombre, color, icono, orden FROM activity_categories ORDER BY id ASC`);
      for (const c of cRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(c.event_id);
        if (!campamentoId) continue;
        const saved = await prisma.categoriaActividadCampamento.upsert({
          where: { legacySaacId: c.id },
          update: {
            nombre: c.nombre,
            color: c.color,
            icono: c.icono || null,
            orden: c.orden
          },
          create: {
            campamentoId,
            legacySaacId: c.id,
            nombre: c.nombre,
            color: c.color,
            icono: c.icono || null,
            orden: c.orden
          },
          select: { id: true }
        });
        saacCatIdToSamiId.set(c.id, saved.id);
      }
    }

    let actsCount = 0;
    if (hasActivities) {
      const aRes = await pool.query<{
        id: number;
        event_id: number;
        categoria_id: number | null;
        titulo: string;
        descripcion: string | null;
        fecha: string;
        hora_inicio: string;
        hora_fin: string;
        ubicacion: string | null;
        responsable: string | null;
      }>(
        `SELECT id, event_id, categoria_id, titulo, descripcion,
                fecha::text AS fecha, hora_inicio, hora_fin, ubicacion, responsable
         FROM schedule_activities ORDER BY id ASC`
      );
      for (const a of aRes.rows) {
        const campamentoId = saacEventIdToSamiId.get(a.event_id);
        if (!campamentoId) continue;
        const categoriaId = a.categoria_id
          ? saacCatIdToSamiId.get(a.categoria_id) ?? null
          : null;
        await prisma.actividadCronogramaCampamento.upsert({
          where: { legacySaacId: a.id },
          update: {
            categoriaId,
            titulo: a.titulo,
            descripcion: a.descripcion?.trim() || "",
            lugar: a.ubicacion?.trim() || "",
            fecha: toUtcDate(a.fecha),
            horaInicio: a.hora_inicio,
            horaFin: a.hora_fin,
            responsable: a.responsable?.trim() || null
          },
          create: {
            campamentoId,
            legacySaacId: a.id,
            categoriaId,
            titulo: a.titulo,
            descripcion: a.descripcion?.trim() || "",
            lugar: a.ubicacion?.trim() || "",
            fecha: toUtcDate(a.fecha),
            horaInicio: a.hora_inicio,
            horaFin: a.hora_fin,
            responsable: a.responsable?.trim() || null
          }
        });
        actsCount++;
      }
    }
    console.log(
      `[10/10] Cronograma: categorías=${saacCatIdToSamiId.size}, actividades=${actsCount}`
    );

    if (warnings.length > 0) {
      console.warn("\nAdvertencias durante el ETL:");
      for (const w of warnings) console.warn(`  - ${w}`);
    }

    // Reconciliación automática al finalizar --apply
    const reconciliation = await runReconciliation({
      saacPool: pool,
      prisma,
      baselineRn06,
      legacyAdminEmails
    });
    if (!reconciliation.ok) {
      console.error("\nReconciliación fallida tras --apply. Revisá las diferencias.");
      process.exitCode = 1;
    } else {
      console.log("\nReconciliación post-apply: OK (0 diferencias al centavo).");
    }
  } finally {
    await pool.end();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Error fatal en ETL SAAC -> SAMI:", err);
  process.exit(1);
});
