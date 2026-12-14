import {
  BandejaSeguimientoItemDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
  MinisterioWebItemDto,
  PersonaDetalleDto,
  PersonaListaItemDto,
  ReportesCongregacionalesResponseDto
} from "../../shared/contracts";

const HOY = new Date();
const MES_ACTUAL = HOY.getMonth();
const DIA_HOY = HOY.getDate();
const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];

export const DEMO_PERSONAS: PersonaListaItemDto[] = [
  {
    id: "demo-p-1",
    nombre: "Elena",
    apellido: "Morales",
    nombreCompleto: "Elena Morales",
    telefono: "+5493572110001",
    email: "elena.morales@ejemplo.demo",
    fechaVisita: "2024-03-10T10:00:00.000Z",
    fechaNacimiento: new Date(1984, MES_ACTUAL, DIA_HOY).toISOString(),
    edad: HOY.getFullYear() - 1984,
    categoriaEtaria: "ADULTO",
    estado: "MIEMBRO_BAUTIZADO",
    estadoPrevio: "MIEMBRO_BAUTIZADO",
    fechaBautismo: "2024-09-15T12:00:00.000Z",
    bautismoAprobadoPorId: "demo-pastor",
    tipoIncorporacion: "BAUTISMO_LOCAL",
    iglesiaOrigen: null
  },
  {
    id: "demo-p-2",
    nombre: "Gabriel",
    apellido: "Sánchez",
    nombreCompleto: "Gabriel Sánchez",
    telefono: "+5493572110002",
    email: "gabriel.sanchez@ejemplo.demo",
    fechaVisita: "2025-01-12T10:00:00.000Z",
    fechaNacimiento: new Date(1990, MES_ACTUAL, Math.min(28, DIA_HOY + 4)).toISOString(),
    edad: HOY.getFullYear() - 1990,
    categoriaEtaria: "ADULTO",
    estado: "MIEMBRO_BAUTIZADO",
    estadoPrevio: "EN_DISCIPULADO",
    fechaBautismo: "2025-11-20T12:00:00.000Z",
    bautismoAprobadoPorId: "demo-pastor",
    tipoIncorporacion: "BAUTISMO_LOCAL",
    iglesiaOrigen: null
  },
  {
    id: "demo-p-3",
    nombre: "Valeria",
    apellido: "Herrera",
    nombreCompleto: "Valeria Herrera",
    telefono: "+5493572110003",
    email: "valeria.herrera@ejemplo.demo",
    fechaVisita: "2025-06-05T10:00:00.000Z",
    fechaNacimiento: "1998-05-14T00:00:00.000Z",
    edad: 28,
    categoriaEtaria: "JOVEN",
    estado: "MIEMBRO_BAUTIZADO",
    estadoPrevio: "EN_DISCIPULADO",
    fechaBautismo: "2026-04-12T12:00:00.000Z",
    bautismoAprobadoPorId: "demo-pastor",
    tipoIncorporacion: "TRASLADO_CERTIFICADO",
    iglesiaOrigen: "Iglesia Bautista del Centro"
  },
  {
    id: "demo-p-4",
    nombre: "Lucas",
    apellido: "Pereyra",
    nombreCompleto: "Lucas Pereyra",
    telefono: "+5493572110004",
    email: "lucas.pereyra@ejemplo.demo",
    fechaVisita: "2026-07-19T10:00:00.000Z",
    fechaNacimiento: "2001-08-22T00:00:00.000Z",
    edad: 25,
    categoriaEtaria: "JOVEN",
    estado: "EN_DISCIPULADO",
    estadoPrevio: "ASISTENTE_RECURRENTE",
    fechaBautismo: null,
    bautismoAprobadoPorId: null,
    tipoIncorporacion: null,
    iglesiaOrigen: null
  },
  {
    id: "demo-p-5",
    nombre: "Marta",
    apellido: "Domínguez",
    nombreCompleto: "Marta Domínguez",
    telefono: "+5493572110005",
    email: "marta.dominguez@ejemplo.demo",
    fechaVisita: "2026-08-03T10:00:00.000Z",
    fechaNacimiento: "1962-02-11T00:00:00.000Z",
    edad: 64,
    categoriaEtaria: "ADULTO_MAYOR",
    estado: "EN_DISCIPULADO",
    estadoPrevio: "ASISTENTE_RECURRENTE",
    fechaBautismo: null,
    bautismoAprobadoPorId: null,
    tipoIncorporacion: null,
    iglesiaOrigen: null
  },
  {
    id: "demo-p-6",
    nombre: "Nicolás",
    apellido: "Rojas",
    nombreCompleto: "Nicolás Rojas",
    telefono: "+5493572110006",
    email: null,
    fechaVisita: "2026-10-18T10:00:00.000Z",
    fechaNacimiento: "1993-11-04T00:00:00.000Z",
    edad: 33,
    categoriaEtaria: "ADULTO",
    estado: "ASISTENTE_RECURRENTE",
    estadoPrevio: "VISITANTE_NUEVO",
    fechaBautismo: null,
    bautismoAprobadoPorId: null,
    tipoIncorporacion: null,
    iglesiaOrigen: null
  },
  {
    id: "demo-p-7",
    nombre: "Sofía",
    apellido: "Benítez",
    nombreCompleto: "Sofía Benítez",
    telefono: "+5493572110007",
    email: "sofia.benitez@ejemplo.demo",
    fechaVisita: new Date(HOY.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    fechaNacimiento: "2009-09-18T00:00:00.000Z",
    edad: 17,
    categoriaEtaria: "ADOLESCENTE",
    estado: "VISITANTE_NUEVO",
    estadoPrevio: null,
    fechaBautismo: null,
    bautismoAprobadoPorId: null,
    tipoIncorporacion: null,
    iglesiaOrigen: null
  },
  {
    id: "demo-p-8",
    nombre: "Visitante",
    apellido: "Ejemplo",
    nombreCompleto: "Visitante Ejemplo",
    telefono: "+5493572110008",
    email: null,
    fechaVisita: new Date(HOY.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    fechaNacimiento: null,
    edad: null,
    categoriaEtaria: null,
    estado: "VISITANTE_NUEVO",
    estadoPrevio: null,
    fechaBautismo: null,
    bautismoAprobadoPorId: null,
    tipoIncorporacion: null,
    iglesiaOrigen: null
  }
];

export const DEMO_MINISTERIOS: MinisterioWebItemDto[] = [
  {
    id: "demo-m-1",
    nombre: "Ministerio de Niños",
    descripcion: "Cuidado y enseñanza bíblica infantil (Sensible · RN-03).",
    activo: true,
    esSensible: true,
    titularId: "demo-p-1",
    integrantesActivos: [
      {
        personaId: "demo-p-1",
        rolEnMinisterio: "TITULAR_LIDER",
        esExcepcionAutorizada: false,
        fechaAsignacion: "2025-03-01T10:00:00.000Z"
      },
      {
        personaId: "demo-p-3",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: false,
        fechaAsignacion: "2026-05-01T10:00:00.000Z"
      }
    ]
  },
  {
    id: "demo-m-2",
    nombre: "Alabanza y Sonido",
    descripcion: "Música, proyección y operación técnica en reuniones.",
    activo: true,
    esSensible: false,
    titularId: "demo-p-2",
    integrantesActivos: [
      {
        personaId: "demo-p-2",
        rolEnMinisterio: "TITULAR_LIDER",
        esExcepcionAutorizada: false,
        fechaAsignacion: "2026-01-10T10:00:00.000Z"
      }
    ]
  },
  {
    id: "demo-m-3",
    nombre: "Recepción y Bienvenida",
    descripcion: "Recibimiento en puerta y acompañamiento inicial de visitantes.",
    activo: true,
    esSensible: false,
    titularId: null,
    integrantesActivos: [
      {
        personaId: "demo-p-6",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: true,
        fechaAsignacion: "2026-11-01T10:00:00.000Z"
      }
    ]
  }
];

export const DEMO_BANDEJA: BandejaSeguimientoItemDto[] = [
  {
    seguimientoId: "demo-seg-1",
    personaId: "demo-p-8",
    personaNombreCompleto: "Visitante Ejemplo",
    personaTelefono: "+5493572110008",
    personaEstado: "VISITANTE_NUEVO",
    fechaVisita: DEMO_PERSONAS[7]!.fechaVisita ?? HOY.toISOString(),
    tipo: "SEGUIMIENTO_INICIAL",
    notaPendiente: "Visitó el culto dominical, quiere conocer grupos familiares.",
    fechaSeguimiento: DEMO_PERSONAS[7]!.fechaVisita ?? HOY.toISOString()
  },
  {
    seguimientoId: "demo-seg-2",
    personaId: "demo-p-7",
    personaNombreCompleto: "Sofía Benítez",
    personaTelefono: "+5493572110007",
    personaEstado: "VISITANTE_NUEVO",
    fechaVisita: DEMO_PERSONAS[6]!.fechaVisita ?? HOY.toISOString(),
    tipo: "SEGUIMIENTO_INICIAL",
    notaPendiente: "Vino con amigas al encuentro de jóvenes.",
    fechaSeguimiento: DEMO_PERSONAS[6]!.fechaVisita ?? HOY.toISOString()
  }
];

export const DEMO_DASHBOARD: DashboardResumenOutput = {
  embudo: {
    VISITANTE_NUEVO: 2,
    ASISTENTE_RECURRENTE: 1,
    EN_DISCIPULADO: 2,
    MIEMBRO_BAUTIZADO: 3,
    INACTIVO: 0,
    TRASLADADO: 0,
    FALLECIDO: 0,
    totalActivos: 8
  },
  totalSeguimientosPendientes: 2,
  mesActualNumero: MES_ACTUAL + 1,
  mesActualNombre: MESES[MES_ACTUAL] ?? "Mes actual",
  cumpleanosDelMes: [
    {
      personaId: "demo-p-1",
      nombreCompleto: "Elena Morales",
      telefono: "+5493572110001",
      fechaNacimiento: new Date(1984, MES_ACTUAL, DIA_HOY).toISOString(),
      estado: "MIEMBRO_BAUTIZADO",
      diaDelMes: DIA_HOY,
      edadQueCumple: HOY.getFullYear() - 1984,
      esHoy: true
    },
    {
      personaId: "demo-p-2",
      nombreCompleto: "Gabriel Sánchez",
      telefono: "+5493572110002",
      fechaNacimiento: new Date(
        1990,
        MES_ACTUAL,
        Math.min(28, DIA_HOY + 4)
      ).toISOString(),
      estado: "MIEMBRO_BAUTIZADO",
      diaDelMes: Math.min(28, DIA_HOY + 4),
      edadQueCumple: HOY.getFullYear() - 1990,
      esHoy: false
    }
  ]
};

export const DEMO_REPORTES: ReportesCongregacionalesResponseDto = {
  alcance: "CONGREGACION_COMPLETA",
  generadoEn: HOY.toISOString(),
  periodo: { desde: null, hasta: null },
  kpis: {
    membresiaActivaTotal: 3,
    porcentajeMembresiaSobreActivos: 37.5,
    visitantesNuevosPeriodo: 2,
    variacionVisitantesPct: 33.3,
    tasaRetencionRecurrentePct: 75,
    personasUnicasEnMinisterios: 4,
    porcentajeSirviendoPct: 50,
    totalActivos: 8
  },
  embudo: [
    { estado: "VISITANTE_NUEVO", etiqueta: "Visitante Nuevo", cantidad: 2, porcentaje: 25 },
    { estado: "ASISTENTE_RECURRENTE", etiqueta: "Asistente Recurrente", cantidad: 1, porcentaje: 12.5 },
    { estado: "EN_DISCIPULADO", etiqueta: "En Discipulado", cantidad: 2, porcentaje: 25 },
    { estado: "MIEMBRO_BAUTIZADO", etiqueta: "Miembro Bautizado", cantidad: 3, porcentaje: 37.5 },
    { estado: "INACTIVO", etiqueta: "Inactivo", cantidad: 0, porcentaje: 0 },
    { estado: "TRASLADADO", etiqueta: "Trasladado", cantidad: 0, porcentaje: 0 }
  ],
  evolucionMensual: [
    { mesKey: "2026-07", mesEtiqueta: "Jul 26", visitantesNuevos: 2, bautismosIncorporaciones: 0, pasesInactivo: 0 },
    { mesKey: "2026-08", mesEtiqueta: "Ago 26", visitantesNuevos: 3, bautismosIncorporaciones: 1, pasesInactivo: 0 },
    { mesKey: "2026-09", mesEtiqueta: "Sep 26", visitantesNuevos: 1, bautismosIncorporaciones: 1, pasesInactivo: 1 },
    { mesKey: "2026-10", mesEtiqueta: "Oct 26", visitantesNuevos: 2, bautismosIncorporaciones: 0, pasesInactivo: 0 },
    { mesKey: "2026-11", mesEtiqueta: "Nov 26", visitantesNuevos: 3, bautismosIncorporaciones: 1, pasesInactivo: 0 },
    { mesKey: "2026-12", mesEtiqueta: "Dic 26", visitantesNuevos: 2, bautismosIncorporaciones: 0, pasesInactivo: 0 }
  ],
  distribucionEtaria: [
    { categoria: "NINO", etiqueta: "Niños (0-12)", cantidad: 0, porcentaje: 0 },
    { categoria: "ADOLESCENTE", etiqueta: "Adolescentes (13-17)", cantidad: 1, porcentaje: 12.5 },
    { categoria: "JOVEN", etiqueta: "Jóvenes (18-29)", cantidad: 2, porcentaje: 25 },
    { categoria: "ADULTO", etiqueta: "Adultos (30-59)", cantidad: 3, porcentaje: 37.5 },
    { categoria: "ADULTO_MAYOR", etiqueta: "Adultos Mayores (60+)", cantidad: 1, porcentaje: 12.5 },
    { categoria: "SIN_FECHA", etiqueta: "Sin fecha registrada", cantidad: 1, porcentaje: 12.5 }
  ],
  capacidadMinisterios: [
    { ministerioId: "demo-m-1", nombre: "Ministerio de Niños", esSensible: true, titulares: 1, servidores: 1, asistentes: 12, equipoServidor: 2, ratioAsistentesPorLider: 6, total: 14 },
    { ministerioId: "demo-m-2", nombre: "Alabanza y Sonido", esSensible: false, titulares: 1, servidores: 0, asistentes: 4, equipoServidor: 1, ratioAsistentesPorLider: 4, total: 5 },
    { ministerioId: "demo-m-3", nombre: "Recepción y Bienvenida", esSensible: false, titulares: 0, servidores: 1, asistentes: 8, equipoServidor: 1, ratioAsistentesPorLider: 8, total: 9 }
  ]
};

export function obtenerDemoPersonaDetalle(id: string): PersonaDetalleDto {
  const base = DEMO_PERSONAS.find((p) => p.id === id) ?? DEMO_PERSONAS[0]!;
  return {
    ...base,
    asignacionesMinisterio: DEMO_MINISTERIOS.flatMap((m) =>
      m.integrantesActivos
        .filter((i) => i.personaId === base.id)
        .map((i) => ({
          ministerioId: m.id,
          ministerioNombre: m.nombre,
          esSensible: m.esSensible,
          rolEnMinisterio: i.rolEnMinisterio,
          esExcepcionAutorizada: i.esExcepcionAutorizada,
          fechaAsignacion: i.fechaAsignacion
        }))
    ),
    seguimientosOperativos: [
      {
        id: `demo-seg-hist-${base.id}`,
        tipo: "SEGUIMIENTO_INICIAL",
        fecha: base.fechaVisita ?? HOY.toISOString(),
        autorId: "demo-pastor",
        nota: "Registro de demostración: bienvenida cordial en recepción dominical.",
        estadoAnterior: null,
        estadoNuevo: base.estado,
        completado: base.estado !== "VISITANTE_NUEVO",
        fechaCompletado:
          base.estado !== "VISITANTE_NUEVO" ? base.fechaVisita : null
      }
    ]
  };
}

export function obtenerDemoMinisterioDetalle(
  ministerioId: string
): DetalleMinisterioOutput {
  const min =
    DEMO_MINISTERIOS.find((m) => m.id === ministerioId) ?? DEMO_MINISTERIOS[0]!;
  const mapaPersonas = new Map(DEMO_PERSONAS.map((p) => [p.id, p]));

  const titulares: DetalleMinisterioOutput["titulares"] = [];
  const servidores: DetalleMinisterioOutput["servidores"] = [];
  const asistentes: DetalleMinisterioOutput["asistentes"] = [];
  const cumpleanosDelMes: DetalleMinisterioOutput["cumpleanosDelMes"] = [];

  for (const asig of min.integrantesActivos) {
    const p = mapaPersonas.get(asig.personaId);
    if (!p) continue;
    const item = {
      personaId: p.id,
      nombreCompleto: p.nombreCompleto,
      telefono: p.telefono ?? "",
      email: p.email,
      estado: p.estado,
      sexo: p.sexo ?? null,
      edad: p.edad,
      fechaNacimiento: p.fechaNacimiento,
      rolEnMinisterio: asig.rolEnMinisterio,
      esEncargado: asig.rolEnMinisterio === "TITULAR_LIDER",
      esExcepcionAutorizada: asig.esExcepcionAutorizada,
      justificacionExcepcion: null,
      fechaAsignacion: asig.fechaAsignacion
    };

    if (asig.rolEnMinisterio === "TITULAR_LIDER") titulares.push(item);
    else if (asig.rolEnMinisterio === "SERVIDOR_COLABORADOR")
      servidores.push(item);
    else asistentes.push(item);

    if (p.fechaNacimiento) {
      const f = new Date(p.fechaNacimiento);
      if (f.getMonth() === MES_ACTUAL) {
        cumpleanosDelMes.push({
          personaId: p.id,
          nombreCompleto: p.nombreCompleto,
          telefono: p.telefono ?? "",
          diaDelMes: f.getDate(),
          edadQueCumple: Math.max(0, HOY.getFullYear() - f.getFullYear()),
          esHoy: f.getDate() === DIA_HOY,
          rolEnMinisterio: asig.rolEnMinisterio
        });
      }
    }
  }

  const siervos = [...titulares, ...servidores];

  return {
    id: min.id,
    nombre: min.nombre,
    descripcion: min.descripcion,
    activo: min.activo,
    esSensible: min.esSensible,
    requiereSeguimiento: min.requiereSeguimiento ?? true,
    colorAcento: min.colorAcento ?? "#005A70",
    logoUrl: min.logoUrl ?? null,
    kpis: {
      totalTitulares: titulares.length,
      totalServidores: servidores.length,
      totalSiervos: siervos.length,
      totalEncargados: titulares.length,
      totalAsistentes: asistentes.length,
      totalIntegrantes: siervos.length + asistentes.length,
      totalCumpleanosDelMes: cumpleanosDelMes.length
    },
    titulares,
    servidores,
    siervos,
    asistentes,
    cumpleanosDelMes
  };
}
