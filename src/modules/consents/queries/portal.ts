import {
  coverageBadge,
  coverageFor,
  getLegalDocumentByKind,
  getPublishedVersion,
  needsSignature,
} from "@/core/consents";
import type { DbExecutor } from "@/core/db/client";
import type { FamilyMember } from "@/core/customers";

/**
 * El estado del consentimiento de una familia, para el portal: cada uno con su etiqueta y quiénes
 * tienen que firmar. Sin el módulo o sin deslinde publicado, no hay nada que mostrar.
 */
export async function familyConsentStatus(
  db: DbExecutor,
  family: FamilyMember[],
  timeZone: string,
) {
  const document = await getLegalDocumentByKind(db, "jump_waiver");
  const version = document ? await getPublishedVersion(db, document.id) : null;
  if (!document || !version) return { version: null, document: null, members: [], pending: [] };
  const coverage = await coverageFor(
    db,
    family.map((member) => member.participantId),
  );
  const members = family.map((member) => ({
    participantId: member.participantId,
    name: `${member.firstName} ${member.lastName}`,
    covered: coverage[member.participantId]?.status === "covered",
    badge: coverage[member.participantId]
      ? coverageBadge(coverage[member.participantId], timeZone)
      : null,
    needs: coverage[member.participantId] ? needsSignature(coverage[member.participantId]) : false,
  }));
  return {
    document,
    version,
    members,
    pending: members.filter((member) => member.needs),
  };
}
