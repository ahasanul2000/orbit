// [KNOWLEDGE-CONTEXT · Ahasanul] What the AI reads from the knowledge base. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const searchChunks = vi.hoisted(() => vi.fn());
vi.mock("@/lib/embedding.server", () => ({ searchChunks }));

import {
  addAfterInstructions,
  FULL_CONTEXT_CHARS,
  joinChunks,
  knowledgeContext,
  pickForQuestion,
  wordRanking,
  withinBudget,
} from "../context.server";
import { soundKey, soundKeys } from "../sound";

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

describe("soundKey", () => {
  it("is the same in Bangla and in English letters", () => {
    for (const [bn, en] of [
      ["পরশুরাম", "parshuram"],
      ["পরশুরাম", "porshuram"],
      ["ফেনী", "feni"],
      ["ময়মনসিংহ", "mymensingh"],
      ["কিশোরগঞ্জ", "kishoreganj"],
      ["চট্টগ্রাম", "chattogram"],
      ["ব্রাহ্মণবাড়িয়া", "brahmanbaria"],
      ["ঈশ্বরদী", "ishwardi"],
      ["কুমিল্লা", "comilla"],
      ["ঠাকুরগাঁও", "thakurgaon"],
      ["বগুড়া", "bogura"],
    ]) {
      expect(soundKey(bn), `${bn} / ${en}`).toBe(soundKey(en));
    }
  });

  it("also gives the sound without a common ending", () => {
    expect(soundKeys("ফেনীর")).toContain(soundKey("feni"));
    expect(soundKeys("parshuramer")).toContain(soundKey("পরশুরাম"));
  });

  it("leaves out sounds too short to mean anything, and plain numbers", () => {
    expect(soundKeys("ke")).toEqual([]);
    expect(soundKeys("2024")).toEqual([]);
  });
});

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
    expect(knowledge?.text).toContain("### Maximo\nMahindra Maximo");
    expect(knowledge?.text).not.toMatch(/\[\d+\]/);
  });

  // [KNOWLEDGE-IMAGES · Ahasanul]
  it("searches a large one for what the customer's photo shows", async () => {
    searchChunks.mockResolvedValue([]);
    const photoWords = vi.fn().mockResolvedValue("Mahindra Maximo pickup");
    await knowledgeContext({
      orbit: orbit(FULL_CONTEXT_CHARS),
      agentId: "ag",
      query: "দাম কত?",
      photoWords,
    });
    expect(searchChunks.mock.calls[0][0].query).toBe("দাম কত?\nMahindra Maximo pickup");
  });

  it("doesn't ask what the photo shows when the knowledge base is read whole", async () => {
    const photoWords = vi.fn();
    await knowledgeContext({ orbit: orbit(), agentId: "ag", query: "দাম কত?", photoWords });
    expect(photoWords).not.toHaveBeenCalled();
  });

  it("returns null without linked knowledge", async () => {
    expect(await knowledgeContext({ orbit: fakeOrbit({}), agentId: "ag", query: "x" })).toBeNull();
  });
});

