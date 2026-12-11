import { describe, expect, it, vi } from "vitest";
import { describeFailure } from "@/lib/failure";
import { SaveConflictError } from "@/lib/save-diff";

describe("failure messages", () => {
  it("passes the game's own messages through", () => {
    expect(describeFailure(new Error("That save is gone."))).toBe("That save is gone.");
    expect(describeFailure(new SaveConflictError())).toContain("another tab");
  });

  it("hides database detail behind a code and logs it", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("Invalid `prisma.saveSlot.update()` invocation:\nTransaction already closed"), {
      name: "PrismaClientKnownRequestError",
      code: "P2028",
    });
    const message = describeFailure(error);
    expect(message).toMatch(/\(Code P2028-[0-9A-Z]+\)/);
    expect(message).not.toContain("prisma");
    expect(log).toHaveBeenCalledWith(expect.stringContaining("P2028"), error);
    expect(describeFailure(new TypeError("x is undefined"))).toContain("Code ");
    log.mockRestore();
  });
});
