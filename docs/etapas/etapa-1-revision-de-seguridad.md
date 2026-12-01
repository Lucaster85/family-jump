# Etapa 1: revisión de seguridad (cierre, W10)

> Hecha el 2026-12-01 sobre todo el código nuevo de la etapa 1 (web pública y gestor de contenidos), con el foco de `14`, sección 7 y de `08`, sección 4: texto enriquecido, enlaces, subidas, videos, vista previa, formulario de consulta, límites de pedidos, caché y permisos. Se leyó el código y se probaron los puntos dudosos con pruebas automáticas. El comando `/security-review` sigue sin poder correrse (el repositorio no tiene `origin`); se hizo a mano.

## Hallazgos corregidos (cada uno deja su prueba)

| # | Hallazgo | Riesgo | Corrección y prueba |
|---|---|---|---|
| S1 | Un link `https://usuario:clave@sitio.com` pasaba la validación de enlaces | Disfrazar a dónde lleva un botón, banner o entrada del menú (`https://tu-sitio.com@otro.com`) | `safeLink` rechaza direcciones con usuario o contraseña. `src/core/web/links.test.ts` |
| S2 | La ruta pública `/[slug]` buscaba en la base (y guardaba en la caché) cualquier dirección que llegara | Llenar la memoria de la caché y gastar consultas pidiendo direcciones inventadas | Una dirección que no puede ser de una página (mayúsculas, puntos, barras, muy larga, reservada) se descarta antes de buscar ni guardar. `tests/integration/seo-cache.test.ts` |
| S3 | Las pantallas de administración de la web dependían de que cada una recordara llamar a `requirePermission` | Una pantalla nueva sin permiso | Prueba estructural: toda pantalla de `src/app/admin/web` (y la vista previa) exige el permiso. `tests/structure/security.test.ts` |
| S4 | El único uso permitido de `dangerouslySetInnerHTML` no estaba vigilado | Que un bloque nuevo dibuje HTML de una persona | Prueba estructural con la lista cerrada de archivos que lo usan (datos propios: JSON-LD, SVG del QR, estilo de marca) |
| S5 | Una prueba de punta a punta sobre el puerto 3100 reutilizaba un servidor de desarrollo viejo y usaba las claves reales del `.env` | Que una prueba suba archivos al almacenamiento real | La configuración de las pruebas vacía los servicios externos y el puerto se puede cambiar (`E2E_PORT`) |

## Revisado y sin hallazgos

- **Texto enriquecido.** Es Markdown acotado, nunca HTML: solo párrafos, negrita, cursiva, listas, saltos y links; las imágenes y los títulos de Markdown se muestran como texto; los links peligrosos se descartan al dibujar **y** se rechazan al guardar. Probado con `<script>`, `onerror`, `javascript:` y `data:`.
- **Enlaces.** Todo destino que escribe una persona (botón de la portada, tarjetas, eventos, banners, menú, botón de reserva) pasa por `safeLink`: dirección interna, `https:`, `mailto:` o `tel:`; nada de `javascript:`, `data:`, `//otro.sitio`, `http:` ni barras invertidas.
- **Videos.** Solo YouTube o Vimeo, **por identificador**; se rechazan el HTML, los `iframe` y cualquier otra dirección. La dirección de incrustación la arma el sistema; el `iframe` va con `sandbox`; la política de contenido limita `frame-src` a YouTube sin cookies, Vimeo y el desafío de Turnstile.
- **Subidas.** Tipo validado por contenido (se rechazan SVG, GIF, PDF y disfraces), 10 MB, límite de píxeles, metadatos (ubicación) descartados, claves generadas por el sistema, nunca el nombre subido. El borrado de archivos ocurre después de confirmar la base. Un medio en uso (borrador, publicado, banner o imagen para compartir) no se borra.
- **Vista previa.** Solo con sesión y permiso; sin ellos, la dirección no existe (404 igual que si no existiera la página); `noindex`; la versión del historial tiene que ser de esa página.
- **Formulario de consulta.** Límite por IP (5 por hora), campo trampa, Turnstile validado **en el servidor** con la clave secreta (un fallo o un tiempo agotado cuenta como no válido), sin servicio configurado el formulario no existe, no se guarda la IP, el mensaje se muestra siempre como texto, sin email que pueda inyectarse. La clave secreta es una variable de entorno; la pública, de la plataforma.
- **Autorización.** Toda acción nueva es `defineAction` (lo verifica la prueba estructural) con `web.manage`, `media.manage` o `faq.manage`; ninguno admite PIN (D4); todos exigen el módulo `cms`. La única acción pública es la consulta, con su límite. El rol «Editor de contenidos» recibe solo esos tres y no ve personal, roles, dispositivos, auditoría ni configuración (probado entrando con uno).
- **Datos estructurados.** El JSON-LD y el de las preguntas frecuentes escapan el `<`: un nombre con `</script>` no puede cerrar la etiqueta.
- **Caché.** Es por proceso y solo de contenido público (nunca de datos de sesión ni de personas); no guarda errores ni lo que se leía mientras alguien la vació; tiene tope de entradas y de tiempo.
- **robots y sitemap.** Solo producción se indexa; el sistema interno, `/api`, las cuentas y la vista previa quedan afuera; el sitemap lista solo lo publicado.
- **Historial.** Una versión publicada nunca se edita ni se borra; restaurar crea un borrador, no toca la web.

## Riesgos aceptados o pendientes (a confirmar con el usuario)

1. **Secretos en el historial de git.** Durante la etapa se descubrió que `.env.example` tenía claves reales de R2, un token de Cloudflare y credenciales del superadmin dentro de commits locales (por un `git add -A`). Se reescribió el historial para sacarlas y se dejó el archivo con valores vacíos, pero **las claves hay que rotarlas igual** (aparecieron en conversaciones) y borrar el respaldo `family-jump-historial-original.bundle`. Desde entonces los commits usan rutas explícitas y se revisa el archivo antes de cada uno.
2. **Turnstile sin probar en un navegador real.** El servidor está probado con un doble de prueba; el widget (carga del script con `strict-dynamic` y `frame-src` del desafío) no, porque falta la cuenta. Hay que mirarlo con las claves reales antes de ofrecer el formulario.
3. **Subida real a R2 y recorte en el navegador** sin prueba automática (la subida está probada con almacenamiento falso; el recorte, hasta generar el archivo). Revisar a mano la primera vez.
4. **«Páginas de la web» da acceso a «Consultas»**, que tienen datos de contacto de visitantes; el editor de contenidos las ve. Si se quiere separar, hace falta un permiso propio.
5. **Las consultas se acumulan.** No hay vencimiento automático: se borran a mano (la ayuda lo recomienda). Definir un plazo de conservación con el abogado cuando se confirme el pie legal (`14`, sección 11).
6. **Caché por proceso.** Con más de una instancia del servidor, otra instancia puede mostrar lo anterior hasta 30 segundos tras un cambio.
7. **Dos editores a la vez** sobre la misma página: gana el último que guarda (no hay aviso de conflicto).
8. **Un solo campo trampa y un límite por IP** protegen el formulario de consulta además de Turnstile: detrás de una misma red (por ejemplo, el WiFi del local) 5 consultas por hora son el tope para todos.
