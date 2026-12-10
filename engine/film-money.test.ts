import { describe, expect, it } from "vitest";
import { settleFilm } from "./film-money";

const base = { budget: 100, marketing: 40, funded: 0, loanPrincipal: 0, loanBalance: 0 };

describe("what an own film pays back", () => {
  it("returns the money put in plus the surplus", () => {
    expect(settleFilm({ ...base, surplus: 50 })).toMatchObject({ spent: 140, back: 190, net: 50 });
  });

  it("returns the money put in when the film breaks even", () => {
    expect(settleFilm({ ...base, surplus: 0 })).toMatchObject({ back: 140, net: 0 });
  });

  it("charges a loss once, and never asks for more", () => {
    expect(settleFilm({ ...base, surplus: -30 })).toMatchObject({ back: 110, net: -30 });
    expect(settleFilm({ ...base, surplus: -300 })).toMatchObject({ back: 0, net: -140 });
  });

  it("repays the lender out of the takings first", () => {
    const loan = { ...base, loanPrincipal: 65, loanBalance: 65 };
    expect(settleFilm({ ...loan, surplus: 50 })).toMatchObject({ spent: 75, loanRepaid: 65, back: 125, net: 50 });
    expect(settleFilm({ ...loan, surplus: -110 })).toMatchObject({ loanRepaid: 30, loanLeft: 35, back: 0, net: -110 });
  });

  it("has backers carry their part of a loss", () => {
    const result = settleFilm({ ...base, funded: 60, surplus: -50 });
    expect(result.spent).toBe(80);
    expect(result.net).toBe(-20);
  });

  it("gives unspent marketing back when the film is sold", () => {
    expect(settleFilm({ ...base, marketing: 0, unspent: 40, surplus: 10 })).toMatchObject({ spent: 140, back: 150, net: 10 });
  });
});
