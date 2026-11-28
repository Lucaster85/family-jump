-- Roles iniciales (docs/15, sección 8). Los de sistema no se borran ni cambian de nivel. Se buscan siempre por key.
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YVEKE7560F3RSA1W9R', 'admin', 'Admin (dueño)', 'Todo lo del negocio', 90, 1, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YW7KBVM9E6E0ZGFJTS', 'manager', 'Encargado', 'Opera, autoriza y ve los reportes del turno', 70, 1, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YWYVWBZBZ7VSVPWMWR', 'reception', 'Recepción', 'Reservas, check-in y cobro del salto', 30, 0, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YW0STG8T06ZS2VYPJB', 'content_editor', 'Editor de contenidos', 'Web y medios', 30, 0, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YWAZQ4M2CGA6G9E3SC', 'cashier', 'Caja de gastronomía', 'Cobro de mesas (entrega 2)', 30, 0, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YW6T60YH9Z7VGTENYG', 'waiter', 'Mozo', 'Mesas y pedidos (entrega 2)', 20, 0, NOW(3), NOW(3));
--> statement-breakpoint
INSERT INTO `roles` (`id`, `key`, `name`, `description`, `level`, `is_system`, `created_at`, `updated_at`) VALUES ('01M8J4W0YWEZP711AAHKCR6YW5', 'kitchen', 'Cocina y barra', 'Solo sus comandas (entrega 2)', 10, 0, NOW(3), NOW(3));
