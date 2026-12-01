-- El rol «Editor de contenidos» recibe los permisos de la web en las instalaciones que ya existen.
-- (Los permisos por defecto se asignan una sola vez por permiso, así que en una base ya en marcha no llegarían solos.)
-- INSERT IGNORE: si el cliente ya se los dio, no se duplican; si se los sacó antes de esta migración, vuelven a figurar.
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission`, `created_at`, `updated_at`) SELECT UPPER(CONCAT('01M8J4X0', SUBSTRING(REPLACE(UUID(), '-', ''), 1, 18))), `id`, 'web.manage', NOW(3), NOW(3) FROM `roles` WHERE `key` = 'content_editor';
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission`, `created_at`, `updated_at`) SELECT UPPER(CONCAT('01M8J4X0', SUBSTRING(REPLACE(UUID(), '-', ''), 1, 18))), `id`, 'media.manage', NOW(3), NOW(3) FROM `roles` WHERE `key` = 'content_editor';
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission`, `created_at`, `updated_at`) SELECT UPPER(CONCAT('01M8J4X0', SUBSTRING(REPLACE(UUID(), '-', ''), 1, 18))), `id`, 'faq.manage', NOW(3), NOW(3) FROM `roles` WHERE `key` = 'content_editor';
