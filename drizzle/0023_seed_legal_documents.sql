-- Los cuatro textos legales fijos (plan de la etapa 2, K6). Se buscan siempre por `kind`. El local
-- edita nombre, texto y vigencia desde Textos legales; no se crean tipos nuevos.
INSERT INTO `legal_documents` (`id`, `kind`, `name`, `requires_signature`, `validity_days`, `created_at`, `updated_at`) VALUES ('01M8T0T300PVZQ0E55CVRQHRZ2', 'jump_waiver', 'Deslinde de responsabilidad para saltar', 1, 365, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `legal_documents` (`id`, `kind`, `name`, `requires_signature`, `validity_days`, `created_at`, `updated_at`) VALUES ('01M8T0T300TGK7KDAC0CJ9TP2M', 'group_waiver', 'Deslinde para grupos y contingentes', 1, NULL, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `legal_documents` (`id`, `kind`, `name`, `requires_signature`, `validity_days`, `created_at`, `updated_at`) VALUES ('01M8T0T300VXS39Z1YHA6163FV', 'web_terms', 'Términos y condiciones de la web', 0, NULL, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `legal_documents` (`id`, `kind`, `name`, `requires_signature`, `validity_days`, `created_at`, `updated_at`) VALUES ('01M8T0T300FNMV4SZH5GY237HF', 'privacy', 'Política de privacidad', 0, NULL, NOW(3), NOW(3));
