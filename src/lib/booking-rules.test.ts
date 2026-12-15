import { describe, expect, it } from "vitest";

import { bookingTotal, buildInstallmentPlan, installmentView, seatsLeft } from "./booking-rules";

describe("buildInstallmentPlan", () => {
  const today = new Date("2026-12-14T00:00:00Z");

  it("always sums to the total and starts with a 30% advance due in 7 days", () => {
    for (const total of [689_000, 1_378_000, 999_999, 1_000_001, 100]) {
      const plan = buildInstallmentPlan(total, today, "2027-05-12");
      expect(plan.reduce((s, p) => s + p.amountMinor, 0)).toBe(total);
      expect(plan[0]).toMatchObject({ seq: 1, label: "Advance payment", dueDate: "2026-12-21", amountMinor: Math.round(total * 0.3) });
      expect(plan.every((p) => Number.isInteger(p.amountMinor) && p.amountMinor > 0)).toBe(true);
    }
  });

  it("uses up to three instalments and keeps due dates ordered and before departure", () => {
    const plan = buildInstallmentPlan(1_000_000, today, "2028-05-01");
    expect(plan).toHaveLength(4);
    const dates = plan.map((p) => p.dueDate);
    expect([...dates].sort()).toEqual(dates);
    expect(dates.at(-1)! < "2028-05-01").toBe(true);
  });

  it("falls back to fewer instalments when departure is close", () => {
    const plan = buildInstallmentPlan(1_000_000, today, "2027-02-10");
    expect(plan.length).toBeLessThanOrEqual(3);
    expect(plan.reduce((s, p) => s + p.amountMinor, 0)).toBe(1_000_000);
  });
});

describe("helpers", () => {
  it("computes totals in minor units and never reports negative seats", () => {
    expect(bookingTotal(689_000, 2)).toBe(1_378_000);
    expect(seatsLeft(10, 4)).toBe(6);
    expect(seatsLeft(10, 12)).toBe(0);
  });

  it("classifies instalments", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(installmentView({ dueDate: "2027-01-01", amountMinor: 100, paidMinor: 100 }, now)).toBe("paid");
    expect(installmentView({ dueDate: "2026-12-01", amountMinor: 100, paidMinor: 0 }, now)).toBe("overdue");
    expect(installmentView({ dueDate: "2026-12-20", amountMinor: 100, paidMinor: 50 }, now)).toBe("due_soon");
    expect(installmentView({ dueDate: "2027-03-01", amountMinor: 100, paidMinor: 0 }, now)).toBe("upcoming");
  });
});
