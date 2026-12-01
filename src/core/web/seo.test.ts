import { describe, expect, it } from "vitest";
import {
  buildSitemapEntries,
  derivePageSeo,
  jsonLdScript,
  localBusinessJsonLd,
  robotsRules,
  truncateText,
  SEO_DESCRIPTION_MAX,
} from "./seo";

const business = { name: "Salto Alto", footerNote: "Saltá con toda la familia" };
const page = (over: Partial<Parameters<typeof derivePageSeo>[0]["page"]> = {}) => ({
  title: "Cumpleaños",
  isHome: false,
  seoTitle: null,
  seoDescription: null,
  ...over,
});
const text = (body: string, type = "text") => ({ type, data: { heading: "", body } }) as never;

describe("truncateText", () => {
  it("no toca lo corto, y corta lo largo en una palabra entera con «…»", () => {
    expect(truncateText("Hola  mundo", 50)).toBe("Hola mundo");
    const long = "palabra ".repeat(40);
    const cut = truncateText(long, 60);
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut).not.toMatch(/palabr…$/);
  });
  it("sin espacios cercanos corta en seco", () => {
    expect(truncateText("x".repeat(100), 20)).toBe(`${"x".repeat(19)}…`);
  });
});

describe("derivePageSeo", () => {
  it("el título propio manda; si no, el de la página con el nombre del negocio", () => {
    expect(derivePageSeo({ page: page(), blocks: [], business }).title).toBe(
      "Cumpleaños | Salto Alto",
    );
    expect(
      derivePageSeo({ page: page({ seoTitle: "Fiestas infantiles" }), blocks: [], business }).title,
    ).toBe("Fiestas infantiles | Salto Alto");
  });
  it("el inicio usa solo el nombre del negocio, o su título propio", () => {
    expect(
      derivePageSeo({ page: page({ isHome: true, title: "Inicio" }), blocks: [], business }).title,
    ).toBe("Salto Alto");
    expect(
      derivePageSeo({
        page: page({ isHome: true, seoTitle: "Salto Alto | Camas elásticas" }),
        blocks: [],
        business,
      }).title,
    ).toBe("Salto Alto | Camas elásticas");
  });
  it("la descripción propia manda; si no, el comienzo del primer texto (sin marcas); si no, la nota del pie", () => {
    expect(
      derivePageSeo({ page: page({ seoDescription: "Propia" }), blocks: [text("Otra")], business })
        .description,
    ).toBe("Propia");
    expect(
      derivePageSeo({
        page: page(),
        blocks: [{ type: "hero", data: {} } as never, text("Festejá con **todo** incluido")],
        business,
      }).description,
    ).toBe("Festejá con todo incluido");
    expect(
      derivePageSeo({ page: page(), blocks: [text("Texto de un evento", "events")], business })
        .description,
    ).toBe("Texto de un evento");
    expect(derivePageSeo({ page: page(), blocks: [], business }).description).toBe(
      "Saltá con toda la familia",
    );
    expect(
      derivePageSeo({ page: page(), blocks: [], business: { name: "X", footerNote: "" } })
        .description,
    ).toBe("");
  });
  it("la descripción no pasa del largo recomendado", () => {
    const result = derivePageSeo({
      page: page({ seoDescription: "palabra ".repeat(60) }),
      blocks: [],
      business,
    });
    expect(result.description.length).toBeLessThanOrEqual(SEO_DESCRIPTION_MAX);
  });
});

describe("localBusinessJsonLd", () => {
  const full = {
    name: "Salto Alto",
    url: "https://saltoalto.com",
    logoUrl: "https://m.test/logo.webp",
    phone: "11 5555-0000",
    email: "hola@ejemplo.com",
    address: "Calle 1, CABA",
    hours: [
      { weekday: 1, opensAt: "10:00:00", closesAt: "20:00:00" },
      { weekday: 2, opensAt: "10:00:00", closesAt: "20:00:00" },
      { weekday: 6, opensAt: "10:00", closesAt: "22:00" },
    ],
    sameAs: ["https://www.instagram.com/saltoalto"],
  };
  it("arma el negocio con todo lo cargado y junta los días con el mismo horario", () => {
    const data = localBusinessJsonLd(full) as Record<string, unknown>;
    expect(data["@type"]).toBe("LocalBusiness");
    expect(data.telephone).toBe("11 5555-0000");
    expect(data.address).toEqual({ "@type": "PostalAddress", streetAddress: "Calle 1, CABA" });
    expect(data.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday"],
        opens: "10:00",
        closes: "20:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Saturday"],
        opens: "10:00",
        closes: "22:00",
      },
    ]);
    expect(data.sameAs).toEqual(["https://www.instagram.com/saltoalto"]);
  });
  it("sin datos cargados solo lleva el nombre y la dirección web", () => {
    const data = localBusinessJsonLd({
      ...full,
      logoUrl: null,
      phone: "",
      email: "",
      address: "",
      hours: [],
      sameAs: [],
    });
    expect(Object.keys(data).sort()).toEqual(["@context", "@type", "name", "url"]);
  });
  it("ignora un día de la semana inválido", () => {
    const data = localBusinessJsonLd({
      ...full,
      hours: [{ weekday: 9, opensAt: "10:00", closesAt: "20:00" }],
    });
    expect(data.openingHoursSpecification).toBeUndefined();
  });
});

describe("jsonLdScript", () => {
  it("escapa el «<» para que un nombre no pueda cerrar la etiqueta", () => {
    const out = jsonLdScript({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("buildSitemapEntries", () => {
  const date = new Date("2026-12-01T12:00:00.000Z");
  it("siempre incluye el inicio, y suma las páginas publicadas con su fecha", () => {
    expect(buildSitemapEntries({ pages: [], hasFaq: false })).toEqual([{ path: "/" }]);
    expect(
      buildSitemapEntries({
        pages: [
          { slug: "cumpleanos", isHome: false, publishedAt: date },
          { slug: "como-llegar", isHome: false, publishedAt: null },
        ],
        hasFaq: false,
      }),
    ).toEqual([
      { path: "/" },
      { path: "/cumpleanos", lastModified: date },
      { path: "/como-llegar" },
    ]);
  });
  it("la página de inicio del gestor figura como «/», no con su dirección propia, y sin repetir", () => {
    const entries = buildSitemapEntries({
      pages: [{ slug: "inicio", isHome: true, publishedAt: date }],
      hasFaq: false,
    });
    expect(entries).toEqual([{ path: "/", lastModified: date }]);
  });
  it("las preguntas frecuentes figuran solo si hay algo para mostrar", () => {
    expect(buildSitemapEntries({ pages: [], hasFaq: true }).map((e) => e.path)).toEqual([
      "/",
      "/preguntas-frecuentes",
    ]);
  });
});

describe("robotsRules", () => {
  it("solo producción se indexa, y deja afuera el sistema interno y las cuentas", () => {
    const rules = robotsRules("production");
    expect(rules.indexable).toBe(true);
    expect(rules.allow).toEqual(["/"]);
    for (const hidden of ["/admin", "/api", "/cuenta", "/vista-previa", "/ingresar"])
      expect(rules.disallow).toContain(hidden);
  });
  it("en local y en pruebas no se indexa nada", () => {
    for (const env of ["local", "test"] as const)
      expect(robotsRules(env)).toEqual({ indexable: false, allow: [], disallow: ["/"] });
  });
});
