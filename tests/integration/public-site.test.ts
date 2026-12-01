import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { businessHours, locations } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { getPublicSite } from "../../src/modules/web/public-site";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;

beforeEach(async () => {
  await truncateAll(testDb);
  clearSettingsCache();
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("datos de la web pública", () => {
  it("sin configurar nada: nombre por defecto, sin botón de reserva ni WhatsApp", async () => {
    const site = await getPublicSite();
    expect(site.brandName).toBe("Mi negocio");
    expect(site.bookingUrl).toBeNull();
    expect(site.whatsappUrl).toBeNull();
    expect(site.footer.hours).toEqual([]);
    expect(site.footer.buttons).toEqual([]);
  });

  it("arma contacto, redes y horarios desde la configuración y la sede", async () => {
    await setSetting("business.identity", { name: "Salto Alto" }, "test", db);
    await setSetting(
      "business.contact",
      {
        phone: "11 5555-0000",
        whatsapp: "+54 9 11 5555-0000",
        email: "hola@ejemplo.com",
        address: "Calle 1",
      },
      "test",
      db,
    );
    await setSetting(
      "business.social",
      { instagram: "@saltoalto", facebook: "", tiktok: "" },
      "test",
      db,
    );
    await setSetting(
      "business.web",
      { bookingUrl: "/reservar", whatsappFloating: true, footerNote: "Te esperamos" },
      "test",
      db,
    );
    const locationId = newId();
    await db.insert(locations).values({ id: locationId, name: "Sede 1", address: "Otra calle" });
    for (const weekday of [1, 2, 3])
      await db
        .insert(businessHours)
        .values({ id: newId(), locationId, weekday, opensAt: "10:00:00", closesAt: "20:00:00" });
    clearSettingsCache();

    const site = await getPublicSite();
    expect(site.brandName).toBe("Salto Alto");
    expect(site.bookingUrl).toBe("/reservar");
    expect(site.whatsappUrl).toBe("https://wa.me/5491155550000");
    expect(site.footer.address).toBe("Calle 1"); // la configuración manda sobre la sede
    expect(site.footer.directionsUrl).toContain("google.com/maps");
    expect(site.footer.social).toEqual([
      { label: "Instagram", href: "https://www.instagram.com/saltoalto" },
    ]);
    expect(site.footer.hours).toEqual([{ days: "Lun a Mié", hours: "10:00 a 20:00" }]);
    expect(site.footer.buttons.map((b) => b.label)).toEqual([
      "Reservar",
      "Escribinos por WhatsApp",
    ]);
  });

  it("apagar el botón flotante lo saca, pero el enlace del pie sigue", async () => {
    await setSetting(
      "business.contact",
      { phone: "", whatsapp: "11 5555-0000", email: "", address: "" },
      "test",
      db,
    );
    await setSetting(
      "business.web",
      { bookingUrl: "", whatsappFloating: false, footerNote: "" },
      "test",
      db,
    );
    clearSettingsCache();
    const site = await getPublicSite();
    expect(site.whatsappUrl).toBeNull();
    expect(site.footer.buttons.map((b) => b.label)).toEqual(["Escribinos por WhatsApp"]);
  });
});
