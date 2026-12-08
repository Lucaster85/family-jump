# Ayuda: preguntas frecuentes en la web y centro de ayuda del sistema interno

> Pedido por el usuario el 2026-11-14. Las secciones 1, 2.1, 2.2 y 3.1 son **decididas o confirmadas por el usuario**; lo marcado como propuesta es **de Claude, a confirmar**.

## 1. Lo decidido por el usuario

1. La **web pública** tiene una sección de ayuda que explica **cómo se hace cada paso**. Tiene que ser, de verdad, una sección de **preguntas frecuentes**.
2. El **administrador** (sistema interno) tiene su propia sección de ayuda, **tal cual como en conmomet**.
3. **Regla de desarrollo:** cada funcionalidad **agrega o actualiza** su tema en la ayuda, en el mismo cambio que el código.
4. Las **preguntas frecuentes tienen dos fuentes**: las de cómo funciona el sistema, que mantenemos nosotros, y las del local, que el local edita. El local puede **ordenar las preguntas de las dos fuentes** y **ocultar** las nuestras que no le sirvan (sección 3.1).
5. La **ayuda del sistema interno no se filtra: todos ven todo** (sección 2.2).

## 2. Ayuda del sistema interno

### 2.1. Cómo lo hace conmomet (se replica)

- Un **Centro de Ayuda** como último ítem del menú, que documenta en lenguaje simple, para el usuario final, el flujo correcto de cada operación importante.
- El contenido vive **en el código**: un archivo de texto (Markdown) por tema, más un **índice** con identificador, categoría, título y **palabras clave** para el buscador. Las categorías son las mismas que los grupos del menú.
- Cada tema termina con una referencia a los archivos de código que implementan ese flujo, para saber qué tema tocar cuando cambia el código.
- **Regla obligatoria:** un cambio de comportamiento en un flujo ya documentado se refleja en su tema **en el mismo cambio**; un flujo nuevo suma un tema nuevo al índice.

Que el contenido viva en el código encaja con Family Jump: es el mismo para todos los clientes y se actualiza con cada despliegue, sin tocar la base de cada instalación.

### 2.2. Quién ve qué (decidido por el usuario, 2026-11-14)

**Sin filtro: todos ven todo.** Cualquier persona del personal ve todos los temas de la ayuda, sea cual sea su rol o sus permisos, igual que en conmomet. La ayuda explica cómo se usa el sistema y no muestra datos, así que no hay nada que proteger. Los temas no declaran módulo ni permiso.

**Botón de ayuda en cada pantalla** (confirmado el 2026-11-14): cada pantalla del sistema interno tiene un botón que abre directamente su tema, además del centro con buscador. Cada tema declara a qué pantallas corresponde.

### 2.2.b. Qué se suma en Family Jump (propuesta de Claude, a confirmar)

1. **Una prueba automática valida el índice:** que cada tema tenga su archivo, que los archivos de código a los que apunta sigan existiendo y que las pantallas que declara existan. No puede saber si el texto quedó viejo, pero sí detecta temas rotos.
2. **Sin nombres de un cliente en los textos:** la ayuda es igual para todas las instalaciones. Donde haga falta, usa el nombre del negocio de la configuración.
3. **Celular primero**, como todo el sistema, y pasos cortos con el nombre exacto de cada botón y de cada menú.

### 2.3. Cómo se escribe un tema

- Para quien usa el sistema, no para quien lo programa: qué es, cuándo se usa, pasos numerados, qué pasa después y errores frecuentes.
- Las reglas de negocio se explican con un ejemplo ("un turno de las 15:00 termina 15:50").
- Un tema por tarea ("Cargar una reserva en recepción"), no por pantalla ni por tabla.

## 3. Ayuda de la web pública: preguntas frecuentes

Una página **"Ayuda"** o **"Preguntas frecuentes"** en la web, con buscador y preguntas agrupadas por sección, pensada para el celular.

**Contenido mínimo** (cómo se hace cada paso):

| Sección | Preguntas |
|---|---|
| Cuenta | Cómo entrar con Google o crear un usuario; ya era cliente, cómo recupero mis datos y los de mis hijos (vínculo por DNI) |
| Reservar | Cómo reservar paso a paso; cuánto tiempo tengo para pagar; cómo sumar medias; cómo reservar para varios chicos |
| Pagar | Medios de pago; seña y saldo; cómo pido factura A; dónde veo mi comprobante |
| Consentimiento | Qué es, quién lo firma, cómo se firma desde el celular, cada cuánto hay que volver a firmarlo |
| El día de la visita | Cuánto antes llegar; qué mostrar en recepción; cómo retiro las medias que pagué |
| Cambios | Cómo reprogramar o cancelar y qué se devuelve |
| Cumpleaños y grupos | Cómo reservar un cumpleaños; cómo confirman los invitados; contingentes |
| Gift cards | Cómo comprar una, cómo regalarla y cómo usarla |

### 3.1. De dónde sale el contenido (decidido por el usuario, 2026-11-14)

Hay **dos fuentes**, porque un cambio en el sistema puede dejar vieja una pregunta y no se puede depender de corregirla a mano en cada instalación:

| Fuente | Ejemplo | Quién la mantiene | Dónde vive |
|---|---|---|---|
| **Cómo funciona el sistema** | "¿Cómo firmo el consentimiento?" | Nosotros, junto con el código | En el código, igual para todos los clientes; se actualiza sola con cada versión |
| **Preguntas del local** | "¿Puedo llevar torta al cumpleaños?" | El local | En la base, editables desde una pantalla simple |

