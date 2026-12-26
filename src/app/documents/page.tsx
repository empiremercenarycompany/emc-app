import { GenuineSeal } from "@/components/genuine-seal";
import { SealedDocument } from "@/components/sealed-document";
import { WorldNav } from "@/components/world-nav";
import { Page } from "@/components/ui";
import { COMPANY_DOCUMENTS } from "@/lib/documents";

export default function DocumentsPage() {
  const factions = [...new Set(COMPANY_DOCUMENTS.map((document) => document.seal.factionId))];
  return (
    <Page inWorld title="Notices" lede="What the Company has signed." leading={<WorldNav />}>
      {COMPANY_DOCUMENTS.map((document) => (
        <SealedDocument key={document.id} document={document} />
      ))}
      {factions.map((factionId) => (
        <GenuineSeal key={factionId} factionId={factionId} framed />
      ))}
    </Page>
  );
}
