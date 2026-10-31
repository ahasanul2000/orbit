// [KNOWLEDGE-IMAGES · Ahasanul] A reply in the agent playground: its text,
// with the knowledge base photos it sends shown under it, as the customer
// will get them. Tags not yet complete while streaming are hidden.
import { useKnowledgeSources } from "@/hooks/use-knowledge";

import { IMAGE_KIND, photoCode, readReplyTags } from "../types";

export function ReplyWithPhotos({ text }: { text: string }) {
  const { data: sources = [] } = useKnowledgeSources();
  const { text: clean, codes, handover } = readReplyTags(text.replace(/\[[a-z]*:?[0-9a-f]*$/i, ""));
  const photos = codes
    .map((code) => sources.find((s) => s.kind === IMAGE_KIND && s.url && photoCode(s.id) === code))
    .filter((s) => s !== undefined);
  return (
    <>
      {clean}
      {handover && (
        <span className="mt-1 block text-xs italic text-muted-foreground">
          (Handed over to the team)
        </span>
      )}
      {photos.map((p) => (
        <img
          key={p.id}
          src={p.url!}
          alt={p.title}
          title={p.title}
          className="mt-2 max-h-56 rounded-lg border object-contain"
        />
      ))}
    </>
  );
}
