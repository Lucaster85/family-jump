"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { PRODUCT_TYPE_LABELS, type ProductType } from "@/core/catalog/products";
import { ApprovalDialog } from "@/modules/staff-auth/components/approval-dialog";
import { Card, CardList, CardTitle, StatusBadge, SwitchField, useToast } from "@/ui";
import { quickSetVariantActiveAction, quickSetWebSaleAction } from "../actions/web-sale-actions";

export interface WebSaleProduct {
  id: string;
  name: string;
  type: ProductType;
  sellWeb: boolean;
  variants: { id: string; name: string; isActive: boolean }[];
}

type Change =
  | { kind: "product"; payload: { productId: string; sellWeb: boolean }; label: string }
  | {
      kind: "variant";
      payload: { productId: string; variantId: string; isActive: boolean };
      label: string;
    };

/**
 * Venta web (plan de la etapa 4, paso RS9): cada producto que se vende en la web con "Se vende en la web"
 * y, debajo, sus talles o variantes. Cada cambio pide el PIN de quien lo hace.
 */
export function WebSaleManager({ products }: { products: WebSaleProduct[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [change, setChange] = React.useState<Change | null>(null);
  const [error, setError] = React.useState<string>();

  async function apply(token: string) {
    if (!change) return;
    const result =
      change.kind === "product"
        ? await quickSetWebSaleAction(change.payload, { approvalToken: token })
        : await quickSetVariantActiveAction(change.payload, { approvalToken: token });
    if (!result.ok) {
      setError(result.message);
      setChange(null);
      return;
    }
    toast.show("Listo: la web ya lo muestra así", "success");
    setChange(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <CardList
        items={products}
        getKey={(p) => p.id}
        empty={{ title: "No hay productos para vender en la web" }}
        renderItem={(product) => (
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="mr-auto break-words">{product.name}</CardTitle>
              <StatusBadge>{PRODUCT_TYPE_LABELS[product.type]}</StatusBadge>
            </div>
            <SwitchField
              id={`${uid}-${product.id}`}
              label="Se vende en la web"
              checked={product.sellWeb}
              onCheckedChange={(sellWeb) => {
                setError(undefined);
                setChange({
                  kind: "product",
                  payload: { productId: product.id, sellWeb },
                  label: `${sellWeb ? "Vender" : "Pausar"} «${product.name}» en la web`,
                });
              }}
            />
            {product.variants.length ? (
              <ul className="flex flex-col gap-1 border-l-2 border-border pl-3">
                {product.variants.map((variant) => (
                  <li key={variant.id}>
                    <SwitchField
                      id={`${uid}-${variant.id}`}
                      label={`${variant.name}: se vende`}
                      checked={variant.isActive}
                      onCheckedChange={(isActive) => {
                        setError(undefined);
                        setChange({
                          kind: "variant",
                          payload: { productId: product.id, variantId: variant.id, isActive },
                          label: `${isActive ? "Volver a vender" : "Pausar"} ${product.name} ${variant.name}`,
                        });
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        )}
      />
      <ApprovalDialog
        open={change !== null}
        title={change?.label ?? "Confirmar"}
        description="Ingresá tu PIN para confirmar el cambio."
        action={change?.kind === "variant" ? "catalog.webSale.variant" : "catalog.webSale.product"}
        payload={change?.payload ?? null}
        onApproved={(token) => apply(token)}
        onCancel={() => setChange(null)}
      />
    </div>
  );
}
