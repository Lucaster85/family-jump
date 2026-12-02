import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import {
  CHANNEL_LABELS,
  coverageBadge,
  coverageFor,
  getLegalDocumentByKind,
  getPublishedVersion,
  listCustomerSignatures,
} from "@/core/consents";
import { businessDate, formatDateTime, nowUtc } from "@/core/dates";
import {
  currentMarketingChoices,
  getCustomerDetail,
  listBillingProfiles,
  marketingHistory,
  marketingText,
  pendingLinkRequestsFor,
  possibleDuplicateParticipants,
  type MarketingSource,
} from "@/core/customers";
import { LinkRequestsSection } from "@/modules/customers/components/link-requests";
import { MergeCustomerButton, MergeParticipantsPanel } from "@/modules/customers/components/merge";
import { getSetting } from "@/core/settings";
import { MarketingSection } from "@/modules/customers/components/marketing-section";
import { businessTimeZone } from "@/core/hours";
import { isId } from "@/core/ids";
import { isModuleEnabled } from "@/core/modules";
import { ConsentsSection } from "@/modules/consents/components/consents-section";
import { BillingSection } from "@/modules/customers/components/billing-section";
import {
  AdminFamilySection,
  CustomerSummary,
} from "@/modules/customers/components/customer-detail";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getCurrentStaff } from "@/modules/staff-auth/server";
import { PageHeader } from "@/ui";

export const metadata = { title: "Ficha del cliente" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  await requirePermission("customers.view");
  const { id } = await params;
  if (!isId(id)) notFound();
  const db = getActionRuntime().getDb();
  const timeZone = await businessTimeZone(db);
  const today = businessDate(nowUtc(), timeZone);
  const detail = await getCustomerDetail(db, id, today);
  if (!detail) notFound();
  // Una ficha unida a otra lleva a la que quedó.
  if ("mergedIntoId" in detail) redirect(`/admin/clientes/${detail.mergedIntoId}?unida=1`);
  const merged = (await searchParams).unida === "1";
  const { customer, family } = detail;
  const [
    canEdit,
    canMerge,
    canApproveLinks,
    billing,
    consentsOn,
    choices,
    history,
    identity,
    currentStaff,
  ] = await Promise.all([
    hasPermission("customers.edit"),
    hasPermission("customers.merge"),
    hasPermission("customers.link_approve"),
    listBillingProfiles(db, { customerId: customer.id }),
    isModuleEnabled("consents"),
    currentMarketingChoices(db, customer.id),
    marketingHistory(db, customer.id),
    getSetting("business.identity"),
    getCurrentStaff(),
  ]);
  const linkRequests = canApproveLinks ? await pendingLinkRequestsFor(db, customer.id) : [];

  // Consentimientos (módulo propio): estado de cada uno y firmas del responsable.
  let badges: Record<string, { text: string; tone: "success" | "warning" | "danger" }> = {};
  let consents: ReactNode = null;
  if (consentsOn) {
    const coverage = await coverageFor(
      db,
      family.map((member) => member.participantId),
    );
    badges = Object.fromEntries(
      Object.entries(coverage)
        .map(([participantId, value]) => [participantId, coverageBadge(value, timeZone)] as const)
        .filter((entry): entry is [string, NonNullable<(typeof entry)[1]>] => entry[1] !== null),
    );
    const staff = currentStaff;
    const [signatures, canCollect, waiver] = await Promise.all([
      listCustomerSignatures(db, customer.id),
      hasPermission("consents.collect"),
      getLegalDocumentByKind(db, "jump_waiver"),
    ]);
    const published = waiver ? await getPublishedVersion(db, waiver.id) : null;
    const atStation = staff?.session.method === "pin" && Boolean(staff.session.deviceId);
    consents = (
      <ConsentsSection
        customerId={customer.id}
        canSignHere={canCollect && atStation && Boolean(published)}
        signHint={
          !canCollect
            ? undefined
            : !published
              ? "Todavía no hay un deslinde publicado (Legales → Textos legales)."
              : !atStation
                ? "La firma en la tablet se toma desde un puesto del local, operando con PIN."
                : undefined
        }
        members={family.map((member) => ({
          participantId: member.participantId,
          name: `${member.firstName} ${member.lastName}`,
          covered: coverage[member.participantId]?.status === "covered",
        }))}
        signatures={signatures.map((signature) => ({
          id: signature.id,
          documentName: signature.documentName,
          versionNumber: signature.versionNumber,
          signedAtText: formatDateTime(signature.signedAt, timeZone),
          channelText: CHANNEL_LABELS[signature.channel],
          covers: signature.covers,
          anonymousCount: signature.anonymousCount,
          pdfStatus: signature.pdfStatus,
        }))}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={`${customer.firstName} ${customer.lastName}`}
        description="Ficha del cliente y su familia"
        helpTopic="la-ficha-del-cliente-y-su-familia"
      />
      {merged ? (
        <p role="status" className="mb-4 rounded-ui bg-blue-50 p-3 text-base text-blue-900">
          La ficha que buscabas se unió con esta.
        </p>
      ) : null}
      <div className="flex flex-col gap-6">
        <LinkRequestsSection
          atStation={
            currentStaff?.session.method === "pin" && Boolean(currentStaff.session.deviceId)
          }
          requests={linkRequests.map((request) => ({
            id: request.id,
            accountEmail: request.accountEmail,
            whenText: formatDateTime(request.createdAt, timeZone),
          }))}
        />
        <CustomerSummary
          canEdit={canEdit}
          customer={{
            id: customer.id,
            firstName: customer.firstName,
            lastName: customer.lastName,
            documentType: (customer.documentType ?? "dni") as "dni",
            documentNumber: customer.documentNumber ?? "",
            phone: customer.phone ?? "",
            email: customer.email ?? "",
            birthDate: customer.birthDate ?? "",
            notes: customer.notes ?? "",
            hasAccount: customer.userId !== null,
          }}
        />
        <AdminFamilySection
          canEdit={canEdit}
          customerId={customer.id}
          customerLastName={customer.lastName}
          family={family}
          badges={badges}
        />
        {canMerge ? (
          <MergeParticipantsPanel
            customerId={customer.id}
            members={family.map((member) => ({
              participantId: member.participantId,
              name: `${member.firstName} ${member.lastName}`,
              detail: member.birthDate
                ? `nació el ${member.birthDate.split("-").reverse().join("/")}`
                : "sin fecha de nacimiento",
            }))}
            suggestion={(() => {
              const [pair] = possibleDuplicateParticipants(family);
              return pair ? [pair[0].participantId, pair[1].participantId] : null;
            })()}
          />
        ) : null}
        {consents}
        <BillingSection owner={{ customerId: customer.id }} profiles={billing} canEdit={canEdit} />
        {canMerge ? <MergeCustomerButton customerId={customer.id} /> : null}
        <MarketingSection
          customerId={customer.id}
          canEdit={canEdit}
          choices={choices}
          texts={{
            email: marketingText("email", identity.name),
            whatsapp: marketingText("whatsapp", identity.name),
          }}
          history={history.map((entry) => ({
            id: entry.id,
            channel: entry.channel as "email" | "whatsapp",
            action: entry.action as "opt_in" | "opt_out",
            source: entry.source as MarketingSource,
            whenText: formatDateTime(entry.createdAt, timeZone),
            who: entry.staffFirstName ? `${entry.staffFirstName} ${entry.staffLastName}` : null,
          }))}
        />
      </div>
    </>
  );
}