- La página muestra las dos fuentes **juntas**, sin distinguirlas.
- **El local define el orden de visualización de todas**, las nuestras y las suyas, mezcladas como quiera (decidido).
- El local **no edita el texto** de las nuestras; así nunca quedan desactualizadas.
- El local puede **ocultar** una pregunta nuestra que no le sirva (confirmado).

Precisiones de Claude (a confirmar):

- Las preguntas nuestras **leen los valores de la configuración** (minutos para pagar, anticipación de llegada, duración del turno), así nunca dicen algo distinto de lo que hace el sistema.
- Las preguntas nuestras de un módulo apagado no aparecen.
- Una pregunta nuestra nueva aparece **al final de su sección** hasta que el local la reubique.
- El local también ordena las **secciones**.
- En la base se guarda, por cada pregunta, su sección, su orden y si está visible; el texto solo se guarda para las del local (`faq_items`, ver `09`, sección 10).
- Las respuestas del local admiten el mismo texto enriquecido acotado y saneado que el resto de la web (`14`, sección 7).

### 3.2. Otras notas

- La página y su pantalla de edición existen **antes que el gestor de contenidos**: salen junto con las reservas.
- Cada paso de la reserva puede tener un enlace "¿Dudas?" a su pregunta.
- La página lleva datos estructurados de preguntas frecuentes, para los buscadores.
- El bloque de preguntas frecuentes del gestor de contenidos (`08`) lee estas mismas preguntas, para mostrar una sección en otra página (por ejemplo, las de cumpleaños en la página de cumpleaños) sin cargarlas dos veces.

### 3.3. Preguntas anotadas por los pasos de ejecución (para la tarea 1.9)

Cada paso que cambia algo que hace el cliente anota acá su pregunta. Se cargan cuando exista la página de preguntas frecuentes.

- **Cargadas (tarea 1.9, 2026-11-30):** las dos de P9, como preguntas nuestras en `src/content/faq/index.ts` ("¿Cómo entro con Google?" y "¿Cómo creo un usuario con mi email?", esta última solo si hay ingreso con email). Cada paso nuevo que cambia algo del cliente agrega ahí su pregunta.
- **Cargadas en la etapa 2 (2026-12-02):** sección **Cuenta**: "¿Qué datos me piden y para qué?", "¿Cómo agrego a mis hijos?", "Ya era cliente: ¿cómo recupero mis datos y los de mis hijos?" y "¿Cómo dejo de recibir promociones?"; sección **Consentimiento** (módulo de consentimientos): "¿Qué es el consentimiento y quién lo firma?", "¿Cómo lo firmo desde el celular?", "¿Cada cuánto hay que volver a firmarlo?" (con el marcador `{{consentValidity}}`, que sale de la vigencia del deslinde) y "¿Dónde veo lo que firmé?".
- **Cargadas en la etapa 3 (2026-12-05):** sección nueva **Precios y promociones** (sin módulo): "¿Los precios incluyen IVA?" y "¿Cómo se aplican las promociones?".
- **Cargadas en la etapa 4 (2026-12-08), módulo `bookings`:** secciones **Reservar** ("¿Cómo reservo?", "¿Cuánto tiempo tengo para pagar?", "¿Cómo sumo medias?", "¿Tengo que decir quién salta?", "¿Puedo reservar para muchos chicos?"), **El día de la visita** (cuánto antes llegar, qué mostrar en recepción y cómo retirar las medias) y **Cambios** ("¿Cómo cambio el día o la hora?", "¿Puedo cancelar?"). Lo que depende de la configuración usa `{{holdMinutes}}`, `{{arrivalMinutes}}`, `{{reprogramHours}}` y `{{webMaxPersons}}`.
- **P9 (ingreso de clientes), ya cargadas:** "¿Cómo entro con Google?" (un toque en «Continuar con Google»; si ya tenías una cuenta con ese email, es la misma cuenta) y "¿Cómo creo un usuario?" (nombre, email y contraseña de al menos 10 caracteres; te llega un código de 6 dígitos al email, que vale 10 minutos; hasta verificarlo la cuenta no accede a nada). Sin servicio de email contratado, en producción solo se ofrece Google.

## 4. La regla, en la definición de terminado

Una tarea no está terminada si cambió algo que ve una persona y la ayuda no lo refleja (ver `10`, sección 1.b):

- Cambia o agrega un flujo del **sistema interno** → agrega o actualiza su tema.
- Cambia o agrega un paso que hace el **cliente en la web** → agrega o actualiza su pregunta en el código; llega sola a todas las instalaciones.
- La revisión de cada tarea incluye leer el tema como si fuera el usuario.

## 5. En el plan

- Tarea **0.17**: centro de ayuda del sistema interno (base, índice, buscador, botón de ayuda en cada pantalla, prueba del índice). Tamaño S.
- Tarea **1.9**: página pública de preguntas frecuentes con sus dos fuentes, y pantalla simple para cargar las del local y ordenar todas. Tamaño M. Va temprano, con el tema de la web.
- El texto de cada tema o pregunta se escribe **dentro de la tarea** de cada funcionalidad. No suma tareas, pero sí algo de tiempo a cada una; se mide en la calibración de la etapa 0.

## 6. A confirmar

No queda ninguna decisión abierta. Las precisiones marcadas como propuesta en las secciones 2.2.b y 3.1 son detalles que se ajustan al planificar las tareas 0.17 y 1.9.
