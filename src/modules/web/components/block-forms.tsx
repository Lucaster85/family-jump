"use client";

import * as React from "react";
import type { Block } from "@/core/web/blocks";
import type { MediaItemView } from "@/core/web/media-view";
import {
  Button,
  LookupSelect,
  MediaField,
  MediaPicker,
  MediaThumbnail,
  RichTextField,
  Select,
  SwitchField,
  TextField,
  icons,
  ReorderButtons,
  moveItem,
} from "@/ui";

type Data = Block["data"];

export interface FaqSectionOption {
  /** `system:<clave>` para las secciones del sistema; el identificador para las del local. */
  ref: string;
  name: string;
}

/** Lo que necesitan los bloques del catálogo: nombres de los productos ya elegidos y las sedes activas. */
export interface CatalogOptions {
  products: Record<string, { name: string; archived: boolean }>;
  locations: { id: string; name: string }[];
}

interface FormProps {
  idPrefix: string;
  data: Data;
  media: MediaItemView[];
  faqSections: FaqSectionOption[];
  catalog: CatalogOptions;
  onChange: (data: Data) => void;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const mediaId = (value: unknown) => (typeof value === "string" ? value : null);

/** Un formulario por tipo de bloque. Los límites de caracteres son los del esquema: el diseño no se rompe. */
export function BlockForm({ type, ...props }: FormProps & { type: Block["type"] }) {
  switch (type) {
    case "hero":
      return <HeroForm {...props} />;
    case "text":
      return <TextForm {...props} />;
    case "image":
      return <ImageForm {...props} />;
    case "cards":
      return <CardsForm {...props} />;
    case "attractions":
      return <AttractionsForm {...props} />;
    case "gallery":
      return <GalleryForm {...props} />;
    case "events":
      return <EventsForm {...props} />;
    case "faq":
      return <FaqForm {...props} />;
    case "contact":
      return <ContactForm {...props} />;
    case "booking":
      return <BookingForm {...props} />;
    case "inquiry":
      return <InquiryBlockForm {...props} />;
    case "products":
      return <ProductsForm {...props} />;
    case "promotions":
      return <PromotionsForm {...props} />;
    default:
      return null;
  }
}

function HeroForm({ idPrefix, data, media, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <MediaField
        id={`${idPrefix}-media`}
        label="Imagen o video de fondo"
        value={mediaId(data.mediaId)}
        items={media}
        onChange={(value) => set({ mediaId: value })}
        hint="Opcional. Una foto va de fondo; un video se muestra debajo del título."
      />
      <TextField
        id={`${idPrefix}-title`}
        label="Título"
        maxLength={80}
        value={text(data.title)}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextField
        id={`${idPrefix}-subtitle`}
        label="Subtítulo"
        maxLength={160}
        value={text(data.subtitle)}
        onChange={(event) => set({ subtitle: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-button-text`}
        label="Texto del botón"
        maxLength={30}
        value={text(data.buttonText)}
        onChange={(event) => set({ buttonText: event.target.value })}
        hint="Opcional. Si lo completás, el botón necesita su link."
      />
      <TextField
        id={`${idPrefix}-button-target`}
        label="Link del botón"
        inputMode="url"
        value={text(data.buttonTarget)}
        onChange={(event) => set({ buttonTarget: event.target.value })}
        hint="Una página del sitio (como /cumples) o una dirección que empiece con https://"
      />
    </div>
  );
}

function TextForm({ idPrefix, data, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
        hint="Opcional."
      />
      <RichTextField
        id={`${idPrefix}-body`}
        label="Texto"
        value={text(data.body)}
        onChange={(value) => set({ body: value })}
        hint="Podés usar negrita, listas y links."
      />
    </div>
  );
}

function ImageForm({ idPrefix, data, media, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <MediaField
        id={`${idPrefix}-media`}
        label="Imagen"
        kind="image"
        value={mediaId(data.mediaId)}
        items={media}
        onChange={(value) => set({ mediaId: value })}
      />
      <TextField
        id={`${idPrefix}-caption`}
        label="Pie de foto"
        maxLength={150}
        value={text(data.caption)}
        onChange={(event) => set({ caption: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-link`}
        label="Link de la imagen"
        inputMode="url"
        value={text(data.linkTarget)}
        onChange={(event) => set({ linkTarget: event.target.value })}
        hint="Opcional. Una página del sitio (como /cumples) o una dirección que empiece con https://"
      />
    </div>
  );
}

const items = (value: unknown): Data[] => (Array.isArray(value) ? (value as Data[]) : []);

/**
 * Lista de elementos repetidos (tarjetas, atracciones): agregar, subir, bajar y quitar. Cada elemento se
 * dibuja con `render`. Es el único editor de listas de los bloques.
 */
function ItemsEditor({
  idPrefix,
  label,
  value,
  max,
  empty,
  addLabel,
  render,
  onChange,
}: {
  idPrefix: string;
  label: string;
  value: Data[];
  max: number;
  empty: () => Data;
  addLabel: string;
  render: (item: Data, set: (patch: Data) => void, id: string) => React.ReactNode;
  onChange: (value: Data[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-base font-semibold">{label}</legend>
      {value.length === 0 ? (
        <p className="text-base text-muted-foreground">Todavía no agregaste ninguno.</p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {value.map((item, index) => (
          <li key={index} className="flex flex-col gap-3 rounded-ui border border-border p-3">
            <p className="text-sm font-semibold text-muted-foreground">
              {label} {index + 1}
            </p>
            {render(
              item,
              (patch) =>
                onChange(value.map((entry, i) => (i === index ? { ...entry, ...patch } : entry))),
              `${idPrefix}-${index}`,
            )}
            <div className="flex flex-wrap gap-2">
              <ReorderButtons
                name={`${label.toLowerCase()} ${index + 1}`}
                index={index}
                count={value.length}
                onMove={(direction) => onChange(moveItem(value, index, direction))}
              />
              <Button
                type="button"
                variant="outline"
                aria-label={`Quitar ${label.toLowerCase()} ${index + 1}`}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                Quitar
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div>
        <Button
          type="button"
          variant="secondary"
          disabled={value.length >= max}
          onClick={() => onChange([...value, empty()])}
        >
          <icons.Plus className="size-5" aria-hidden /> {addLabel}
        </Button>
        {value.length >= max ? (
          <p className="pt-1 text-sm text-muted-foreground">Llegaste al máximo: {max}.</p>
        ) : null}
      </div>
    </fieldset>
  );
}

function CardsForm({ idPrefix, data, media, onChange }: FormProps) {
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => onChange({ ...data, heading: event.target.value })}
        hint="Opcional."
      />
      <ItemsEditor
        idPrefix={idPrefix}
        label="Tarjeta"
        addLabel="Agregar tarjeta"
        max={8}
        value={items(data.items)}
        empty={() => ({ mediaId: null, title: "", text: "", linkTarget: "" })}
        onChange={(value) => onChange({ ...data, items: value })}
        render={(item, set, id) => (
          <>
            <MediaField
              id={`${id}-media`}
              label="Foto"
              kind="image"
              value={mediaId(item.mediaId)}
              items={media}
              onChange={(value) => set({ mediaId: value })}
            />
            <TextField
              id={`${id}-title`}
              label="Título de la tarjeta"
              maxLength={60}
              value={text(item.title)}
              onChange={(event) => set({ title: event.target.value })}
            />
            <TextField
              id={`${id}-text`}
              label="Texto de la tarjeta"
              maxLength={120}
              value={text(item.text)}
              onChange={(event) => set({ text: event.target.value })}
              hint="Opcional."
            />
            <TextField
              id={`${id}-link`}
              label="Link de la tarjeta"
              inputMode="url"
              value={text(item.linkTarget)}
              onChange={(event) => set({ linkTarget: event.target.value })}
              hint="Opcional. Una página del sitio (como /cumples) o una dirección que empiece con https://"
            />
          </>
        )}
      />
    </div>
  );
}

function AttractionsForm({ idPrefix, data, media, onChange }: FormProps) {
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => onChange({ ...data, heading: event.target.value })}
        hint="Opcional."
      />
      <ItemsEditor
        idPrefix={idPrefix}
        label="Atracción"
        addLabel="Agregar atracción"
        max={24}
        value={items(data.items)}
        empty={() => ({ mediaId: null, name: "", description: "" })}
        onChange={(value) => onChange({ ...data, items: value })}
        render={(item, set, id) => (
          <>
            <MediaField
              id={`${id}-media`}
              label="Foto"
              kind="image"
              value={mediaId(item.mediaId)}
              items={media}
              onChange={(value) => set({ mediaId: value })}
            />
            <TextField
              id={`${id}-name`}
              label="Nombre de la atracción"
              maxLength={60}
              value={text(item.name)}
              onChange={(event) => set({ name: event.target.value })}
            />
            <TextField
              id={`${id}-description`}
              label="Descripción de la atracción"
              maxLength={140}
              value={text(item.description)}
              onChange={(event) => set({ description: event.target.value })}
              hint="Opcional. Una línea."
            />
          </>
        )}
      />
    </div>
  );
}

function GalleryForm({ idPrefix, data, media, onChange }: FormProps) {
  const [picking, setPicking] = React.useState(false);
  const ids = (Array.isArray(data.mediaIds) ? data.mediaIds : []).filter(
    (id): id is string => typeof id === "string",
  );
  const set = (next: string[]) => onChange({ ...data, mediaIds: next });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => onChange({ ...data, heading: event.target.value })}
        hint="Opcional."
      />
      <ol className="grid grid-cols-2 gap-3">
        {ids.map((id, index) => {
          const item = media.find((entry) => entry.id === id);
          return (
            <li key={id} className="flex flex-col gap-2">
              {item ? (
                <MediaThumbnail item={item} />
              ) : (
                <p className="text-sm text-muted-foreground">La foto ya no existe.</p>
              )}
              <div className="flex gap-1">
                <ReorderButtons
                  name={`la foto ${index + 1}`}
                  index={index}
                  count={ids.length}
                  className="gap-1"
                  onMove={(direction) => set(moveItem(ids, index, direction))}
                />
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Quitar la foto ${index + 1}`}
                  onClick={() => set(ids.filter((_, i) => i !== index))}
                >
                  Quitar
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <div>
        <Button
          type="button"
          variant="secondary"
          disabled={ids.length >= 12}
          onClick={() => setPicking(true)}
        >
          <icons.Plus className="size-5" aria-hidden /> Agregar foto
        </Button>
        <p className="pt-1 text-sm text-muted-foreground">Hasta 12 fotos de la biblioteca.</p>
      </div>
      <MediaPicker
        open={picking}
        items={media}
        kind="image"
        onClose={() => setPicking(false)}
        onChoose={(item) => {
          if (!ids.includes(item.id)) set([...ids, item.id]);
          setPicking(false);
        }}
      />
    </div>
  );
}

function EventsForm({ idPrefix, data, media, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-title`}
        label="Título"
        maxLength={80}
        value={text(data.title)}
        onChange={(event) => set({ title: event.target.value })}
      />
      <RichTextField
        id={`${idPrefix}-body`}
        label="Texto"
        value={text(data.body)}
        onChange={(value) => set({ body: value })}
        maxLength={2000}
        hint="Opcional. Podés usar negrita, listas y links."
      />
      <MediaField
        id={`${idPrefix}-media`}
        label="Foto"
        kind="image"
        value={mediaId(data.mediaId)}
        items={media}
        onChange={(value) => set({ mediaId: value })}
      />
      <TextField
        id={`${idPrefix}-button-text`}
        label="Texto del botón"
        maxLength={30}
        value={text(data.buttonText)}
        onChange={(event) => set({ buttonText: event.target.value })}
        hint="Opcional. Si lo completás, el botón necesita su link."
      />
      <TextField
        id={`${idPrefix}-button-target`}
        label="Link del botón"
        inputMode="url"
        value={text(data.buttonTarget)}
        onChange={(event) => set({ buttonTarget: event.target.value })}
        hint="Una página del sitio (como /reservar) o una dirección que empiece con https://"
      />
    </div>
  );
}

function FaqForm({ idPrefix, data, faqSections, onChange }: FormProps) {
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => onChange({ ...data, heading: event.target.value })}
        hint="Opcional."
      />
      <Select
        id={`${idPrefix}-section`}
        label="Sección de preguntas"
        placeholder="Elegí una sección"
        value={text(data.sectionRef)}
        options={faqSections.map((section) => ({ value: section.ref, label: section.name }))}
        onChange={(event) => onChange({ ...data, sectionRef: event.target.value })}
        hint="Las preguntas se cargan una sola vez, en Web → Preguntas frecuentes."
      />
    </div>
  );
}

function ContactForm({ idPrefix, data, onChange }: FormProps) {
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => onChange({ ...data, heading: event.target.value })}
      />
      <SwitchField
        id={`${idPrefix}-hours`}
        label="Mostrar los horarios"
        checked={data.showHours === true}
        onCheckedChange={(checked) => onChange({ ...data, showHours: checked })}
      />
      <SwitchField
        id={`${idPrefix}-social`}
        label="Mostrar las redes"
        checked={data.showSocial === true}
        onCheckedChange={(checked) => onChange({ ...data, showSocial: checked })}
      />
      <p className="text-sm text-muted-foreground">
        La dirección, el teléfono, el WhatsApp, el email, las redes y los horarios salen de Datos y
        marca y de Horarios: no se cargan acá.
      </p>
    </div>
  );
}

function BookingForm({ idPrefix, data, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-text`}
        label="Texto"
        maxLength={160}
        value={text(data.text)}
        onChange={(event) => set({ text: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-button-text`}
        label="Texto del botón"
        maxLength={30}
        value={text(data.buttonText)}
        onChange={(event) => set({ buttonText: event.target.value })}
      />
      <p className="text-sm text-muted-foreground">
        El botón lleva a la dirección de reserva de Datos y marca → Web pública. Si no está cargada,
        el bloque no se muestra.
      </p>
    </div>
  );
}

function InquiryBlockForm({ idPrefix, data, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
      />
      <TextField
        id={`${idPrefix}-intro`}
        label="Introducción"
        maxLength={200}
        value={text(data.intro)}
        onChange={(event) => set({ intro: event.target.value })}
        hint="Opcional."
      />
      <p className="text-sm text-muted-foreground">
        Las consultas llegan a Web → Consultas. El formulario se muestra solo si está configurada la
        protección contra robots; si no, se ofrece el teléfono y el WhatsApp.
      </p>
    </div>
  );
}

const idList = (value: unknown) =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

/** El selector de sede de los bloques del catálogo: solo aparece con más de una sede activa (R2). */
function LocationSelect({ idPrefix, data, catalog, onChange }: FormProps) {
  if (catalog.locations.length < 2) return null;
  return (
    <Select
      id={`${idPrefix}-location`}
      label="Sede"
      placeholder="Todas las sedes"
      value={text(data.locationId)}
      options={catalog.locations.map((l) => ({ value: l.id, label: l.name }))}
      onChange={(event) => onChange({ ...data, locationId: event.target.value || null })}
    />
  );
}

function ButtonFields({ idPrefix, data, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <>
      <TextField
        id={`${idPrefix}-button-text`}
        label="Texto del botón"
        maxLength={30}
        value={text(data.buttonText)}
        onChange={(event) => set({ buttonText: event.target.value })}
        hint="Opcional. Va con el link."
      />
      <TextField
        id={`${idPrefix}-button-target`}
        label="Link del botón"
        maxLength={300}
        value={text(data.buttonTarget)}
        onChange={(event) => set({ buttonTarget: event.target.value })}
        hint="Por ejemplo, /cumples o https://…"
      />
    </>
  );
}

/** "Precios y packs": hasta 8 productos del catálogo, en el orden elegido, con "Desde" o el detalle. */
function ProductsForm(props: FormProps) {
  const { idPrefix, data, catalog, onChange } = props;
  const [picked, setPicked] = React.useState<Record<string, string>>({});
  const ids = idList(data.productIds);
  const set = (patch: Data) => onChange({ ...data, ...patch });
  const nameOf = (id: string) => picked[id] ?? catalog.products[id]?.name ?? "Producto";
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
        hint="Opcional."
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-base font-semibold">Productos</legend>
        {ids.length === 0 ? (
          <p className="text-base text-muted-foreground">Todavía no elegiste ninguno.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {ids.map((id, index) => (
              <li key={id} className="flex flex-col gap-2 rounded-ui border border-border p-3">
                <p className="text-base font-semibold">{nameOf(id)}</p>
                {catalog.products[id]?.archived ? (
                  <p className="text-sm font-medium text-danger">
                    Este producto ya no se vende: no aparece en la web.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <ReorderButtons
                    name={nameOf(id)}
                    index={index}
                    count={ids.length}
                    onMove={(direction) => set({ productIds: moveItem(ids, index, direction) })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Quitar ${nameOf(id)}`}
                    onClick={() => set({ productIds: ids.filter((other) => other !== id) })}
                  >
                    Quitar
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <LookupSelect
          id={`${idPrefix}-add-product`}
          label="Agregar un producto"
          lookupKey="products"
          excludeIds={ids}
          disabled={ids.length >= 8}
          value={null}
          placeholder={ids.length >= 8 ? "Ya hay 8: el máximo" : "Buscá un producto"}
          onChange={(id, item) => {
            if (!id || !item) return;
            setPicked({ ...picked, [id]: item.name });
            set({ productIds: [...ids, id] });
          }}
        />
      </fieldset>
      <Select
        id={`${idPrefix}-display`}
        label="Cómo se muestra el precio"
        value={text(data.priceDisplay) || "from"}
        options={[
          { value: "from", label: "«Desde $X»: el precio más bajo" },
          { value: "detail", label: "El detalle: un precio por día y horario" },
        ]}
        onChange={(event) => set({ priceDisplay: event.target.value })}
        hint="Los precios salen del catálogo: si cambian, la web cambia sola."
      />
      <LocationSelect {...props} />
      <ButtonFields {...props} />
    </div>
  );
}

/** "Promociones": las activas marcadas "Mostrar en la web", en el orden de la lista (hasta 8). */
function PromotionsForm(props: FormProps) {
  const { idPrefix, data, onChange } = props;
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-intro`}
        label="Introducción"
        maxLength={160}
        value={text(data.intro)}
        onChange={(event) => set({ intro: event.target.value })}
        hint="Opcional."
      />
      <p className="text-sm text-muted-foreground">
        Muestra las promociones activas marcadas «Mostrar en la web», en el orden de Catálogo →
        Promociones. Si no hay ninguna, el bloque no aparece.
      </p>
      <LocationSelect {...props} />
      <ButtonFields {...props} />
    </div>
  );
}
