-- Las cuatro unidades de negocio iniciales (plan de la etapa 3, R4), con identificador fijo
-- (src/core/catalog/fixed-ids.ts). El local las renombra, las ordena, las archiva y suma otras desde
-- Catálogo → Categorías; el código no depende de ninguna.
INSERT INTO `business_units` (`id`, `name`, `position`, `created_at`, `updated_at`) VALUES ('01M93MMHTAHKT4XHHPZK647ESK', 'Salto', 1, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `business_units` (`id`, `name`, `position`, `created_at`, `updated_at`) VALUES ('01M93MMHTAQYEJW4F4WD086A42', 'Tienda', 2, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `business_units` (`id`, `name`, `position`, `created_at`, `updated_at`) VALUES ('01M93MMHTAA11S4Q1A7QHHBKFP', 'Eventos', 3, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `business_units` (`id`, `name`, `position`, `created_at`, `updated_at`) VALUES ('01M93MMHTA9Z3JA4JJQ4337Y2K', 'Gastronomía', 4, NOW(3), NOW(3));
