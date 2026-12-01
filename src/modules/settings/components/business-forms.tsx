"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, SwitchField, TextField, useToast } from "@/ui";
import { readableOn } from "@/ui/theme";
import {
  saveBrandColorsAction,
  saveContactAction,
  saveIdentityAction,
  saveSocialAction,
  saveWebAction,
  uploadLogoAction,
} from "../actions/settings-actions";

interface Props {
  identity: { name: string };
  brand: { primary: string; secondary: string; logoUrl: string | null };
  contact: { phone: string; whatsapp: string; email: string; address: string };
  social: { instagram: string; facebook: string; tiktok: string };
  web: { bookingUrl: string; whatsappFloating: boolean; footerNote: string };
  logoUploadAvailable: boolean;
}

type Result = { ok: boolean; message?: string };

/** Datos y marca del negocio: nombre, logo, colores (con vista previa antes de guardar), contacto y redes. */
export function BusinessForms({
  identity,
  brand,
  contact,
  social,
  web,
  logoUploadAvailable,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [name, setName] = React.useState(identity.name);
  const [primary, setPrimary] = React.useState(brand.primary);
  const [secondary, setSecondary] = React.useState(brand.secondary);
  const [contactForm, setContact] = React.useState(contact);
  const [socialForm, setSocial] = React.useState(social);
  const [webForm, setWeb] = React.useState(web);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [pending, setPending] = React.useState(false);

  async function save(section: string, task: () => Promise<Result>) {
    if (pending) return;
    setPending(true);
    setErrors((e) => ({ ...e, [section]: undefined }));
    const result = await task();
    setPending(false);
    if (!result.ok) return setErrors((e) => ({ ...e, [section]: result.message }));
    toast.show("Cambios guardados", "success");
    router.refresh();
  }

  const validHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <CardTitle>Nombre comercial</CardTitle>
        <TextField
          id={`${uid}-name`}
          label="Nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.identity}
        />
        <Button
          disabled={pending || !name.trim()}
          onClick={() => save("identity", () => saveIdentityAction({ name }))}
        >
          Guardar nombre
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Logo</CardTitle>
        {/* Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes. */}
        {brand.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={brand.logoUrl}
            alt="Logo actual"
            className="h-16 w-auto self-start rounded-ui border border-border"
          />
        ) : (
          <CardText>Todavía no cargaste un logo.</CardText>
        )}
        {logoUploadAvailable ? (
          <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-ui border border-border px-4 text-base font-semibold">
            Subir logo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={pending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void save("logo", () => uploadLogoAction({ file }));
              }}
            />
          </label>
        ) : (
          <CardText>La carga de imágenes todavía no está configurada en esta instalación.</CardText>
        )}
        <CardText className="text-sm">JPG, PNG o WebP, de hasta 10 MB.</CardText>
        {errors.logo ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors.logo}
          </p>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Colores</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id={`${uid}-primary`}
            label="Color principal"
            value={primary}
            onChange={(e) => setPrimary(e.target.value)}
            hint="Como #1e40af"
          />
          <TextField
            id={`${uid}-secondary`}
            label="Color secundario"
            value={secondary}
            onChange={(e) => setSecondary(e.target.value)}
            hint="Como #0f766e"
          />
        </div>
        {/* Vista previa con los colores elegidos, antes de guardar. */}
        <div
          className="flex flex-wrap items-center gap-3 rounded-ui border border-border p-3"
          aria-label="Vista previa"
        >
          <span
            className="rounded-ui px-4 py-2 font-semibold"
            style={
              validHex(primary) ? { background: primary, color: readableOn(primary) } : undefined
            }
          >
            Botón principal
          </span>
          <span
            className="rounded-ui px-4 py-2 font-semibold"
            style={
              validHex(secondary)
                ? { background: secondary, color: readableOn(secondary) }
                : undefined
            }
          >
            Botón secundario
          </span>
        </div>
        {errors.brand ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors.brand}
          </p>
        ) : null}
        <Button
          disabled={pending || !validHex(primary) || !validHex(secondary)}
          onClick={() => save("brand", () => saveBrandColorsAction({ primary, secondary }))}
        >
          Guardar colores
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Contacto</CardTitle>
        <TextField
          id={`${uid}-phone`}
          label="Teléfono"
          type="tel"
          value={contactForm.phone}
          onChange={(e) => setContact({ ...contactForm, phone: e.target.value })}
        />
        <TextField
          id={`${uid}-wa`}
          label="WhatsApp"
          type="tel"
          value={contactForm.whatsapp}
          onChange={(e) => setContact({ ...contactForm, whatsapp: e.target.value })}
        />
        <TextField
          id={`${uid}-mail`}
          label="Email"
          type="email"
          value={contactForm.email}
          onChange={(e) => setContact({ ...contactForm, email: e.target.value })}
          error={errors.contact}
        />
        <TextField
          id={`${uid}-addr`}
          label="Dirección"
          value={contactForm.address}
          onChange={(e) => setContact({ ...contactForm, address: e.target.value })}
        />
        <Button
          disabled={pending}
          onClick={() => save("contact", () => saveContactAction(contactForm))}
        >
          Guardar contacto
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Redes sociales</CardTitle>
        <TextField
          id={`${uid}-ig`}
          label="Instagram"
          value={socialForm.instagram}
          onChange={(e) => setSocial({ ...socialForm, instagram: e.target.value })}
        />
        <TextField
          id={`${uid}-fb`}
          label="Facebook"
          value={socialForm.facebook}
          onChange={(e) => setSocial({ ...socialForm, facebook: e.target.value })}
        />
        <TextField
          id={`${uid}-tt`}
          label="TikTok"
          value={socialForm.tiktok}
          onChange={(e) => setSocial({ ...socialForm, tiktok: e.target.value })}
          error={errors.social}
        />
        <Button
          disabled={pending}
          onClick={() => save("social", () => saveSocialAction(socialForm))}
        >
          Guardar redes
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Web pública</CardTitle>
        <TextField
          id={`${uid}-booking`}
          label="Dirección del botón Reservar"
          value={webForm.bookingUrl}
          onChange={(e) => setWeb({ ...webForm, bookingUrl: e.target.value })}
          hint="Como /reservar o https://… Si lo dejás vacío, el botón no se muestra."
          error={errors.web}
        />
        <TextField
          id={`${uid}-footer`}
          label="Nota del pie"
          value={webForm.footerNote}
          onChange={(e) => setWeb({ ...webForm, footerNote: e.target.value })}
          hint="Una frase corta que aparece al final de la web (opcional)."
        />
        <SwitchField
          id={`${uid}-wa-floating`}
          label="Botón flotante de WhatsApp"
          hint="Aparece en todas las páginas si cargaste un número de WhatsApp."
          checked={webForm.whatsappFloating}
          onCheckedChange={(checked) => setWeb({ ...webForm, whatsappFloating: checked })}
        />
        <Button disabled={pending} onClick={() => save("web", () => saveWebAction(webForm))}>
          Guardar web
        </Button>
      </Card>
    </div>
  );
}
