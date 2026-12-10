import { describe, expect, it } from "vitest";
import { InvalidValueObjectError, Telefono } from "../../src";

describe("Value Object: Telefono", () => {
  it("normaliza un número local eliminando espacios, guiones y paréntesis", () => {
    const telefono = Telefono.crear("(011) 4567-8901");

    expect(telefono.valor).toBe("01145678901");
    expect(telefono.soloDigitos).toBe("01145678901");
    expect(telefono.esInternacional).toBe(false);
    expect(telefono.toString()).toBe("01145678901");
  });

  it("preserva el prefijo '+' en números internacionales y normaliza el resto", () => {
    const telefono = Telefono.crear("  +54 9 11 2345-6789  ");

    expect(telefono.valor).toBe("+5491123456789");
    expect(telefono.soloDigitos).toBe("5491123456789");
    expect(telefono.esInternacional).toBe(true);
  });

  it("acepta los límites exactos de 7 y 15 dígitos", () => {
    const minimo = Telefono.crear("1234567");
    const maximo = Telefono.crear("+123456789012345");

    expect(minimo.soloDigitos).toHaveLength(7);
    expect(maximo.soloDigitos).toHaveLength(15);
  });

  it("compara igualdad por valor normalizado", () => {
    const a = Telefono.crear("+54 11 5555-1234");
    const b = Telefono.crear("+541155551234");
    const c = Telefono.crear("541155551234");

    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });

  it("rechaza cadena vacía o solo espacios con mensaje claro en español", () => {
    expect(() => Telefono.crear("")).toThrowError(InvalidValueObjectError);
    expect(() => Telefono.crear("   ")).toThrowError(
      /ingresá un número de teléfono/i
    );
  });

  it("rechaza teléfonos con letras o símbolos no permitidos", () => {
    expect(() => Telefono.crear("11-4567-ABCD")).toThrowError(
      InvalidValueObjectError
    );
    expect(() => Telefono.crear("114567#890")).toThrowError(
      /solo puede contener dígitos/i
    );
  });

  it("rechaza signo '+' fuera de la posición inicial", () => {
    expect(() => Telefono.crear("54+1123456789")).toThrowError(
      /solo puede ubicarse al comienzo/i
    );
  });

  it("rechaza números con menos de 7 dígitos o más de 15 dígitos", () => {
    expect(() => Telefono.crear("123456")).toThrowError(/entre 7 y 15 dígitos/i);
    expect(() => Telefono.crear("+1234567890123456")).toThrowError(
      /entre 7 y 15 dígitos/i
    );
  });

  it("rechaza secuencias compuestas únicamente por ceros", () => {
    expect(() => Telefono.crear("00000000")).toThrowError(
      InvalidValueObjectError
    );
  });
});
