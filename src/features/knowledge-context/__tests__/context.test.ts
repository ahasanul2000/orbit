// [KNOWLEDGE-CONTEXT · Ahasanul] What the AI reads from the knowledge base. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const searchChunks = vi.hoisted(() => vi.fn());
vi.mock("@/lib/embedding.server", () => ({ searchChunks }));

import {
  addAfterInstructions,
  FULL_CONTEXT_CHARS,
  joinChunks,
  knowledgeContext,
  pickMatches,
} from "../context.server";

/** A tiny stand-in for the orbit query builder over fixed tables. */
function fakeOrbit(tables: Record<string, Record<string, unknown>[]>) {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const q = {
        select: () => q,
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), q),
        in: (col: string, vs: unknown[]) => ((rows = rows.filter((r) => vs.includes(r[col]))), q),
        limit: () => q,
        then: (ok: (r: { data: unknown[] }) => unknown) => ok({ data: rows }),
      };
      return q;
    },
  };
}

const contacts = "নকলা (শেরপুর) প্রতিনিধি: 01700-767927\n\nগুলশান থানা প্রতিনিধি: 01704-123934";
const maximo = "Mahindra Maximo (800 kg) price: 11,70,000 taka";

beforeEach(() => searchChunks.mockReset());

describe("joinChunks", () => {
  it("drops the overlap the knowledge base repeats at the start of each chunk", () => {
    const a = "A".repeat(200);
    const b = a.slice(-120) + "BBBB";
    expect(
      joinChunks([
        { source_id: "s", ord: 1, content: b },
        { source_id: "s", ord: 0, content: a },
      ]),
    ).toBe(`${a}\n\nBBBB`);
  });
});

describe("knowledgeContext", () => {
  const orbit = (extraChars = 0) =>
    fakeOrbit({
      agent_knowledge_sources: [
        { agent_id: "ag", source_id: "c" },
        { agent_id: "ag", source_id: "m" },
      ],
      knowledge_sources: [
        { id: "c", title: "MAHINDRA CONTACT" },
        { id: "m", title: "Maximo" },
      ],
      knowledge_chunks: [
        { source_id: "c", ord: 0, content: contacts + "x".repeat(extraChars) },
        { source_id: "m", ord: 0, content: maximo },
      ],
    });

  it("gives a small knowledge base whole, every source, without searching", async () => {
    const knowledge = await knowledgeContext({
      orbit: orbit(),
      agentId: "ag",
      query: "ম্যাক্সিমোর দাম কত?",
    });
    expect(knowledge?.whole).toBe(true);
    const text = knowledge?.text;
    expect(text).toContain("### MAHINDRA CONTACT");
    expect(text).toContain("01700-767927");
    expect(text).toContain("### Maximo");
    expect(text).toContain("11,70,000");
    expect(searchChunks).not.toHaveBeenCalled();
  });

  it("searches a large one with the recent messages", async () => {
    searchChunks.mockResolvedValue([
      { id: "1", source_id: "c", content: "contacts…", similarity: 0.5 },
      { id: "2", source_id: "m", content: maximo, similarity: 0.2 },
    ]);
    const knowledge = await knowledgeContext({
      orbit: orbit(FULL_CONTEXT_CHARS),
      agentId: "ag",
      query: "ক্রেডিট প্রাইস",
      recent: ["hi", "Maximo dekhchi", "ar?"],
    });
    expect(searchChunks.mock.calls[0][0].query).toBe("Maximo dekhchi\nar?\nক্রেডিট প্রাইস");
    expect(knowledge?.whole).toBe(false);
    expect(knowledge?.text).toContain("(Maximo) Mahindra Maximo");
  });

  it("returns null without linked knowledge", async () => {
    expect(await knowledgeContext({ orbit: fakeOrbit({}), agentId: "ag", query: "x" })).toBeNull();
  });
});

describe("pickMatches", () => {
  it("keeps every source's best match even when one big source fills the top", () => {
    const big = Array.from({ length: 10 }, (_, i) => ({
      source_id: "big",
      similarity: 0.5 - i * 0.01,
    }));
    const picked = pickMatches([
      ...big,
      { source_id: "price", similarity: 0.2 },
      { source_id: "noise", similarity: 0.05 },
    ]);
    expect(picked.filter((p) => p.source_id === "big")).toHaveLength(6);
    expect(picked.some((p) => p.source_id === "price")).toBe(true);
    expect(picked.some((p) => p.source_id === "noise")).toBe(false);
  });
});

describe("addAfterInstructions", () => {
  it("puts a note after the leading system messages, before the conversation", () => {
    const messages = [
      { role: "system", content: "knowledge" },
      { role: "system", content: "prompt" },
      { role: "user", content: "hi" },
    ];
    addAfterInstructions(messages, { role: "system", content: "catalog" });
    expect(messages.map((m) => m.content)).toEqual(["knowledge", "prompt", "catalog", "hi"]);
  });
});
