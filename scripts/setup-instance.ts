import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  GENERATED_SECRETS,
  REQUIRED_VARIABLES,
  checkVariables,
  ensureAppDatabaseUser,
  generateInstanceSecrets,
  runMigrations,
  seedInstance,
} from "../src/core/instance/setup";

// Alta de una instancia nueva. Lo corremos NOSOTROS apuntando a una base vacía; se puede correr más
// de una vez sin duplicar nada.
//
//   npm run instance:setup -- --location "Sede Centro" --business "Mi Negocio" --modules bookings,cms \
//        --app-user family_jump_app --app-password "<clave>" [--app-host "%"]
//
// Variables (de Railway o de un .env local): ver REQUIRED_VARIABLES. MIGRATION_DATABASE_URL es la
// conexión del usuario DUEÑO del esquema (con permiso para crear usuarios).
async function main() {
  const { values } = parseArgs({
    options: {
      location: { type: "string" },
      business: { type: "string" },
      modules: { type: "string", default: "" },
      "app-user": { type: "string" },
      "app-password": { type: "string" },
      "app-host": { type: "string", default: "%" },
      "skip-app-user": { type: "boolean", default: false },
    },
  });
  // Este script es el único lugar (junto con env.ts) que lee el entorno completo: es una herramienta nuestra.
  // eslint-disable-next-line no-restricted-syntax
  const env = process.env;

  // 1. Variables
  const { missing, secretsToGenerate } = checkVariables(env);
  if (missing.length > 0) {
    console.error(
      `Faltan variables: ${missing.join(", ")}.\nLas necesarias: ${REQUIRED_VARIABLES.join(", ")}.`,
    );
    process.exit(1);
  }
  if (!values.location) {
    console.error('Falta --location "Nombre de la sede".');
    process.exit(1);
  }

  // 2. Secretos propios de la instancia: se muestran UNA vez, para cargarlos en Railway. Nunca se escriben en el repositorio.
  if (secretsToGenerate.length > 0) {
    const secrets = generateInstanceSecrets(secretsToGenerate);
    console.log(
      "\nClaves propias de esta instancia (se muestran UNA sola vez; cargalas en Railway y guardalas en el gestor de contraseñas):\n",
    );
    for (const name of GENERATED_SECRETS)
      if (secrets[name]) console.log(`${name}=${secrets[name]}`);
    console.log("");
  } else {
    console.log("Las claves de sesión ya están definidas: no se generan de nuevo.");
  }

  // 3. Migraciones, con el usuario dueño del esquema
  await runMigrations(env.MIGRATION_DATABASE_URL!);
  console.log("Migraciones aplicadas.");

  // 4. Usuario de base de la app (D6)
  const owner = await mysql.createConnection({ uri: env.MIGRATION_DATABASE_URL!, timezone: "Z" });
  try {
    if (!values["skip-app-user"]) {
      if (!values["app-user"] || !values["app-password"]) {
        console.error(
          "Faltan --app-user y --app-password (o usá --skip-app-user si ya existe el usuario de la app).",
        );
        process.exit(1);
      }
      const database = new URL(env.MIGRATION_DATABASE_URL!).pathname.replace(/^\//, "");
      await ensureAppDatabaseUser(owner, {
        database,
        user: values["app-user"],
        password: values["app-password"],
        host: values["app-host"],
      });
      console.log(
        `Usuario de la app "${values["app-user"]}" listo (no puede modificar ni borrar las tablas de dinero y de auditoría).`,
      );
    }

    // 5. El superadmin NO lo crea este script: lo crea la app al arrancar, con SUPERADMIN_EMAIL y SUPERADMIN_PASSWORD.
    console.log(`El superadmin (${env.SUPERADMIN_EMAIL}) se crea al arrancar la app.`);

    // 6. Datos iniciales
    const modules = (values.modules ?? "")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
    const result = await seedInstance(drizzle(owner) as never, {
      locationName: values.location,
      businessName: values.business,
      modules,
    });
    console.log(
      result.locationCreated
        ? `Sede "${values.location}" creada.`
        : "Ya había una sede: no se creó otra.",
    );
    if (result.permissionsApplied.length > 0)
      console.log(`Permisos por defecto asignados: ${result.permissionsApplied.join(", ")}.`);
    console.log(`Módulos prendidos: ${modules.length ? modules.join(", ") : "ninguno"}.`);
  } finally {
    await owner.end();
  }
  console.log(
    "\nListo. Siguiente paso: desplegar la app y entrar con el superadmin (docs/operacion/alta-de-instancia.md).",
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
