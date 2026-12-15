export type PortalRoleName = "pilgrim" | "admin" | "staff";

export const portalHome = (role: PortalRoleName) =>
  role === "admin" ? "/admin/dashboard" : role === "staff" ? "/staff/dashboard" : "/pilgrim/overview";
