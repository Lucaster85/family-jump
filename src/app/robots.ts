import type { MetadataRoute } from "next";
import { getEnv } from "@/core/env";
import { robotsRules } from "@/core/web";
import { siteOrigin } from "@/modules/web/seo";

// Depende del ambiente de la instalación: se arma al servir, nunca al construir.
export const dynamic = "force-dynamic";

/** `robots.txt`: en producción se indexa lo público y no el sistema interno; en cualquier otro ambiente, nada. */
export default function robots(): MetadataRoute.Robots {
  const rules = robotsRules(getEnv().APP_ENV);
  return {
    rules: [
      {
        userAgent: "*",
        ...(rules.allow.length ? { allow: rules.allow } : {}),
        disallow: rules.disallow,
      },
    ],
    ...(rules.indexable ? { sitemap: `${siteOrigin()}/sitemap.xml` } : {}),
  };
}
