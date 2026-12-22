import { describe, expect, it } from "vitest";
import { RingBuffer } from "./ds";

describe("Frontend RingBuffer", () => {
  it("caps capacity at N in O(1)", () => {
    const rb = new RingBuffer<number>(3);
    [1, 2, 3, 4, 5].forEach((n) => rb.push(n));
    expect(rb.length).toBe(3);
    expect(rb.toArray()).toEqual([3, 4, 5]);
  });
});
