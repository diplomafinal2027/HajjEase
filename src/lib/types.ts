// Shapes returned by the server functions (shared with the UI).
export type Tier = "Economy" | "Standard" | "Premium" | "VIP";

export type PackageCardData = {
  id: string; slug: string; name: string; tier: Tier; tagline: string;
  priceMinor: number; currency: string; nights: number; hotelCategory: string;
  hotelSummary: string; imageUrl: string; nextDeparture: string | null; seatsLeft: number;
};
export type DepartureData = {
  id: string; season: string; departureDate: string; returnDate: string;
  departureCity: string; capacity: number; seatsLeft: number;
};
export type PackageDetailData = PackageCardData & { description: string; inclusions: string[]; departures: DepartureData[] };

export type MemberData = {
  id: string; fullName: string; relation: string; gender: string | null; dateOfBirth: string | null;
  nationality: string | null; passportNumber: string | null; phone: string | null; isLead: boolean;
};
export type InstallmentData = {
  id: string; seq: number; label: string; dueDate: string; amountMinor: number; paidMinor: number;
  status: "pending" | "paid"; view: "paid" | "overdue" | "due_soon" | "upcoming";
};
export type DocumentData = {
  id: string; type: string; memberId: string | null; memberName: string | null; originalName: string;
  sizeBytes: number; status: "pending" | "approved" | "needs_correction"; reviewNote: string | null; createdAt: string;
};
export type PaymentData = {
  id: string; amountMinor: number; currency: string; method: string | null; gateway: string;
  status: "created" | "succeeded" | "failed" | "refunded"; receiptNo: string | null; paidAt: string | null;
  createdAt: string; installmentLabel: string | null; reference?: string;
};
export type BookingDetail = {
  id: string; reference: string; status: string; adminNote: string | null; roomSharing: string;
  totalMinor: number; currency: string; pilgrimCount: number; createdAt: string;
  package: { name: string; slug: string; tier: Tier; imageUrl: string; nights: number; hotelSummary: string };
  departure: { id: string; season: string; departureDate: string; returnDate: string; departureCity: string };
  group: { id: string; name: string } | null;
  members: MemberData[]; installments: InstallmentData[]; documents: DocumentData[]; payments: PaymentData[];
  paidMinor: number; balanceMinor: number;
};
export type BookingSummary = Pick<BookingDetail, "id" | "reference" | "status" | "totalMinor" | "currency" | "pilgrimCount" | "createdAt" | "package" | "departure" | "group"> & {
  paidMinor: number;
};

export type Row = { id: string; title: string; subtitle: string; status: string; amount?: string; meta?: string };
