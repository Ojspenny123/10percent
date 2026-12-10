import { describe, expect, it } from "vitest";
import { number, oneOf, optionalNumber, safePath } from "./forms";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("form reading", () => {
  it("treats a missing or blank number as not asked for, never as zero", () => {
    expect(optionalNumber(form({}), "fee", 0, 10)).toBeUndefined();
    expect(optionalNumber(form({ fee: "  " }), "fee", 0, 10)).toBeUndefined();
    expect(optionalNumber(form({ fee: "0" }), "fee", 0, 10)).toBe(0);
  });

  it("keeps numbers finite and in range", () => {
    expect(number(form({ amount: "abc" }), "amount", 5, 0, 10)).toBe(5);
    expect(number(form({ amount: "Infinity" }), "amount", 5, 0, 10)).toBe(5);
    expect(number(form({ amount: "-500" }), "amount", 5, 0, 10)).toBe(0);
    expect(number(form({ amount: "99" }), "amount", 5, 0, 10)).toBe(10);
  });

  it("only accepts listed values", () => {
    expect(oneOf(form({ kind: "social" }), "kind", ["press", "social"], "press")).toBe("social");
    expect(oneOf(form({ kind: "bribe" }), "kind", ["press", "social"], "press")).toBe("press");
  });

  it("refuses to redirect off the site", () => {
    expect(safePath("/offers?offer=1", "/")).toBe("/offers?offer=1");
    expect(safePath("//evil.example", "/")).toBe("/");
    expect(safePath("/\\evil.example", "/")).toBe("/");
    expect(safePath("https://evil.example", "/")).toBe("/");
  });
});
