import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { advanceWeeks } from "@/engine/turn";
import { decodeBackup, encodeBackup } from "@/lib/backup";
import { boundedDatabaseUrl } from "@/lib/db-url";
import { statesMatch } from "@/lib/save-diff";

const state = advanceWeeks(createGame({ agencyName: "Paper Lantern", era: "today", seed: 7, catalog: fixtureCatalog() }), fixtureCatalog(), 52, { autoResolveEvents: true }).state;

describe("backups", () => {
  it("restores the same career, zipped or unzipped", () => {
    const file = encodeBackup(state);
    expect(statesMatch(decodeBackup(file), state)).toBe(true);
    const plain = Buffer.from(JSON.stringify({ game: "ten-percent", format: 1, state }));
    expect(statesMatch(decodeBackup(plain), state)).toBe(true);
  });

  it("refuses other files", () => {
    expect(() => decodeBackup(Buffer.from("not a save"))).toThrow("not a Ten Percent backup");
    expect(() => decodeBackup(gzipSync(JSON.stringify({ hello: 1 })))).toThrow("not a Ten Percent backup");
  });

  it("shortens the database wait without losing the rest of the address", () => {
    expect(boundedDatabaseUrl("postgresql://u:p%40ss@host:5432/db?sslmode=require&connect_timeout=30")).toBe("postgresql://u:p%40ss@host:5432/db?sslmode=require&connect_timeout=10");
    expect(boundedDatabaseUrl(undefined)).toBeUndefined();
    expect(boundedDatabaseUrl("prisma+postgres://host/?api_key=x")).toBe("prisma+postgres://host/?api_key=x");
  });
});
