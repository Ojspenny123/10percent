import { describe, expect, it } from "vitest";
import { clearTrail, readTrail, recordEvent, summariseTrail } from "./trail";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

describe("event trail", () => {
  it("keeps events in order, ignores a repeated id, caps at 200, and clears", () => {
    const s = memory();
    recordEvent("boot_started", undefined, "a", s);
    recordEvent("boot_started", undefined, "a", s);
    recordEvent("app_ready", "ok", "b", s);
    expect(readTrail(s).map((row) => row.name)).toEqual(["boot_started", "app_ready"]);
    for (let i = 0; i < 250; i++) recordEvent("save_succeeded", undefined, `s${i}`, s);
    expect(readTrail(s)).toHaveLength(200);
    expect(summariseTrail(readTrail(s)).save_succeeded).toBe(200);
    clearTrail(s);
    expect(readTrail(s)).toEqual([]);
  });

  it("never throws when storage is full or missing", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    expect(() => recordEvent("save_failed", "x", "z", broken)).not.toThrow();
    expect(() => recordEvent("save_failed", "x", "z", null)).not.toThrow();
    expect(readTrail(null)).toEqual([]);
  });
});
