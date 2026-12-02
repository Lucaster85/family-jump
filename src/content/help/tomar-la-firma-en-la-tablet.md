# Tomar la firma en la tablet

Antes de saltar, el adulto responsable firma el **deslinde de responsabilidad** por los chicos (y por sí mismo, si salta). En el local se firma en la **tablet de recepción**.

Hace falta:

- Estar en un **puesto del local** (la tablet enrolada), **operando con tu PIN**.
- El permiso **Tomar firmas** (recepción, encargado y admin lo tienen).
- Que el admin haya **publicado** el deslinde en **Legales → Textos legales**.

## Paso a paso

1. Abrí la **ficha** del cliente (**Clientes**, buscalo por documento, teléfono o nombre).
2. En **Consentimientos**, tocá **Firmar en esta tablet**.
3. Elegí **a quién cubre** la firma. Vienen marcados los que **no** tienen la firma al día.
4. Tocá **Continuar**. La tablet **cierra tu sesión** y queda en una pantalla de firma **sin menú**: desde ahí no se puede entrar al sistema.
5. Pasale la tablet al responsable. Lee el texto, marca **Leí y acepto**, firma con el dedo en el recuadro y toca **Firmar**. Si a su ficha le falta el documento, se lo pide una sola vez.
6. Al terminar aparece **¡Listo, gracias!**. Tocá **Volver al puesto** e ingresá tu PIN para seguir.

Si el responsable se arrepiente, **Cancelar** deja la firma sin hacer. La firma habilitada **vence a los 15 minutos** y sirve **una sola vez**: si pasa el tiempo, empezá de nuevo desde la ficha.

## Después de firmar

- La firma aparece en la ficha, en **Consentimientos**, con la fecha, la versión del texto y a quiénes cubre.
- En un minuto se genera el **PDF** con el texto firmado, la firma, la fecha y una **huella** que permite comprobar que nada cambió después. **Ver PDF** lo abre.
- Si hay servicio de email y el cliente tiene email, le llega una **copia del PDF**. Si no, el PDF queda siempre disponible en su ficha y en su cuenta de la web.

<!-- ref: src/core/consents/tablet-pass.ts, src/core/consents/tablet.ts, src/core/consents/signatures.ts, src/core/consents/pdf.ts, src/core/consents/jobs.ts, src/modules/consents/actions/signature-actions.ts, src/modules/consents/components/consents-section.tsx, src/modules/consents/components/tablet-signing.tsx, src/app/firma/page.tsx -->
