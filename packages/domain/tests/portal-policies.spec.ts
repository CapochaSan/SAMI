import { describe, expect, it } from "vitest";
import {
  evaluarEstadoHorarioPortal,
  resolverContactoPortalEfectivo
} from "../src";

describe("Portal de Miembros — políticas puras (Fase 22 / v2.18.0)", () => {
  describe("resolverContactoPortalEfectivo", () => {
    const personaActiva = {
      id: "per-1",
      nombre: "Roberto",
      apellido: "Gómez",
      telefonoNormalizado: "+5493572111222",
      email: "roberto@riodevida.org",
      eliminado: false,
      enDisciplina: false
    };

    it("sincroniza teléfono/WhatsApp/email desde Persona y respeta nombre visible custom", () => {
      const res = resolverContactoPortalEfectivo(
        {
          nombre: "Secretaría · Pr. Roberto",
          telefono: "+5493572000000",
          whatsapp: "+5493572000000",
          email: "viejo@riodevida.org",
          personaId: "per-1",
          sincronizarConPersona: true
        },
        personaActiva
      );

      expect(res).toEqual({
        nombre: "Secretaría · Pr. Roberto",
        telefono: "+5493572111222",
        whatsapp: "+5493572111222",
        email: "roberto@riodevida.org",
        sincronizadoEfectivo: true,
        requiereRevision: false
      });
    });

    it("usa nombre completo de la persona si el nombre visible está vacío", () => {
      const res = resolverContactoPortalEfectivo(
        {
          nombre: "  ",
          personaId: "per-1",
          sincronizarConPersona: true
        },
        personaActiva
      );
      expect(res.nombre).toBe("Roberto Gómez");
      expect(res.sincronizadoEfectivo).toBe(true);
    });

    it("conserva override manual cuando sincronizarConPersona es false", () => {
      const res = resolverContactoPortalEfectivo(
        {
          nombre: "Secretaría",
          telefono: "3572999888",
          whatsapp: "3572999888",
          email: "secretaria@riodevida.org",
          personaId: "per-1",
          sincronizarConPersona: false
        },
        personaActiva
      );

      expect(res).toEqual({
        nombre: "Secretaría",
        telefono: "3572999888",
        whatsapp: "3572999888",
        email: "secretaria@riodevida.org",
        sincronizadoEfectivo: false,
        requiereRevision: false
      });
    });

    it("no expone datos personales y marca requiereRevision si la persona está eliminada o enDisciplina", () => {
      const resEliminada = resolverContactoPortalEfectivo(
        {
          nombre: "Área",
          personaId: "per-1",
          sincronizarConPersona: true
        },
        { ...personaActiva, eliminado: true }
      );
      expect(resEliminada.telefono).toBeNull();
      expect(resEliminada.email).toBeNull();
      expect(resEliminada.sincronizadoEfectivo).toBe(false);
      expect(resEliminada.requiereRevision).toBe(true);

      const resDisciplina = resolverContactoPortalEfectivo(
        {
          nombre: "Área",
          personaId: "per-1",
          sincronizarConPersona: true
        },
        { ...personaActiva, enDisciplina: true }
      );
      expect(resDisciplina.telefono).toBeNull();
      expect(resDisciplina.email).toBeNull();
      expect(resDisciplina.sincronizadoEfectivo).toBe(false);
      expect(resDisciplina.requiereRevision).toBe(true);
      expect("enDisciplina" in resDisciplina).toBe(false);
    });
  });

  describe("evaluarEstadoHorarioPortal", () => {
    it("retorna ACTIVA cuando no hay receso ni excepción", () => {
      const res = evaluarEstadoHorarioPortal(
        { id: "c1", ministerioId: "m1", fechaProximaYmd: "2027-01-10" },
        [
          {
            ministerioId: "m-otro",
            titulo: "Receso otro",
            fechaInicioYmd: "2027-01-01",
            fechaFinYmd: "2027-01-31"
          }
        ],
        null
      );
      expect(res).toEqual({ estado: "ACTIVA", avisoEstado: null });
    });

    it("detecta receso global o ministerial e ignora recesos de célula", () => {
      const resCelula = evaluarEstadoHorarioPortal(
        { id: "c1", ministerioId: "m1", fechaProximaYmd: "2027-01-10" },
        [
          {
            ministerioId: "m1",
            celulaId: "cel-1",
            titulo: "Receso célula",
            fechaInicioYmd: "2027-01-01",
            fechaFinYmd: "2027-01-31"
          }
        ],
        null
      );
      expect(resCelula.estado).toBe("ACTIVA");

      const resGlobal = evaluarEstadoHorarioPortal(
        { id: "c1", ministerioId: "m1", fechaProximaYmd: "2027-01-10" },
        [
          {
            ministerioId: null,
            titulo: "Vacaciones de verano",
            fechaInicioYmd: "2027-01-01",
            fechaFinYmd: "2027-02-15"
          }
        ],
        { estado: "REPROGRAMADA", fechaInicioTexto: "Jue 14 Ene", horaTexto: "20:30 hs" }
      );
      expect(resGlobal.estado).toBe("EN_RECESO");
      expect(resGlobal.avisoEstado).toContain("15 Feb");
    });

    it("detecta REPROGRAMADA y CANCELADA cuando no hay receso", () => {
      const resRep = evaluarEstadoHorarioPortal(
        { id: "c1", ministerioId: null, fechaProximaYmd: "2027-01-10" },
        [],
        {
          estado: "REPROGRAMADA",
          fechaInicioTexto: "Jue 14 Ene",
          horaTexto: "20:30 hs"
        }
      );
      expect(resRep.estado).toBe("REPROGRAMADA");
      expect(resRep.avisoEstado).toContain("Jue 14 Ene 20:30 hs");

      const resCanc = evaluarEstadoHorarioPortal(
        { id: "c1", ministerioId: null, fechaProximaYmd: "2027-01-10" },
        [],
        { estado: "CANCELADA", fechaInicioTexto: "Dom 10 Ene", motivoCambio: "Lluvia" }
      );
      expect(resCanc.estado).toBe("CANCELADA");
      expect(resCanc.avisoEstado).toContain("cancelada");
    });
  });
});
