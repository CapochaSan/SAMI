import { describe, expect, it } from "vitest";
import {
  PriorizadorPendientesUsuarioPolicy,
  esRutaInternaSegura
} from "../src";

describe("Notificaciones — políticas puras de dominio (Fase 19 / v2.14.0)", () => {
  describe("esRutaInternaSegura", () => {
    it("acepta rutas internas válidas", () => {
      expect(esRutaInternaSegura("/agenda")).toBe(true);
      expect(esRutaInternaSegura("/agenda/reuniones/abc-123")).toBe(true);
      expect(esRutaInternaSegura("/agenda/ocurrencia/cron-1/2027-01-03")).toBe(
        true
      );
      expect(esRutaInternaSegura("/celulas/cel-99?tab=encuentros")).toBe(true);
      expect(esRutaInternaSegura("/biblioteca?tab=cancionero#top")).toBe(true);
    });

    it("rechaza URLs externas, protocol-relative, esquemas peligrosos, traversal y rutas RN-06", () => {
      expect(esRutaInternaSegura("")).toBe(false);
      expect(esRutaInternaSegura("https://evil.com")).toBe(false);
      expect(esRutaInternaSegura("http://evil.com/agenda")).toBe(false);
      expect(esRutaInternaSegura("//evil.com/agenda")).toBe(false);
      expect(esRutaInternaSegura("javascript:alert(1)")).toBe(false);
      expect(esRutaInternaSegura("data:text/html,<script>")).toBe(false);
      expect(esRutaInternaSegura("/agenda/../consejeria")).toBe(false);
      expect(esRutaInternaSegura("/agenda\\secret")).toBe(false);
      expect(esRutaInternaSegura("/agenda con espacios")).toBe(false);
      expect(esRutaInternaSegura("/consejeria")).toBe(false);
      expect(esRutaInternaSegura("/consejeria/procesos/123")).toBe(false);
      expect(esRutaInternaSegura("/CONSEJERIA/abc")).toBe(false);
      expect(esRutaInternaSegura("/notas-confidenciales")).toBe(false);
      expect(esRutaInternaSegura("/procesos-pastorales/p1")).toBe(false);
    });
  });

  describe("PriorizadorPendientesUsuarioPolicy", () => {
    it("ordena por prioridad estricta y desempata por fecha ascendente (nulos al final) e id", () => {
      const items = [
        {
          id: "r1",
          tipo: "REUNION_PROXIMA" as const,
          fechaIso: "2027-01-02T10:00:00.000Z"
        },
        {
          id: "c1",
          tipo: "PROXIMO_TURNO_CONFIRMADO" as const,
          fechaIso: "2027-01-05T10:00:00.000Z"
        },
        {
          id: "t2",
          tipo: "TURNO_PENDIENTE" as const,
          fechaIso: "2027-01-10T10:00:00.000Z"
        },
        {
          id: "cel2",
          tipo: "ASISTENCIA_CELULA_PENDIENTE" as const,
          fechaIso: null
        },
        {
          id: "t1",
          tipo: "TURNO_PENDIENTE" as const,
          fechaIso: "2027-01-03T10:00:00.000Z"
        },
        {
          id: "cel1",
          tipo: "ASISTENCIA_CELULA_PENDIENTE" as const,
          fechaIso: "2027-01-01T10:00:00.000Z"
        }
      ];

      const ordered = PriorizadorPendientesUsuarioPolicy.ordenar(items);
      expect(ordered.map((x) => x.id)).toEqual([
        "t1",
        "t2",
        "cel1",
        "cel2",
        "c1",
        "r1"
      ]);
      // No muta el arreglo original
      expect(items[0]?.id).toBe("r1");
    });
  });
});
