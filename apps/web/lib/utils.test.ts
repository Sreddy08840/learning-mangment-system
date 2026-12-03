import { describe, expect, it } from "vitest";
import { formatCurrency, formatDuration, formatSeconds } from "./utils";

describe("Frontend formatting helpers", () => {
  it("formats free and paid currencies cleanly", () => {
    expect(formatCurrency(0)).toBe("Free");
    expect(formatCurrency(4999, "INR")).toContain("4,999");
  });

  it("formats duration minutes and lesson seconds", () => {
    expect(formatDuration(0)).toBe("Self-paced");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(120)).toBe("2h");
    expect(formatDuration(150)).toBe("2h 30m");
    expect(formatSeconds(65)).toBe("1:05");
  });
});
