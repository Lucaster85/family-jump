import { desc } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { contactInquiries } from "@/core/db/schema";

export interface InquiryView {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  read: boolean;
  /** ISO, para pasarlo al navegador. */
  createdAt: string;
}

/** Las últimas 200 consultas, las más nuevas primero. */
export async function listInquiries(db: DbExecutor = getDb()): Promise<InquiryView[]> {
  const rows = await db
    .select()
    .from(contactInquiries)
    .orderBy(desc(contactInquiries.id))
    .limit(200);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    message: row.message,
    read: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
  }));
}
