import { describe, expect, it } from "vitest";
import { cached } from "./cached";

describe("cached read", () => {
  it("loads once until it expires", async () => {
    let calls = 0;
    let time = 0;
    const read = cached(async () => ++calls, 100, () => true, () => time);
    expect(await Promise.all([read(), read()])).toEqual([1, 1]);
    time = 101;
    expect(await read()).toBe(2);
  });

  it("tries again after a failure or an empty result", async () => {
    let calls = 0;
    const read = cached(async () => {
      calls += 1;
      if (calls === 1) throw new Error("database asleep");
      return calls === 2 ? [] : ["someone"];
    }, 1_000, (list) => list.length > 0);
    await expect(read()).rejects.toThrow("asleep");
    expect(await read()).toEqual([]);
    expect(await read()).toEqual(["someone"]);
    expect(await read()).toEqual(["someone"]);
    expect(calls).toBe(3);
  });
});
