import { setContentCacheTtl } from "../../src/core/web/content-cache";

// La caché de contenido de la web queda apagada en las pruebas de integración: cada una lee la base tal cual
// quedó. Las pruebas de la propia caché la prenden con `setContentCacheTtl`.
setContentCacheTtl(0);
