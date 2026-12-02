"use client";

import Link from "next/link";
import { Card, CardList, CardText, CardTitle, StatusBadge } from "@/ui";

export interface CustomerListItem {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string | null;
  phone: string | null;
  hasAccount: boolean;
  participantCount: number;
}

const kids = (count: number) => (count === 0 ? null : count === 1 ? "1 chico" : `${count} chicos`);

/** Resultados de la búsqueda de clientes: nombre, documento, teléfono y cuántos chicos tiene. Nunca las notas. */
export function CustomerList({
  items,
  searching,
}: {
  items: CustomerListItem[];
  searching: boolean;
}) {
  return (
    <CardList
      items={items}
      getKey={(item) => item.id}
      empty={
        searching
          ? {
              title: "No encontramos a nadie",
              description: "Probá con el documento, el teléfono o el apellido.",
            }
          : {
              title: "Todavía no hay clientes",
              description: "Cargá el primero con «Nuevo cliente».",
            }
      }
      renderItem={(item) => (
        <Link href={`/admin/clientes/${item.id}`} className="block">
          <Card className="flex flex-col gap-1 hover:bg-muted">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="mr-auto">
                {item.firstName} {item.lastName}
              </CardTitle>
              {item.hasAccount ? <StatusBadge tone="info">Cuenta web</StatusBadge> : null}
            </div>
            <CardText className="text-sm">
              {[item.documentNumber, item.phone, kids(item.participantCount)]
                .filter(Boolean)
                .join(" · ") || "Sin datos de contacto"}
            </CardText>
          </Card>
        </Link>
      )}
    />
  );
}
