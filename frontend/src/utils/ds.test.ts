import { describe, expect, it } from "vitest";
import { RingBuffer } from "./ds";
import { getRoleGuidance, HISTORICAL_GLOF_PATTERNS } from "./roleGuidance";

describe("Frontend RingBuffer", () => {
  it("caps capacity at N in O(1)", () => {
    const rb = new RingBuffer<number>(3);
    [1, 2, 3, 4, 5].forEach((n) => rb.push(n));
    expect(rb.length).toBe(3);
    expect(rb.toArray()).toEqual([3, 4, 5]);
  });

  it("provides role-specific plain-English guidance and 7 historical GLOF patterns", () => {
    expect(HISTORICAL_GLOF_PATTERNS.length).toBe(7);
    const userEvac = getRoleGuidance("EVACUATE", "User", false, 0);
    expect(userEvac.doNext).toContain("Safe Place");
    const adminMissing = getRoleGuidance("NORMAL", "Admin", false, 1);
    expect(adminMissing.happeningNow).toContain("UNKNOWN");
  });
});
