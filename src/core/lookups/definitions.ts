// Los lookups se definen acá, con `defineLookup`, a medida que existen sus tablas.
// Importar este archivo los registra. Etapa 0: locations y holidays (P13); roles y staff-members (P14).
import { and, asc, eq, inArray, isNull, like, lt, or } from "drizzle-orm";
import { availableProductTypes } from "../catalog/products";
import {
  holidays,
  locations,
  organizations,
  products,
  roles,
  staffMemberLocations,
  staffMembers,
  zones,
} from "../db/schema";
import { loadActorFacts } from "../staff/actor";
import { defineLookup } from "./lookups";

/** Sedes activas. Solo identificador, nombre y si está activa. */
defineLookup({
  key: "locations",
  fields: ["id", "name", "active"],
  query: async ({ db, q, limit }) => {
    const rows = await db
      .select({ id: locations.id, name: locations.name })
      .from(locations)
      .where(
        and(
          eq(locations.isActive, true),
          isNull(locations.archivedAt),
          q ? like(locations.name, `%${q}%`) : undefined,
        ),
      )
      .orderBy(asc(locations.name))
      .limit(limit);
    return rows.map((row) => ({ ...row, active: true }));
  },
});

/** Feriados cargados: identificador, nombre y la fecha como código. */
defineLookup({
  key: "holidays",
  fields: ["id", "name", "code"],
  query: async ({ db, q, limit }) => {
    const rows = await db
      .select({ id: holidays.id, name: holidays.name, date: holidays.date })
      .from(holidays)
      .where(q ? like(holidays.name, `%${q}%`) : undefined)
      .orderBy(asc(holidays.date))
      .limit(limit);
    return rows.map((row) => ({ id: row.id, name: row.name, code: row.date }));
  },
});

/**
 * Roles que quien consulta puede ASIGNAR: solo los de nivel menor al suyo (el superadmin vale 100).
 * Devuelve identificador, nombre y nivel.
 */
defineLookup({
  key: "roles",
  fields: ["id", "name", "level"],
  query: async ({ db, session, q, limit }) => {
    const actor = await loadActorFacts(db, {
      staffMemberId: session.isSuperadmin ? null : session.staffMemberId,
    });
    return db
      .select({ id: roles.id, name: roles.name, level: roles.level })
      .from(roles)
      .where(
        and(
          isNull(roles.archivedAt),
          lt(roles.level, actor.level),
          q ? like(roles.name, `%${q}%`) : undefined,
        ),
      )
      .orderBy(asc(roles.level), asc(roles.name))
      .limit(limit);
  },
});

/**
 * Personas activas de las sedes de quien consulta (el superadmin ve todas). Solo identificador y
 * nombre: nunca email, teléfono ni PIN.
 */
defineLookup({
  key: "staff-members",
  fields: ["id", "name", "active"],
  query: async ({ db, session, q, limit }) => {
    const search = q
      ? or(like(staffMembers.firstName, `%${q}%`), like(staffMembers.lastName, `%${q}%`))
      : undefined;
    const base = db
      .selectDistinct({
        id: staffMembers.id,
        first: staffMembers.firstName,
        last: staffMembers.lastName,
      })
      .from(staffMembers);
    const rows = session.isSuperadmin
      ? await base
          .where(and(eq(staffMembers.isActive, true), isNull(staffMembers.archivedAt), search))
          .orderBy(asc(staffMembers.lastName))
          .limit(limit)
      : await base
          .innerJoin(staffMemberLocations, eq(staffMemberLocations.staffMemberId, staffMembers.id))
          .where(
            and(
              eq(staffMembers.isActive, true),
              isNull(staffMembers.archivedAt),
              inArray(
                staffMemberLocations.locationId,
                session.locationIds.length ? [...session.locationIds] : ["-"],
              ),
              search,
            ),
          )
          .orderBy(asc(staffMembers.lastName))
          .limit(limit);
    return rows.map((row) => ({ id: row.id, name: `${row.first} ${row.last}`, active: true }));
  },
});

/** Instituciones vigentes (módulo "Grupos y contingentes"). Solo identificador y nombre: sin contacto ni CUIT. */
defineLookup({
  key: "organizations",
  module: "groups",
  fields: ["id", "name"],
  query: async ({ db, q, limit }) =>
    db
      .select({ id: organizations.id, name: organizations.name })
      .from(organizations)
      .where(
        and(isNull(organizations.archivedAt), q ? like(organizations.name, `%${q}%`) : undefined),
      )
      .orderBy(asc(organizations.name))
      .limit(limit),
});

/**
 * Productos no archivados (etapa 3, R23): identificador, nombre y el tipo como código. **Nunca precios**.
 * Solo los tipos que existen con los módulos prendidos. Busca por nombre o por código interno.
 */
defineLookup({
  key: "products",
  fields: ["id", "name", "code"],
  query: async ({ db, q, limit, isModuleEnabled }) => {
    const types = await availableProductTypes(isModuleEnabled);
    if (types.length === 0) return [];
    const rows = await db
      .select({ id: products.id, name: products.name, type: products.type })
      .from(products)
      .where(
        and(
          isNull(products.archivedAt),
          inArray(products.type, types),
          q ? or(like(products.name, `%${q}%`), like(products.sku, `${q}%`)) : undefined,
        ),
      )
      .orderBy(asc(products.name))
      .limit(limit);
    return rows.map((row) => ({ id: row.id, name: row.name, code: row.type }));
  },
});

/**
 * Zonas no archivadas (módulo `bookings`, etapa 4, RS1): identificador y nombre. Nunca capacidad ni
 * ocupación.
 */
defineLookup({
  key: "zones",
  module: "bookings",
  fields: ["id", "name"],
  query: async ({ db, q, limit }) =>
    db
      .select({ id: zones.id, name: zones.name })
      .from(zones)
      .where(and(isNull(zones.archivedAt), q ? like(zones.name, `%${q}%`) : undefined))
      .orderBy(asc(zones.position), asc(zones.name))
      .limit(limit),
});
