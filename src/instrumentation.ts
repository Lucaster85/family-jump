// Se ejecuta una vez al arrancar el servidor `web` (después de aplicar las migraciones).
// `NEXT_RUNTIME` es una variable del propio framework, no de la instalación, por eso se lee acá.
/* eslint-disable no-restricted-syntax */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getDb } = await import("@/core/db/client");
  const { ensureSuperadmin } = await import("@/core/auth");
  const { getEnv } = await import("@/core/env");

  try {
    const result = await ensureSuperadmin(getDb(), getEnv());
    if (result.status === "created")
      console.log("Superadmin creado a partir de las variables de entorno.");
    if (result.status === "email-taken") {
      console.error(
        "SUPERADMIN_EMAIL ya tiene una cuenta que no es superadmin: no se la convierte. Usá otro email.",
      );
    }
    if (result.status === "weak-password") {
      console.error(
        "SUPERADMIN_PASSWORD es demasiado corta (mínimo 10 caracteres): no se creó el superadmin.",
      );
    }
    // Después de migrar: asigna una sola vez los permisos por defecto de cada permiso nuevo del catálogo.
    const { applyPermissionDefaults } = await import("@/core/staff");
    const applied = await applyPermissionDefaults(getDb());
    if (applied.length > 0) console.log(`Permisos por defecto asignados: ${applied.join(", ")}.`);
  } catch (error) {
    console.error(
      "No se pudo verificar el superadmin:",
      error instanceof Error ? error.message : error,
    );
  }
}
