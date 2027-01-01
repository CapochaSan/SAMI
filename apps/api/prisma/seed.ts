import {
  EstadoPersonaDb,
  EstadoTareaSeguimientoDb,
  EstadoVinculacionDb,
  PrismaClient,
  ProveedorAuthDb,
  RolSistemaDb,
  TipoSeguimientoDb
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { obtenerFechaHoyArgentina } from "@sami/domain";
import { seedPlanLecturaAnual } from "./seeds/reading-plan-seed";

const prisma = new PrismaClient();
const BCRYPT_SALT_ROUNDS = 10;

async function main(): Promise<void> {
  const adminEmail = (
    process.env["SEED_ADMIN_EMAIL"] ?? "admin@sami.local"
  )
    .trim()
    .toLowerCase();
  const adminPassword =
    process.env["SEED_ADMIN_PASSWORD"] ?? "AdminSami2026!";

  const [adminHash, liderHash, servidorHash] = await Promise.all([
    bcrypt.hash(adminPassword, BCRYPT_SALT_ROUNDS),
    bcrypt.hash("LiderSami2026!", BCRYPT_SALT_ROUNDS),
    bcrypt.hash("ServidorSami2026!", BCRYPT_SALT_ROUNDS)
  ]);

  // 0. Iglesia principal (idempotente)
  const iglesiaPrincipal = await prisma.iglesiaRecord.upsert({
    where: { id: "iglesia-rio-de-vida-rio-ii" },
    update: {
      nombre: "Iglesia Cristiana Evangélica Río de Vida (Río II)",
      localidad: "Río Segundo, Córdoba",
      activo: true
    },
    create: {
      id: "iglesia-rio-de-vida-rio-ii",
      nombre: "Iglesia Cristiana Evangélica Río de Vida (Río II)",
      localidad: "Río Segundo, Córdoba",
      activo: true
    }
  });

  // 1. Pastor / Anciano (ADMIN_PASTOR con habilitación pastoral esAncianoOPastor = true)
  const pastor = await prisma.usuarioRecord.upsert({
    where: { email: adminEmail },
    update: {
      esAncianoOPastor: true,
      iglesiaId: iglesiaPrincipal.id,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    },
    create: {
      email: adminEmail,
      passwordHash: adminHash,
      rol: RolSistemaDb.ADMIN_PASTOR,
      activo: true,
      esAncianoOPastor: true,
      personaId: null,
      iglesiaId: iglesiaPrincipal.id,
      proveedorAuth: ProveedorAuthDb.LOCAL,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    }
  });

  // 1b. Garantía idempotente para Super-Admin principal si ya existe en la BD
  const superAdminEmail = "santyvagnich@gmail.com";
  const superAdminExistente = await prisma.usuarioRecord.findFirst({
    where: { email: { equals: superAdminEmail, mode: "insensitive" } },
    select: { id: true }
  });
  if (superAdminExistente) {
    await prisma.usuarioRecord.update({
      where: { id: superAdminExistente.id },
      data: {
        rol: RolSistemaDb.ADMIN_PASTOR,
        esSuperAdmin: true,
        esAncianoOPastor: true,
        activo: true,
        iglesiaId: iglesiaPrincipal.id,
        estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
      }
    });
  }

  // 2. Líder de Ministerio
  const lider = await prisma.usuarioRecord.upsert({
    where: { email: "lider@sami.local" },
    update: {
      rol: RolSistemaDb.SERVIDOR,
      iglesiaId: iglesiaPrincipal.id,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    },
    create: {
      email: "lider@sami.local",
      passwordHash: liderHash,
      rol: RolSistemaDb.LIDER_MINISTERIO,
      activo: true,
      esAncianoOPastor: false,
      personaId: null,
      iglesiaId: iglesiaPrincipal.id,
      proveedorAuth: ProveedorAuthDb.LOCAL,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    }
  });

  // 3. Servidor de Recepción
  const servidor = await prisma.usuarioRecord.upsert({
    where: { email: "servidor@sami.local" },
    update: {
      rol: RolSistemaDb.SERVIDOR,
      iglesiaId: iglesiaPrincipal.id,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    },
    create: {
      email: "servidor@sami.local",
      passwordHash: servidorHash,
      rol: RolSistemaDb.SERVIDOR,
      activo: true,
      esAncianoOPastor: false,
      personaId: null,
      iglesiaId: iglesiaPrincipal.id,
      proveedorAuth: ProveedorAuthDb.LOCAL,
      estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
    }
  });

  // 4. Dos Ministerios: uno sensible (Niños) y uno de apoyo (Multimedia)
  const ministerioSensible = await prisma.ministerioRecord.upsert({
    where: { nombre: "Ministerio de Niños" },
    update: { esSensible: true },
    create: {
      nombre: "Ministerio de Niños",
      descripcion:
        "Acompañamiento bíblico y cuidado infantil. Requiere membresía oficial sin excepciones.",
      activo: true,
      esSensible: true
    }
  });

  const ministerioApoyo = await prisma.ministerioRecord.upsert({
    where: { nombre: "Multimedia y Sonido" },
    update: { esSensible: false },
    create: {
      nombre: "Multimedia y Sonido",
      descripcion:
        "Operación de proyección, transmisión y sonido en reuniones generales.",
      activo: true,
      esSensible: false
    }
  });

  // 5. Tres visitantes de ejemplo (idempotentes por telefonoNormalizado)
  const hoy = new Date();
  const hoyAr = obtenerFechaHoyArgentina(hoy);
  const mesActual = String(hoyAr.mes).padStart(2, "0");
  const diaHoy = String(hoyAr.dia).padStart(2, "0");

  const visitantesEjemplo = [
    {
      nombre: "Lucía",
      apellido: "Peralta",
      telefonoNormalizado: "+5491155001001",
      email: "lucia.peralta@ejemplo.com",
      fechaVisita: new Date("2026-03-01T10:30:00.000Z"),
      fechaNacimiento: new Date(`1988-${mesActual}-${diaHoy}T00:00:00.000Z`),
      nota: "Primera visita dominical, interesada en conocer grupos de jóvenes."
    },
    {
      nombre: "Martín",
      apellido: "Sosa",
      telefonoNormalizado: "+5491155001002",
      email: null,
      fechaVisita: new Date("2026-03-08T10:30:00.000Z"),
      fechaNacimiento: new Date(`1982-${mesActual}-22T00:00:00.000Z`),
      nota: "Vino invitado por vecinos del barrio. Prefiere contacto por WhatsApp."
    },
    {
      nombre: "Carolina",
      apellido: "Méndez",
      telefonoNormalizado: "+5491155001003",
      email: "carolina.mendez@ejemplo.com",
      fechaVisita: new Date("2026-03-15T10:30:00.000Z"),
      fechaNacimiento: new Date("1991-07-14T00:00:00.000Z"),
      nota: "Consultó por actividades para matrimonios y niños."
    }
  ];

  let visitantesCreados = 0;

  for (const v of visitantesEjemplo) {
    const existente = await prisma.personaRecord.findFirst({
      where: { telefonoNormalizado: v.telefonoNormalizado }
    });

    if (!existente) {
      await prisma.personaRecord.create({
        data: {
          nombre: v.nombre,
          apellido: v.apellido,
          telefonoNormalizado: v.telefonoNormalizado,
          email: v.email,
          fechaVisita: v.fechaVisita,
          fechaNacimiento: v.fechaNacimiento,
          estado: EstadoPersonaDb.VISITANTE_NUEVO,
          seguimientosOperativos: {
            create: {
              tipo: TipoSeguimientoDb.SEGUIMIENTO_INICIAL,
              estadoTarea: EstadoTareaSeguimientoDb.PENDIENTE,
              fecha: v.fechaVisita,
              autorId: servidor.id,
              nota: v.nota,
              estadoAnterior: null,
              estadoNuevo: EstadoPersonaDb.VISITANTE_NUEVO
            }
          }
        }
      });
      visitantesCreados += 1;
    } else if (!existente.fechaNacimiento) {
      await prisma.personaRecord.update({
        where: { id: existente.id },
        data: { fechaNacimiento: v.fechaNacimiento }
      });
    }
  }

  console.log(
    `[SAMI Seed] Usuarios listos: ${pastor.email} (Pastor/Anciano), ${lider.email} (Líder), ${servidor.email} (Servidor).`
  );
  console.log(
    `[SAMI Seed] Ministerios listos: "${ministerioSensible.nombre}" (sensible) y "${ministerioApoyo.nombre}" (apoyo).`
  );
  const totalPlanLectura = await seedPlanLecturaAnual(prisma);
  console.log(
    `[SAMI Seed] Plan de Lectura Anual verificado (${totalPlanLectura} días).`
  );
  console.log(
    `[SAMI Seed] Visitantes de ejemplo verificados (${visitantesCreados} nuevos creados).`
  );
}

main()
  .catch((error: unknown) => {
    console.error("[SAMI Seed] Error al ejecutar seed inicial:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
