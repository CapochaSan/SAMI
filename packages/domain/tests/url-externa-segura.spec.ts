import { describe, expect, it } from "vitest";
import { esUrlExternaSegura } from "../src";

describe("esUrlExternaSegura", () => {
  it("acepta URLs HTTPS válidas", () => {
    expect(esUrlExternaSegura("https://maps.google.com/?q=Rio+Segundo")).toBe(true);
    expect(esUrlExternaSegura("https://goo.gl/maps/abc123")).toBe(true);
    expect(esUrlExternaSegura("  https://www.google.com/maps/place/Iglesia  ")).toBe(true);
  });

  it("rechaza http://, javascript:, data:, vbscript:, vacíos y rutas relativas", () => {
    expect(esUrlExternaSegura("http://maps.google.com/?q=Rio+Segundo")).toBe(false);
    expect(esUrlExternaSegura("javascript:alert(1)")).toBe(false);
    expect(esUrlExternaSegura("JAVASCRIPT:alert(1)")).toBe(false);
    expect(esUrlExternaSegura("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(esUrlExternaSegura("vbscript:msgbox(1)")).toBe(false);
    expect(esUrlExternaSegura("//maps.google.com")).toBe(false);
    expect(esUrlExternaSegura("/portal/info")).toBe(false);
    expect(esUrlExternaSegura("")).toBe(false);
    expect(esUrlExternaSegura("   ")).toBe(false);
    expect(esUrlExternaSegura("https://maps.google.com/con espacio")).toBe(false);
    expect(esUrlExternaSegura("no-es-una-url")).toBe(false);
  });
});
