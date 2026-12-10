import { describe, expect, it } from "vitest";
import { Email, InvalidValueObjectError } from "../../src";

describe("Value Object: Email", () => {
  it("normaliza espacios y convierte a minúsculas un correo válido", () => {
    const email = Email.crear("  Maria.Perez@Iglesia.ORG  ");

    expect(email.valor).toBe("maria.perez@iglesia.org");
    expect(email.dominio).toBe("iglesia.org");
    expect(email.toString()).toBe("maria.perez@iglesia.org");
  });

  it("compara igualdad por valor normalizado", () => {
    const a = Email.crear("Juan@Ejemplo.com");
    const b = Email.crear("juan@ejemplo.com");
    const c = Email.crear("otro@ejemplo.com");

    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });

  it("permite valor opcional nulo, indefinido o vacío según RN-01", () => {
    expect(Email.crearOpcional(null)).toBeNull();
    expect(Email.crearOpcional(undefined)).toBeNull();
    expect(Email.crearOpcional("")).toBeNull();
    expect(Email.crearOpcional("   ")).toBeNull();
  });

  it("valida estrictamente cuando crearOpcional recibe un valor no vacío", () => {
    const valido = Email.crearOpcional("pastor@iglesia.org.ar");
    expect(valido?.valor).toBe("pastor@iglesia.org.ar");

    expect(() => Email.crearOpcional("correo-invalido")).toThrowError(
      InvalidValueObjectError
    );
  });

  it("rechaza correos con formato inválido y entrega un mensaje comprensible", () => {
    const invalidos = [
      "",
      "   ",
      "sin-arroba.com",
      "@sinusuario.com",
      "usuario@",
      "usuario@dominio",
      "usuario@dominio.a",
      "usuario..doble@dominio.com",
      ".inicio@dominio.com",
      "fin.@dominio.com",
      "con espacios@dominio.com",
      `${"a".repeat(250)}@ejemplo.com`
    ];

    for (const caso of invalidos) {
      expect(() => Email.crear(caso)).toThrowError(InvalidValueObjectError);
    }
  });
});
