import type { Role } from "../generated/prisma/client";
export type Permission = "view" | "upload" | "review" | "editBom" | "edit" | "approve" | "manageUsers" | "viewAudit";
/** GUEST is not stored in the database: it is how the password-free account is treated. Uploads and AI are capped (see guest-limits); no approvals, deletion or administration. */
export type AppRole = Role | "GUEST";
const matrix: Record<AppRole, Permission[]> = {
  GUEST: ["view", "upload", "review", "editBom", "edit"],
  VIEWER: ["view"],
  MERCHANDISER: ["view", "upload", "review", "editBom", "edit"],
  MANAGER: ["view", "upload", "review", "editBom", "edit", "approve", "viewAudit"],
  ADMIN: ["view", "upload", "review", "editBom", "edit", "approve", "viewAudit", "manageUsers"],
};
export const can = (role: AppRole, p: Permission) => matrix[role].includes(p);
