import { describe, expect, it } from "vitest";
import { retryRead } from "./db-retry";

describe("retryRead", () => {
  it("tries again when the database does not answer", async () => {
    let calls = 0;
    const value = await retryRead(async () => {
      if (++calls < 3) throw new Error("Can't reach database server at db:5432");
      return "ok";
    }, [0, 0]);
    expect(value).toBe("ok");
    expect(calls).toBe(3);
  });

  it("does not repeat an ordinary mistake", async () => {
    let calls = 0;
    await expect(retryRead(async () => { calls++; throw new Error("This save could not be read."); }, [0, 0])).rejects.toThrow("could not be read");
    expect(calls).toBe(1);
  });
});
