import { describe, expect, it } from "vitest";
import {
  TranspositorAcordesService,
  sanitizarMultilineaOpcional
} from "../src";

describe("TranspositorAcordesService — precisión 1:1 de columnas (v2.16.0)", () => {
  it("sanitizarMultilineaOpcional preserva la sangría izquierda de la primera línea de acordes", () => {
    const entrada = "    G       D/F#\nSeñor te alabamos\n\n";
    expect(sanitizarMultilineaOpcional(entrada)).toBe(
      "    G       D/F#\nSeñor te alabamos"
    );
    expect(sanitizarMultilineaOpcional("   \n  \n")).toBeNull();
  });

  it("reconoce líneas rítmicas con símbolos ^^ (F# ^^ B / E ^^ B)", () => {
    expect(TranspositorAcordesService.esLineaDeAcordes("F# ^^ B")).toBe(true);
    expect(TranspositorAcordesService.esLineaDeAcordes("E ^^ B")).toBe(true);
    expect(
      TranspositorAcordesService.esLineaDeAcordes("  Intro: F# ^^ B   E ^^ B")
    ).toBe(true);

    // Transponer +1 semitono (F# -> G, B -> C) mantiene el símbolo ^^ intacto y los espacios
    const transpuestaSubida = TranspositorAcordesService.transponerTexto(
      "F# ^^ B\nLetra de prueba",
      1
    );
    expect(transpuestaSubida).toBe("G ^^  C\nLetra de prueba");
    expect(transpuestaSubida.split("\n")[0]!.indexOf("C")).toBe(
      "F# ^^ B".indexOf("B")
    );

    // Transponer -1 semitono (G -> F#) no pega ni destruye los espacios alrededor de ^^
    const transpuestaBajada = TranspositorAcordesService.transponerTexto(
      "G ^^ C",
      -1
    );
    expect(transpuestaBajada).toBe("F# ^^ B");
  });

  it("preserva columnas 1:1 en progresiones con barra y sangría (D/C   G/B y A/C# Bm Em A G)", () => {
    const lineaSlash = "    D/C   G/B";
    const resSlash = TranspositorAcordesService.transponerTexto(lineaSlash, 1);
    expect(resSlash.startsWith("    ")).toBe(true);
    // D/C (3) -> D#/C# (5) mantiene mínimo 1 espacio entre acordes
    expect(resSlash).toContain(" ");
    expect(resSlash).toContain("D#/C#");
    expect(resSlash).toContain("G#/C");

    const lineaProg = "A/C#  Bm   Em  A   G";
    const resProg = TranspositorAcordesService.transponerTexto(lineaProg, 2);
    // Preserva las columnas de acordes cuando el largo se mantiene o se compensa
    expect(resProg.indexOf("C#m")).toBe(lineaProg.indexOf("Bm"));
    expect(resProg.indexOf("B ")).toBe(lineaProg.indexOf("A "));
  });
});
