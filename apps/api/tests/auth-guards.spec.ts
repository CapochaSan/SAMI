import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolSistema } from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  CredencialesInvalidasError,
  InvalidStateTransitionError,
  PermisoDenegadoError,
  UsuarioInactivoError
} from "@sami/domain";
import { describe, expect, it, vi } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../src/infrastructure/auth/jwt-auth.guard";
import { RolesGuard } from "../src/infrastructure/auth/roles.guard";
import { DomainExceptionFilter } from "../src/infrastructure/http/domain-exception.filter";

function crearMockContext(rol?: RolSistema): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: rol
          ? {
              userId: "usr-1",
              email: "test@iglesia.org",
              rol,
              personaId: null
            }
          : undefined
      })
    })
  } as unknown as ExecutionContext;
}

describe("Guards RBAC y Filtro de Errores HTTP (+30 UX en español)", () => {
  describe("JwtAuthGuard", () => {
    it("lanza 401 Unauthorized con { statusCode, message, detail } en español cuando no hay usuario autenticado", () => {
      const guard = new JwtAuthGuard();

      try {
        guard.handleRequest(null, null);
        expect.fail("Debió lanzar UnauthorizedException");
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedException);
        const respuesta = (error as UnauthorizedException).getResponse() as {
          statusCode: number;
          message: string;
          detail: string;
        };
        expect(respuesta.statusCode).toBe(401);
        expect(respuesta.message).toContain("Necesitás iniciar sesión");
        expect(respuesta.detail.length).toBeGreaterThan(0);
      }
    });
  });

  describe("RolesGuard", () => {
    it("permite acceso cuando el rol del usuario está incluido en @Roles(...)", () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue([RolSistema.ADMIN_PASTOR])
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      expect(
        guard.canActivate(crearMockContext(RolSistema.ADMIN_PASTOR))
      ).toBe(true);
    });

    it("deniega con 403 Forbidden en español cuando el rol no tiene permiso", () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue([RolSistema.ADMIN_PASTOR])
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      try {
        guard.canActivate(crearMockContext(RolSistema.SERVIDOR));
        expect.fail("Debió lanzar ForbiddenException");
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenException);
        const respuesta = (error as ForbiddenException).getResponse() as {
          statusCode: number;
          message: string;
          detail: string;
        };
        expect(respuesta.statusCode).toBe(403);
        expect(respuesta.message).toBe(
          "Tu usuario no tiene permisos para realizar esta acción."
        );
        expect(respuesta.detail.length).toBeGreaterThan(0);
      }
    });
  });

  describe("IglesiaActivaGuard", () => {
    it("permite acceso cuando estadoVinculacion es ACTIVO_EN_IGLESIA con iglesiaId", () => {
      const guard = new IglesiaActivaGuard();
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              userId: "usr-1",
              email: "pastor@riodevida.org",
              rol: RolSistema.ADMIN_PASTOR,
              personaId: null,
              iglesiaId: "ig-1",
              estadoVinculacion: "ACTIVO_EN_IGLESIA"
            }
          })
        })
      } as unknown as ExecutionContext;

      expect(guard.canActivate(ctx)).toBe(true);
    });

    it("bloquea con 403 Forbidden en español cuando estadoVinculacion es SIN_IGLESIA", () => {
      const guard = new IglesiaActivaGuard();
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              userId: "usr-2",
              email: "tutorial@gmail.com",
              rol: RolSistema.SERVIDOR,
              personaId: null,
              iglesiaId: null,
              estadoVinculacion: "SIN_IGLESIA"
            }
          })
        })
      } as unknown as ExecutionContext;

      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it("bloquea con 403 Forbidden en español a usuarios SOLO_CAMPAMENTO en rutas del Core de SAMI", () => {
      const guard = new IglesiaActivaGuard();
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              userId: "usr-ext",
              email: "cocina@externo.com",
              rol: RolSistema.SERVIDOR,
              personaId: null,
              iglesiaId: "ig-1",
              estadoVinculacion: "SOLO_CAMPAMENTO"
            }
          })
        })
      } as unknown as ExecutionContext;

      try {
        guard.canActivate(ctx);
        expect.fail("Debió bloquear a usuario SOLO_CAMPAMENTO");
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenException);
        const body = (error as ForbiddenException).getResponse() as {
          statusCode: number;
          message: string;
        };
        expect(body.statusCode).toBe(403);
        expect(body.message).toContain("Campamentos");
      }
    });
  });

  describe("DomainExceptionFilter", () => {
    it("mapea CredencialesInvalidasError -> 401, Permiso/Confidencial -> 403 y TransicionInvalida -> 422", () => {
      const filter = new DomainExceptionFilter();
      const jsonSpy = vi.fn();
      const statusSpy = vi.fn().mockReturnValue({ json: jsonSpy });
      const host = {
        switchToHttp: () => ({
          getResponse: () => ({ status: statusSpy })
        })
      };

      filter.catch(new CredencialesInvalidasError(), host as never);
      expect(statusSpy).toHaveBeenLastCalledWith(401);
      expect(jsonSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          statusCode: 401,
          message: "El correo o la contraseña ingresados no son correctos."
        })
      );

      filter.catch(new UsuarioInactivoError(), host as never);
      expect(statusSpy).toHaveBeenLastCalledWith(403);

      filter.catch(new PermisoDenegadoError(), host as never);
      expect(statusSpy).toHaveBeenLastCalledWith(403);

      filter.catch(new AccesoConfidencialDenegadoError(), host as never);
      expect(statusSpy).toHaveBeenLastCalledWith(403);

      filter.catch(
        new InvalidStateTransitionError(
          "VISITANTE_NUEVO",
          "MIEMBRO_BAUTIZADO",
          "Transición no permitida."
        ),
        host as never
      );
      expect(statusSpy).toHaveBeenLastCalledWith(422);
      expect(jsonSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          statusCode: 422,
          message: "Transición no permitida."
        })
      );
    });
  });
});
