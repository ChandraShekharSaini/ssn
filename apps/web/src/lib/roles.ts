import type { Role, User } from "../types/api";

/** Hierarchy, highest first: super admin > admin (brands) > manager (sub-brands) > receptionist. */
export const ROLES: Role[] = ["super_admin", "admin", "manager", "receptionist"];
export const ROLE_RANK: Record<Role, number> = { receptionist: 1, manager: 2, admin: 3, super_admin: 4 };
export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super admin", admin: "Admin", manager: "Manager", receptionist: "Receptionist",
};

export const atLeast = (user: Pick<User, "role"> | null | undefined, min: Role) =>
  !!user && ROLE_RANK[user.role] >= ROLE_RANK[min];

/** Roles this user may create: strictly below their own (a super admin may also add super admins). */
export const creatableRoles = (user: Pick<User, "role">): Role[] =>
  user.role === "super_admin" ? ROLES : ROLES.filter((r) => ROLE_RANK[r] < ROLE_RANK[user.role]);
