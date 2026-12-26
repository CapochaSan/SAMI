import { describe, expect, it } from "vitest";
import { formatWhatsAppUrl, sanitizePhone } from "@sami/contracts";

describe("sanitizePhone & formatWhatsAppUrl", () => {
  it("cleans trailing .0 and .00 decimals and Excel floats", () => {
    expect(sanitizePhone("3514595252.0")).toBe("3514595252");
    expect(sanitizePhone(3514595252.0)).toBe("3514595252");
    expect(sanitizePhone("3572501703.00")).toBe("3572501703");
    expect(formatWhatsAppUrl("3514595252.0")).toBe("https://wa.me/5493514595252");
    expect(formatWhatsAppUrl(3514595252.0)).toBe("https://wa.me/5493514595252");
    expect(formatWhatsAppUrl("3572501703.00")).toBe("https://wa.me/5493572501703");
  });

  it("handles scientific notation accurately", () => {
    expect(sanitizePhone("3.514595252e+9")).toBe("3514595252");
    expect(formatWhatsAppUrl("3.514595252e+9")).toBe("https://wa.me/5493514595252");
  });

  it("normalizes Argentine local formats and Córdoba 351 (never Portugal +351)", () => {
    expect(formatWhatsAppUrl("0351 15 459-5252")).toBe("https://wa.me/5493514595252");
    expect(formatWhatsAppUrl("+54 9 351 459-5252")).toBe("https://wa.me/5493514595252");
    expect(formatWhatsAppUrl("543514595252")).toBe("https://wa.me/5493514595252");
    expect(formatWhatsAppUrl("3514595252")).toBe("https://wa.me/5493514595252");
  });

  it("preserves explicit international prefixes other than Argentina", () => {
    expect(formatWhatsAppUrl("+55 48 99999-9999")).toBe("https://wa.me/5548999999999");
  });

  it("appends encoded message text when provided", () => {
    expect(formatWhatsAppUrl("3514595252", "Hola mundo!")).toBe(
      "https://wa.me/5493514595252?text=Hola%20mundo!"
    );
  });

  it("returns null for empty, whitespace, nullish or non-digit strings", () => {
    expect(sanitizePhone("")).toBeNull();
    expect(sanitizePhone("   ")).toBeNull();
    expect(sanitizePhone(null)).toBeNull();
    expect(sanitizePhone(undefined)).toBeNull();
    expect(sanitizePhone("abc")).toBeNull();
    expect(formatWhatsAppUrl("")).toBeNull();
    expect(formatWhatsAppUrl("   ")).toBeNull();
    expect(formatWhatsAppUrl(null)).toBeNull();
    expect(formatWhatsAppUrl(undefined)).toBeNull();
    expect(formatWhatsAppUrl("abc")).toBeNull();
  });
});
