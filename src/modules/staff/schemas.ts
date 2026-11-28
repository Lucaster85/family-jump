import { z } from "zod";
import { PERMISSIONS, isPermissionKey } from "@/core/auth/permissions";

export const id = z.string().length(26);
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((value) => value || null);

export const permissionKey = z.string().refine(isPermissionKey, "Ese permiso no existe");

export const permissionAssignment = z.object({
  permission: permissionKey,
  /** Tope, solo para los permisos que llevan valor. */
  value: z.number().min(0).max(9_999_999_999).nullable().optional(),
});

export const createStaffInput = z.object({
  firstName: text(80).min(1, "Falta el nombre"),
  lastName: text(80).min(1, "Falta el apellido"),
  email: z
    .union([z.literal(""), z.email().max(190)])
    .optional()
    .transform((value) => (value ? value.toLowerCase() : null)),
  phone: optionalText(40),
  roleId: id,
  locationIds: z.array(id).max(50).default([]),
});

export const updateStaffInput = z.object({
  id,
  firstName: text(80).min(1, "Falta el nombre"),
  lastName: text(80).min(1, "Falta el apellido"),
  email: z
    .union([z.literal(""), z.email().max(190)])
    .optional()
    .transform((value) => (value ? value.toLowerCase() : null)),
  phone: optionalText(40),
  roleId: id,
  locationIds: z.array(id).max(50),
});

export const grantInput = z.object({
  staffMemberId: id,
  permission: permissionKey,
  value: z.number().min(0).max(9_999_999_999).nullable().optional(),
  reason: text(255).min(3, "Contá el motivo"),
});

export const roleInput = z.object({
  name: text(80).min(1, "Falta el nombre"),
  description: optionalText(500),
  level: z.number().int(),
  permissions: z.array(permissionAssignment).max(Object.keys(PERMISSIONS).length),
});

export const createRoleInput = roleInput.extend({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/, "Usá letras minúsculas, números y guiones bajos"),
});

export const updateRoleInput = roleInput.extend({ id });
