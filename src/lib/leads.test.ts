import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { getLeadsPage, listLeads } from "./leads";

test("lead pagination accepts positive bounded page numbers only", () => {
  assert.equal(getLeadsPage("2"), 2);
  for (const value of [undefined, "0", "-1", "1.5", "1x", "9007199254740991", ["2"]]) {
    assert.equal(getLeadsPage(value), 1);
  }
});

test("lists and paginates leads from the marketing database", {
  skip: !process.env.LEADS_TEST_DATABASE_URL,
}, async () => {
  const url = process.env.LEADS_TEST_DATABASE_URL;
  assert.ok(url);
  const schema = `leads_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new PrismaClient({ datasourceUrl: url });
  const previousUrl = process.env.MARKETING_DATABASE_URL;
  const testUrl = new URL(url);
  let created = false;
  testUrl.searchParams.set("schema", schema);
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    await admin.$executeRawUnsafe(`
      CREATE TABLE "${schema}".leads (
        id uuid PRIMARY KEY, name varchar(161) NOT NULL, phone varchar(40) NOT NULL,
        summary varchar(120) NOT NULL, source varchar(40) NOT NULL,
        consent_at timestamptz NOT NULL, created_at timestamptz NOT NULL
      )
    `);
    await admin.$executeRawUnsafe(`
      INSERT INTO "${schema}".leads
      SELECT gen_random_uuid(), 'Synthetic lead ' || n, '000', 'Test', 'test',
             now(), now() + n * interval '1 second'
      FROM generate_series(1, 51) n
    `);
    process.env.MARKETING_DATABASE_URL = testUrl.toString();
    const first = await listLeads(1);
    const second = await listLeads(2);
    assert.equal(first.leads.length, 50);
    assert.equal(first.hasNext, true);
    assert.equal(first.leads[0].name, "Synthetic lead 51");
    assert.equal(second.leads.length, 1);
    assert.equal(second.leads[0].name, "Synthetic lead 1");
    assert.equal(second.hasNext, false);
  } finally {
    const globalForLeads = globalThis as typeof globalThis & { leadsPrisma?: PrismaClient };
    await globalForLeads.leadsPrisma?.$disconnect();
    delete globalForLeads.leadsPrisma;
    if (previousUrl === undefined) delete process.env.MARKETING_DATABASE_URL;
    else process.env.MARKETING_DATABASE_URL = previousUrl;
    if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.$disconnect();
  }
});
