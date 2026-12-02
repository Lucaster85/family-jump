# Textos legales y versiones

En **Legales → Textos legales** están los textos que el sistema pide a los clientes:

- **Deslinde de responsabilidad para saltar:** lo **firma** el adulto por los chicos que saltan (y por sí mismo si salta).
- **Deslinde para grupos y contingentes:** lo firma el responsable de un grupo. Solo aparece con el módulo **Grupos y contingentes**.
- **Términos y condiciones** y **Política de privacidad** de la web: se **aceptan** al crear la cuenta y se ven en la web, en **/terminos** y **/privacidad** (con un enlace en el pie).

Necesitás el permiso **Editar textos legales** (y **Publicar textos legales** para publicar). Se hace con tu usuario y contraseña, no desde un puesto con PIN.

## Editar y publicar

1. Entrá al texto y, en **Texto**, escribí o cambiá el contenido. Podés usar negrita, cursiva, listas y links; un título se escribe como un párrafo en negrita. No se acepta código HTML.
2. Tocá **Guardar borrador**. Mirá la **vista previa** abajo.
3. Tocá **Publicar** y elegí el tipo de cambio:
   - **Cambio importante: todos tienen que volver a firmar.** Desde ese momento, a quien firmó una versión anterior se le pide firmar de nuevo.
   - **Corrección menor: las firmas anteriores siguen valiendo.** Por ejemplo, un error de tipeo.
4. Si querés, escribí **qué cambió**: queda en el historial.

Con un **cambio importante** del deslinde, a cada cliente con cuenta se le muestra en **Mi cuenta** el aviso **Falta firmar el consentimiento**, con el botón para firmarlo desde el celular. Si hay servicio de email, además le llega un email a quien había firmado la versión anterior.

La **primera versión** siempre se pide a todos. Hasta que no publiques, el texto no se le pide a nadie y no aparece en la web.

Mientras hay un borrador sin publicar, la web y las firmas siguen usando la versión vigente. **Volver al texto publicado** descarta los cambios del borrador.

## Versiones

En **Versiones** está todo lo que se publicó: número, fecha, si exigió volver a firmar y qué cambió. Una versión publicada **no se edita ni se borra**: cada firma queda atada a la versión exacta que se firmó.

## Ajustes

- **Nombre:** cómo se llama el texto en la web y en el PDF de la firma.
- **La firma vence** y **días que vale la firma** (solo en los que se firman): por ejemplo, 365 para que se firme una vez por año. Cambiar la vigencia **no cambia** las firmas ya hechas: cada una vence según lo que valía cuando se firmó.

<!-- ref: src/core/consents/legal.ts, src/core/consents/kinds.ts, src/modules/consents/actions/legal-actions.ts, src/modules/consents/components/legal-editor.tsx, src/app/admin/legales/page.tsx, src/app/admin/legales/[id]/page.tsx, src/app/(public)/terminos/page.tsx, src/app/(public)/privacidad/page.tsx, src/core/consents/jobs.ts -->
