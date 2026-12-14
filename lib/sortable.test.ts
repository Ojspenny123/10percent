import { describe, expect, it } from "vitest";
import { sortRows } from "@/components/sortable";

const rows = [{ n: "a", v: 5 }, { n: "b", v: null }, { n: "c", v: 90 }, { n: "d", v: 1 }];

describe("sortRows", () => {
  it("high to low, with blanks last", () => {
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.n)).toEqual(["c", "a", "d", "b"]);
  });
  it("low to high, with blanks still last", () => {
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.n)).toEqual(["d", "a", "c", "b"]);
  });
});
