import type { Role } from "../generated/prisma/client";
export type Permission = "view" | "upload" | "review" | "editBom" | "edit" | "approve" | "manageUsers" | "viewAudit";
const matrix: Record<Role, Permission[]> = {
  VIEWER: ["view"],
  MERCHANDISER: ["view", "upload", "review", "editBom", "edit"],
  MANAGER: ["view", "upload", "review", "editBom", "edit", "approve", "viewAudit"],
  ADMIN: ["view", "upload", "review", "editBom", "edit", "approve", "viewAudit", "manageUsers"],
};
export const can = (role: Role, p: Permission) => matrix[role].includes(p);
