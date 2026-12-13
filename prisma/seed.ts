import { PrismaClient } from "@prisma/client";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const prisma = new PrismaClient();
const dir = join(process.cwd(), "data", "schemes");

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- seed JSON is loosely shaped
type FieldDef = Record<string, any>;

async function main() {
  const library: Record<string, FieldDef> = JSON.parse(readFileSync(join(dir, "_fields.json"), "utf8"));
  const files = readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("_"));

  for (const file of files) {
    const s = JSON.parse(readFileSync(join(dir, file), "utf8"));
    const fields: FieldDef[] = s.fields.map((f: string | FieldDef) => {
      if (typeof f === "string") {
        if (!library[f]) throw new Error(`${file}: unknown shared field "${f}"`);
        return { key: f, ...library[f] };
      }
      return { ...(library[f.key] ?? {}), ...f };
    });

    const rulesJson = { rules: s.rules, categories: s.categories ?? null, benefit: s.benefit ?? null, summary: s.summary ?? null, criteria: s.criteria ?? null, source: s.source };
    const scheme = await prisma.scheme.upsert({
      where: { code: s.code },
      create: {
        code: s.code, name: s.name, keywords: s.keywords, rulesJson,
        formTemplateUrl: s.formTemplateUrl, requiredFields: fields.map((f) => f.key),
      },
      update: {
        name: s.name, keywords: s.keywords, rulesJson,
        formTemplateUrl: s.formTemplateUrl, requiredFields: fields.map((f) => f.key),
      },
    });

    for (const [i, f] of fields.entries()) {
      const data = {
        order: i,
        formLabel: f.formLabel,
        plainQuestion: f.plainQuestion,
        spokenLabel: f.spokenLabel,
        fieldType: f.fieldType,
        options: f.options ?? undefined,
        config: { min: f.min ?? null, max: f.max ?? null, unit: f.unit ?? null },
        aliases: f.aliases ?? [],
        sensitive: !!f.sensitive,
        shared: !!f.shared,
        minDigits: f.minDigits ?? null,
        maxDigits: f.maxDigits ?? null,
      };
      await prisma.field.upsert({
        where: { schemeId_key: { schemeId: scheme.id, key: f.key } },
        create: { schemeId: scheme.id, key: f.key, ...data },
        update: data,
      });
    }
    // drop fields no longer in the file
    await prisma.field.deleteMany({ where: { schemeId: scheme.id, key: { notIn: fields.map((f) => f.key) } } });
    console.log(`seeded ${s.code}: ${fields.length} fields, ${s.rules.all.length} rules`);
  }
}

main().finally(() => prisma.$disconnect());
