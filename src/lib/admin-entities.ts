// Field/column metadata for the generic admin CRUD screens. Shared by server (validation, SQL
// whitelist) and UI (forms, tables), so the two can never drift apart.
import { PACKAGE_CURRENCIES } from "./format";

export type LookupKey = "packages" | "departures" | "groups" | "hotels" | "bookings";
export type FieldType = "text" | "textarea" | "number" | "money" | "select" | "lookup" | "date" | "time" | "datetime" | "checkbox" | "lines";

export type Field = {
  name: string;
  col: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  lookup?: LookupKey;
  placeholder?: string;
  help?: string;
  default?: unknown;
};
export type Column = { key: string; label: string; kind?: "money" | "date" | "bool" | "badge" | "datetime"; currencyKey?: string };
export type EntityKey = "packages" | "departures" | "hotels" | "rooms" | "transport" | "groups" | "itinerary";
export type EntityMeta = { key: EntityKey; table: string; title: string; singular: string; blurb: string; fields: Field[]; columns: Column[]; canDelete: boolean };

const IMAGES = ["/hajj-ease-kaaba.jpg", "/hajj-ease-madinah.jpg", "/hajj-ease-hotel.jpg"] as const;

export const ENTITIES: Record<EntityKey, EntityMeta> = {
  packages: {
    key: "packages", table: "packages", title: "Hajj Packages", singular: "package", canDelete: false,
    blurb: "Create and price the packages pilgrims can book. Deactivate a package to hide it from the website.",
    fields: [
      { name: "name", col: "name", label: "Package name", type: "text", required: true },
      { name: "tier", col: "tier", label: "Package type", type: "select", options: ["Economy", "Standard", "Premium", "VIP"], required: true, default: "Standard" },
      { name: "price", col: "price_minor", label: "Price per pilgrim", type: "money", required: true },
      { name: "currency", col: "currency", label: "Base currency", type: "select", options: PACKAGE_CURRENCIES, required: true, default: "INR", help: "Checkout uses this currency; the website also shows approximate INR, USD, and SAR equivalents." },
      { name: "nights", col: "nights", label: "Nights", type: "number", required: true, default: 21 },
      { name: "hotelCategory", col: "hotel_category", label: "Hotel category", type: "select", options: ["3-star", "4-star", "5-star"], default: "4-star" },
      { name: "hotelSummary", col: "hotel_summary", label: "Stay summary", type: "text", placeholder: "4-star stays · 550m to Haram" },
      { name: "tagline", col: "tagline", label: "Tagline", type: "text" },
      { name: "description", col: "description", label: "Description", type: "textarea" },
      { name: "imageUrl", col: "image_url", label: "Photo", type: "select", options: IMAGES, default: IMAGES[0] },
      { name: "inclusions", col: "inclusions", label: "What's included (one per line)", type: "lines" },
      { name: "isActive", col: "is_active", label: "Visible on the website", type: "checkbox", default: true },
    ],
    columns: [
      { key: "name", label: "Package" }, { key: "tier", label: "Type", kind: "badge" }, { key: "price", label: "Price", kind: "money", currencyKey: "currency" },
      { key: "nights", label: "Nights" }, { key: "departures", label: "Departures" }, { key: "isActive", label: "Visible", kind: "bool" },
    ],
  },
  departures: {
    key: "departures", table: "departures", title: "Departures", singular: "departure", canDelete: false,
    blurb: "Travel dates and seat capacity for each package. Availability is calculated from live bookings.",
    fields: [
      { name: "packageId", col: "package_id", label: "Package", type: "lookup", lookup: "packages", required: true },
      { name: "season", col: "season", label: "Season", type: "text", required: true, placeholder: "Hajj 2027" },
      { name: "departureDate", col: "departure_date", label: "Departure date", type: "date", required: true },
      { name: "returnDate", col: "return_date", label: "Return date", type: "date", required: true },
      { name: "departureCity", col: "departure_city", label: "Departure city", type: "text", default: "Delhi" },
      { name: "capacity", col: "capacity", label: "Seats (capacity)", type: "number", required: true, default: 40 },
      { name: "isActive", col: "is_active", label: "Open for booking", type: "checkbox", default: true },
    ],
    columns: [
      { key: "packageName", label: "Package" }, { key: "season", label: "Season" }, { key: "departureDate", label: "Departs", kind: "date" },
      { key: "capacity", label: "Seats" }, { key: "seatsLeft", label: "Left" }, { key: "isActive", label: "Open", kind: "bool" },
    ],
  },
  hotels: {
    key: "hotels", table: "hotels", title: "Hotels", singular: "hotel", canDelete: true,
    blurb: "Partner hotels in Makkah and Madinah.",
    fields: [
      { name: "name", col: "name", label: "Hotel name", type: "text", required: true },
      { name: "city", col: "city", label: "City", type: "select", options: ["Makkah", "Madinah", "Jeddah", "Mina"], required: true, default: "Makkah" },
      { name: "stars", col: "stars", label: "Stars", type: "number", required: true, default: 4 },
      { name: "distanceM", col: "distance_m", label: "Distance to Haram (m)", type: "number" },
      { name: "roomsTotal", col: "rooms_total", label: "Rooms contracted", type: "number", default: 0 },
      { name: "address", col: "address", label: "Address", type: "text" },
    ],
    columns: [{ key: "name", label: "Hotel" }, { key: "city", label: "City" }, { key: "stars", label: "Stars" }, { key: "distanceM", label: "Distance (m)" }, { key: "roomsTotal", label: "Rooms" }, { key: "allocated", label: "Allocated" }],
  },
  rooms: {
    key: "rooms", table: "room_allocations", title: "Room Allocation", singular: "allocation", canDelete: true,
    blurb: "Assign hotel rooms to bookings.",
    fields: [
      { name: "hotelId", col: "hotel_id", label: "Hotel", type: "lookup", lookup: "hotels", required: true },
      { name: "bookingId", col: "booking_id", label: "Booking", type: "lookup", lookup: "bookings", required: true },
      { name: "roomNo", col: "room_no", label: "Room number", type: "text", required: true },
      { name: "checkIn", col: "check_in", label: "Check-in", type: "date" },
      { name: "checkOut", col: "check_out", label: "Check-out", type: "date" },
    ],
    columns: [{ key: "bookingRef", label: "Booking" }, { key: "leadName", label: "Lead pilgrim" }, { key: "hotelName", label: "Hotel" }, { key: "roomNo", label: "Room" }, { key: "checkIn", label: "Check-in", kind: "date" }, { key: "checkOut", label: "Check-out", kind: "date" }],
  },
  transport: {
    key: "transport", table: "transports", title: "Transport", singular: "transport", canDelete: true,
    blurb: "Flights, coaches and transfers for each travel group.",
    fields: [
      { name: "groupId", col: "group_id", label: "Travel group", type: "lookup", lookup: "groups" },
      { name: "kind", col: "kind", label: "Type", type: "select", options: ["bus", "flight", "train", "van"], required: true, default: "bus" },
      { name: "provider", col: "provider", label: "Provider", type: "text", required: true },
      { name: "route", col: "route", label: "Route", type: "text", required: true, placeholder: "Jeddah airport → Makkah hotel" },
      { name: "departsAt", col: "departs_at", label: "Departs (UTC)", type: "datetime" },
      { name: "capacity", col: "capacity", label: "Seats", type: "number" },
      { name: "notes", col: "notes", label: "Notes", type: "text" },
    ],
    columns: [{ key: "groupName", label: "Group" }, { key: "kind", label: "Type", kind: "badge" }, { key: "provider", label: "Provider" }, { key: "route", label: "Route" }, { key: "departsAt", label: "Departs", kind: "datetime" }],
  },
  groups: {
    key: "groups", table: "travel_groups", title: "Travel Groups", singular: "group", canDelete: true,
    blurb: "Organise pilgrims into travel groups. Assign bookings to a group from the booking screen and staff from Staff Management.",
    fields: [
      { name: "name", col: "name", label: "Group name", type: "text", required: true, placeholder: "Group 18" },
      { name: "departureId", col: "departure_id", label: "Departure", type: "lookup", lookup: "departures" },
      { name: "capacity", col: "capacity", label: "Capacity (pilgrims)", type: "number", required: true, default: 40 },
      { name: "notes", col: "notes", label: "Notes", type: "text" },
    ],
    columns: [{ key: "name", label: "Group" }, { key: "departureLabel", label: "Departure" }, { key: "pilgrims", label: "Pilgrims" }, { key: "capacity", label: "Capacity" }, { key: "leaders", label: "Staff" }],
  },
  itinerary: {
    key: "itinerary", table: "itinerary_items", title: "Itinerary Management", singular: "itinerary item", canDelete: true,
    blurb: "Day-by-day schedule. Pick a group, or a whole departure to apply to every group on it.",
    fields: [
      { name: "groupId", col: "group_id", label: "Travel group", type: "lookup", lookup: "groups", help: "Choose a group OR a departure." },
      { name: "departureId", col: "departure_id", label: "Whole departure", type: "lookup", lookup: "departures" },
      { name: "dayDate", col: "day_date", label: "Date", type: "date", required: true },
      { name: "startTime", col: "start_time", label: "Time", type: "time" },
      { name: "title", col: "title", label: "Activity", type: "text", required: true },
      { name: "location", col: "location", label: "Location", type: "text" },
      { name: "notes", col: "notes", label: "Notes", type: "text" },
    ],
    columns: [{ key: "dayDate", label: "Date", kind: "date" }, { key: "startTime", label: "Time" }, { key: "title", label: "Activity" }, { key: "location", label: "Location" }, { key: "scope", label: "Applies to" }],
  },
};

export const ENTITY_BY_SECTION: Record<string, EntityKey> = {
  packages: "packages", departures: "departures", hotels: "hotels", rooms: "rooms", transport: "transport", groups: "groups", itinerary: "itinerary",
};
