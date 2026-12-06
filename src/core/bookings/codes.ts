import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { bookings } from "../db/schema";

/**
 * Código de reserva (A15): 8 caracteres al azar de un alfabeto sin caracteres ambiguos (sin 0, O, 1, I,
 * L). Es lo que ven el cliente y recepción y lo que lleva el QR; no da acceso por sí solo (`14`, 2.1).
 */
export const BOOKING_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const BOOKING_CODE_LENGTH = 8;

export function generateBookingCode(random: (max: number) => number = randomInt): string {
  let code = "";
  for (let i = 0; i < BOOKING_CODE_LENGTH; i++)
    code += BOOKING_CODE_ALPHABET[random(BOOKING_CODE_ALPHABET.length)];
  return code;
}

export function isBookingCode(value: string): boolean {
  return new RegExp(`^[${BOOKING_CODE_ALPHABET}]{${BOOKING_CODE_LENGTH}}$`).test(value);
}

/** Un código que todavía no existe (reintenta si choca; la clave única de la base es la última palabra). */
export async function newBookingCode(
  db: DbExecutor,
  random: (max: number) => number = randomInt,
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateBookingCode(random);
    const [taken] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(eq(bookings.code, code))
      .limit(1);
    if (!taken) return code;
  }
  throw new Error("No se pudo generar un código de reserva libre.");
}