describe("search of a large knowledge base", () => {
  // A contacts list: every chunk looks alike, only the names differ.
  const area = (name: string, phone: string) => ({
    source_id: "contacts",
    content: `এলাকা: ${name} — প্রতিনিধির নম্বর: ${phone}\nএলাকা: অন্য থানা — প্রতিনিধির নম্বর: 0000`,
  });
  const chunks = [
    area("নকলা (Nakla), শেরপুর", "01700-767927"),
    area("শ্রীবরদী (Sreebardi), শেরপুর", "01700-767927"),
    area("হবিগঞ্জ সদর (Habiganj Sadar)", "01322-845194"),
    area("মিরপুর থানা (Mirpur)", "01704-123934"),
    area("ময়মনসিংহ সদর (Mymensingh Sadar)", "01700-111111"),
    ...Array.from({ length: 10 }, (_, i) => area(`থানা ${i}`, `01800-00000${i}`)),
  ];

  it("finds the chunk naming a rare word, whatever the common words", () => {
    expect(wordRanking(chunks, "শ্রীবরদী (শেরপুর) প্রতিনিধির সাথে যোগাযোগ")[0]).toBe(chunks[1]);
  });

  it("finds a word with another ending or a typo", () => {
    expect(wordRanking(chunks, "হবিগঞ্জ সদরের নাম্বার দিন")[0]).toBe(chunks[2]);
    expect(wordRanking(chunks, "mymensingg area te jara ase")[0]).toBe(chunks[4]);
  });

  it("counts a word most chunks have for nothing", () => {
    expect(wordRanking(chunks, "প্রতিনিধির নম্বর")).toEqual([]);
  });

  it("gives the word match even when meaning ranks it low", () => {
    const meaning = chunks.map((c, i) => ({ ...c, similarity: 0.5 - i * 0.01 })).reverse();
    const picked = pickForQuestion({ chunks, meaning, query: "শ্রীবরদী", recent: [] });
    expect(picked[0]).toBe(chunks[1]);
  });

  it("stays within the size limit and keeps every source's best", () => {
    const big = Array.from({ length: 30 }, (_, i) => ({
      source_id: "big",
      content: `${i}`.padEnd(1000, "x"),
    }));
    const price = { source_id: "price", content: "Supro 13,30,000" };
    const picked = withinBudget([...big, price]);
    expect(picked.reduce((n, r) => n + r.content.length, 0)).toBeLessThanOrEqual(16_000);
    expect(picked).toContain(price);
  });
});

// [KNOWLEDGE-CONTEXT · Ahasanul] Bangla written in English letters, and back.
describe("search by sound", () => {
  // Like the real list: Bangla only, many upazilas per line, every line alike.
  const line = (areas: string, phone: string) => ({
    source_id: "tools",
    content: `স্যার, বিস্তারিত জানতে ও কিনতে আমাদের ${areas} প্রতিনিধির সাথে যোগাযোগ করুন।। মোবাইল নাম্বারঃ ${phone}`,
  });
  const feni = line("ফেনী সদর (ফেনী) / পরশুরাম (ফেনী) / ছাগলনাইয়া (ফেনী)", "01700-000001");
  const chunks = [
    feni,
    line("ময়মনসিংহ সদর (ময়মনসিংহ) / গৌরীপুর (ময়মনসিংহ)", "01700-000002"),
    line("শ্রীপুর (গাজীপুর) / কাপাসিয়া (গাজীপুর)", "01700-000003"),
    line("মিরপুর (ঢাকা) / মোহাম্মদপুর (ঢাকা)", "01700-000004"),
    line("সিলেট সদর (সিলেট) / বিশ্বনাথ (সিলেট)", "01700-000005"),
    ...Array.from({ length: 10 }, (_, i) => line(`থানা ${i} (জেলা ${i})`, `01800-00000${i}`)),
  ];
  const first = (q: string) => wordRanking(chunks, q)[0]?.content;

  it("finds a Bangla place asked in Banglish or English", () => {
    expect(first("parshuram , feni")).toBe(feni.content);
    expect(first("porshuram feni te dealer ke?")).toBe(feni.content);
    expect(first("Parshuram Feni representative number")).toBe(feni.content);
    expect(first("mymensingh sadar")).toContain("01700-000002");
    expect(first("gazipur sreepur e ke ache")).toContain("01700-000003");
    expect(first("sylhet")).toContain("01700-000005");
  });

  it("still finds it in Bangla, with an ending", () => {
    expect(first("ফেনীর পরশুরামে কে আছে")).toBe(feni.content);
  });

  it("finds English letters asked in Bangla", () => {
    const products = [
      { source_id: "p", content: "Product Name: ACI Hammer Drill 13 mm, Price: 2,960 TAKA" },
      ...Array.from({ length: 6 }, (_, i) => ({
        source_id: "p",
        content: `Product Name: Scale ${i}`,
      })),
    ];
    expect(wordRanking(products, "ড্রিল এর দাম কত")[0]).toBe(products[0]);
  });

  it("gives the Feni line within the size limit", () => {
    const picked = pickForQuestion({ chunks, meaning: [], query: "parshuram feni", recent: [] });
    expect(picked).toContain(feni);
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
