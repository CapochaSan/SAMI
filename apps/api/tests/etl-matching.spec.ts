import { describe, expect, it } from "vitest";
import {
  buildLegacyGrupoKey,
  buildMovimientoLegacyKey,
  buildNonDestructivePersonaPatch,
  buildSamiPersonLookupIndex,
  decimalTextToMonto,
  deduplicateEquipoRoles,
  matchPersonCascade,
  mergeEquipoCampamentoRole,
  montoToDecimalString,
  parseLegacyAdminEmails,
  resolveCostoPersonalizadoText,
  resolvePersonalAndEmergencyPhones,
  resolveSaacUserAction,
  SaacPersonInput,
  SamiPersonIndexEntry,
  sumDecimalTexts
} from "../prisma/scripts/etl-matching";

describe("ETL SAAC -> SAMI v2.0.0 — Matching y transformaciones puras", () => {
  const samiBase: SamiPersonIndexEntry[] = [
    {
      id: "sami-id-1",
      dni: "51018253",
      nombre: "Máximo Enrique",
      apellido: "Acosta",
      fechaNacimiento: "2011-05-14",
      sexo: "MASCULINO",
      telefonoNormalizado: "+5493572541892",
      domicilio: "Av. San Martín 456",
      tutorNombre: "Estefanía Mor",
      telefonoEmergencia: "+5493572683346"
    },
    {
      id: "sami-id-2",
      dni: null,
      nombre: "Lucía",
      apellido: "Gómez",
      fechaNacimiento: "2005-02-10",
      sexo: "FEMENINO",
      telefonoNormalizado: null,
      domicilio: null,
      tutorNombre: null,
      telefonoEmergencia: null
    },
    {
      id: "sami-id-3",
      dni: null,
      nombre: "Juan",
      apellido: "López",
      fechaNacimiento: "1998-09-01",
      sexo: null,
      telefonoNormalizado: null,
      domicilio: null,
      tutorNombre: null,
      telefonoEmergencia: null
    }
  ];
  const index = buildSamiPersonLookupIndex(samiBase);

  const baseSaac: SaacPersonInput = {
    id: 10,
    sami_persona_id: null,
    dni: "99999999",
    nombre_completo: "Nuevo Participante",
    apellido: "Participante",
    nombre: "Nuevo",
    fecha_nacimiento: "2010-01-01",
    sexo: "M",
    direccion: null,
    tutor_nombre: null,
    tutor_telefono: null,
    telefono_personal: null
  };

  it("ejecuta cascada estricta: BY_ID > BY_DNI > BY_NAME_DOB > BY_NAME_ONLY > CREATED_NEW", () => {
    expect(
      matchPersonCascade({ ...baseSaac, sami_persona_id: "sami-id-1" }, index)
        .method
    ).toBe("BY_ID");

    expect(
      matchPersonCascade({ ...baseSaac, dni: "51.018.253" }, index).method
    ).toBe("BY_DNI");

    expect(
      matchPersonCascade(
        {
          ...baseSaac,
          apellido: "Gomez",
          nombre: "Lucia",
          fecha_nacimiento: "2005-02-10"
        },
        index
      ).method
    ).toBe("BY_NAME_DOB");

    expect(
      matchPersonCascade(
        {
          ...baseSaac,
          apellido: "Lopez",
          nombre: "Juan",
          fecha_nacimiento: "2000-01-01"
        },
        index
      ).method
    ).toBe("MATCH_BY_NAME_ONLY");

    expect(matchPersonCascade(baseSaac, index).method).toBe("CREATED_NEW");

    const overrides = new Map([
      [10, { action: "CREATE" as const }]
    ]);
    expect(
      matchPersonCascade(
        { ...baseSaac, dni: "51018253" },
        index,
        overrides
      ).method
    ).toBe("OVERRIDE_CREATE");
  });

  it("protege Persona.telefono: jamás copia emergencia, anula duplicado y sanea '.0'", () => {
    expect(
      resolvePersonalAndEmergencyPhones({
        telefonoPersonal: null,
        tutorTelefono: "3572683346.0"
      })
    ).toEqual({
      telefonoPersonal: null,
      telefonoEmergencia: "3572683346"
    });

    // Si el personal heredado es canónicamente idéntico al de emergencia, se anula personal
    expect(
      resolvePersonalAndEmergencyPhones({
        telefonoPersonal: "+5493572683346",
        tutorTelefono: "3572683346"
      })
    ).toEqual({
      telefonoPersonal: null,
      telefonoEmergencia: "3572683346"
    });

    // Fusión no destructiva en SAMI
    const result = buildNonDestructivePersonaPatch(samiBase[0]!, {
      ...baseSaac,
      dni: "51018253",
      telefono_personal: "3572999999.0",
      tutor_telefono: "3572683346",
      direccion: "Otra dirección"
    });
    expect(result.patch.telefonoNormalizado).toBeUndefined();
    expect(result.conflicts.map((c) => c.campo)).toContain("telefonoNormalizado");
    expect(result.conflicts.map((c) => c.campo)).toContain("domicilio");
    expect(
      result.conflicts.map((c) => c.campo)
    ).not.toContain("telefonoEmergencia");
  });

  it("opera aritmética decimal exacta al centavo sin errores de punto flotante", () => {
    const total = sumDecimalTexts(["1000.10", "200.20", "-50.05"]);
    expect(montoToDecimalString(total)).toBe("1150.25");
    expect(decimalTextToMonto("140000").centavos).toBe(14000000);
    expect(() => decimalTextToMonto("10.123")).toThrow();
  });

  it("remapea administrador@saac y crea externos como SOLO_CAMPAMENTO sin privilegios", () => {
    const samiUsers = new Map([
      ["santyvagnich@gmail.com", { id: "u-super", email: "santyvagnich@gmail.com" }],
      ["lider@rdv.org", { id: "u-lider", email: "lider@rdv.org" }]
    ]);

    const legacy = resolveSaacUserAction(
      {
        id: 1,
        username: "administrador",
        email: "administrador@saac",
        nombre_completo: "Admin SAAC",
        hashed_password: "$2b$12$fakehash",
        avatar_url: null,
        google_sub: null,
        activo: true
      },
      samiUsers,
      "santyvagnich@gmail.com"
    );
    expect(legacy).toEqual({
      action: "REMAP_LEGACY_ADMIN",
      targetEmail: "santyvagnich@gmail.com"
    });

    // También reconoce admin@saac.com, administrador@saac.com, admin@saac.local y ETL_LEGACY_ADMIN_EMAILS
    const customList = parseLegacyAdminEmails("otro.admin@saac.org ,  ");
    for (const alias of [
      "admin@saac.com",
      " ADMIN@SAAC.COM ",
      "administrador@saac.com",
      "admin@saac.local",
      "otro.admin@saac.org"
    ]) {
      const remapped = resolveSaacUserAction(
        {
          id: 99,
          username: "alias",
          email: alias,
          nombre_completo: "Alias Admin",
          hashed_password: "$2b$12$fakehash",
          avatar_url: null,
          google_sub: null,
          activo: true
        },
        samiUsers,
        "santyvagnich@gmail.com",
        customList
      );
      expect(remapped).toEqual({
        action: "REMAP_LEGACY_ADMIN",
        targetEmail: "santyvagnich@gmail.com"
      });
    }

    // No duplica fila en camp_equipos_staff y conserva ADMIN_CAMPAMENTO como mayor privilegio
    const deduplicated = deduplicateEquipoRoles([
      { campamentoId: "camp-4", usuarioId: "u-super", rolCampamento: "PROFE" },
      { campamentoId: "camp-4", usuarioId: "u-super", rolCampamento: "ADMIN_CAMPAMENTO" },
      { campamentoId: "camp-4", usuarioId: "u-super", rolCampamento: "COCINA" },
      { campamentoId: "camp-4", usuarioId: "u-lider", rolCampamento: "TESORERO" }
    ]);
    expect(deduplicated).toHaveLength(2);
    expect(
      deduplicated.find((e) => e.usuarioId === "u-super")?.rolCampamento
    ).toBe("ADMIN_CAMPAMENTO");
    expect(mergeEquipoCampamentoRole("COCINA", "TESORERO")).toBe("TESORERO");
    expect(mergeEquipoCampamentoRole("ADMIN_CAMPAMENTO", "PROFE")).toBe(
      "ADMIN_CAMPAMENTO"
    );

    const existing = resolveSaacUserAction(
      {
        id: 2,
        username: "lider",
        email: "Lider@RDV.org",
        nombre_completo: "Líder",
        hashed_password: "$2b$12$fakehash",
        avatar_url: null,
        google_sub: null,
        activo: true
      },
      samiUsers,
      "santyvagnich@gmail.com"
    );
    expect(existing).toEqual({ action: "REUSE_EXISTING", samiUserId: "u-lider" });

    const external = resolveSaacUserAction(
      {
        id: 3,
        username: "cocinero",
        email: "cocinero@externo.com",
        nombre_completo: "Cocinero Externo",
        hashed_password: "$2b$12$bcryptexterno",
        avatar_url: "https://cdn.example/a.png",
        google_sub: null,
        activo: true
      },
      samiUsers,
      "santyvagnich@gmail.com"
    );
    expect(external.action).toBe("CREATE_SOLO_CAMPAMENTO");
    if (external.action === "CREATE_SOLO_CAMPAMENTO") {
      expect(external.payload.estadoVinculacion).toBe("SOLO_CAMPAMENTO");
      expect(external.payload.esAncianoOPastor).toBe(false);
      expect(external.payload.esSuperAdmin).toBe(false);
      expect(external.payload.passwordHash).toBe("$2b$12$bcryptexterno");
    }
  });

  it("evita colisiones de legacySaacId entre tablas financieras y calcula costoPersonalizado exacto", () => {
    const keys = [
      buildMovimientoLegacyKey("sales_credits", 1),
      buildMovimientoLegacyKey("offering_funds", 1),
      buildMovimientoLegacyKey("offering_assignments", 1),
      buildMovimientoLegacyKey("expense_transactions", 1)
    ];
    expect(new Set(keys).size).toBe(4);
    expect(buildLegacyGrupoKey(4, "HABITACION", "Pieza Angie")).toBe(
      "4:HABITACION:pieza angie"
    );

    expect(
      resolveCostoPersonalizadoText({
        rolSami: "ACAMPANTE",
        tarifaSaacText: "140000.00",
        costoBaseText: "140000.00",
        costoProfeText: "70000.00"
      })
    ).toBeNull();
    expect(
      resolveCostoPersonalizadoText({
        rolSami: "COCINA",
        tarifaSaacText: "0.00",
        costoBaseText: "140000.00",
        costoProfeText: "70000.00"
      })
    ).toBe("0.00");
    expect(
      resolveCostoPersonalizadoText({
        rolSami: "PROFE",
        tarifaSaacText: "50000.50",
        costoBaseText: "140000.00",
        costoProfeText: "70000.00"
      })
    ).toBe("50000.50");
  });
});
