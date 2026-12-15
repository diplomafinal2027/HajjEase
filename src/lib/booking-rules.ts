// Pure business rules shared by the server (authoritative) and the UI (preview only).

export type InstallmentDraft = { seq: number; label: string; dueDate: string; amountMinor: number };

const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY);

/** Total price for a booking. Always computed on the server from the package price. */
export const bookingTotal = (unitPriceMinor: number, pilgrims: number) => unitPriceMinor * pilgrims;

/**
 * Payment plan: 30 % advance due within 7 days, the balance split into up to three equal
 * instalments spread between ~30 days from now and 21 days before departure. The final
 * instalment absorbs any rounding difference so the schedule always sums to the total.
 */
export function buildInstallmentPlan(totalMinor: number, today: Date, departureDate: string): InstallmentDraft[] {
  const advance = Math.round(totalMinor * 0.3);
  const balance = totalMinor - advance;
  const departure = new Date(`${departureDate}T00:00:00Z`);
  const advanceDue = addDays(today, 7);
  const earliest = addDays(today, 30);
  const latest = addDays(departure, -21);
  const span = Math.floor((latest.getTime() - earliest.getTime()) / DAY);
  const count = span >= 60 ? 3 : span >= 30 ? 2 : 1;

  const plan: InstallmentDraft[] = [{ seq: 1, label: "Advance payment", dueDate: iso(advanceDue), amountMinor: advance }];
  const each = Math.floor(balance / count);
  for (let index = 0; index < count; index += 1) {
    const offset = count === 1 ? Math.max(span, 0) : Math.round((span / (count - 1)) * index);
    let due = addDays(earliest, Math.max(offset, 0));
    if (due.getTime() <= advanceDue.getTime()) due = addDays(advanceDue, 7 * (index + 1));
    const amount = index === count - 1 ? balance - each * (count - 1) : each;
    plan.push({ seq: index + 2, label: `Installment ${index + 1} of ${count}`, dueDate: iso(due), amountMinor: amount });
  }
  return plan.filter((item) => item.amountMinor > 0);
}

export const seatsLeft = (capacity: number, occupied: number) => Math.max(capacity - occupied, 0);

export type InstallmentView = "paid" | "overdue" | "due_soon" | "upcoming";
export function installmentView(
  item: { dueDate: string; amountMinor: number; paidMinor: number },
  today = new Date(),
): InstallmentView {
  if (item.paidMinor >= item.amountMinor) return "paid";
  const due = new Date(`${item.dueDate}T23:59:59Z`).getTime();
  if (due < today.getTime()) return "overdue";
  if (due - today.getTime() <= 14 * DAY) return "due_soon";
  return "upcoming";
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending_review: "Pending",
  needs_correction: "Needs review",
  approved: "Approved",
  confirmed: "Confirmed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const DOCUMENT_TYPES = [
  ["passport", "Passport"],
  ["photo", "Passport photo"],
  ["vaccination", "Vaccination record"],
  ["visa", "Visa"],
  ["id_card", "National ID"],
  ["other", "Other"],
] as const;
export const REQUIRED_DOCUMENT_TYPES = ["passport", "photo", "vaccination"] as const;

export const ALLOWED_UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
