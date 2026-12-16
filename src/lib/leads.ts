import { PrismaClient } from "@prisma/client";

export const LEADS_PAGE_SIZE = 50;
export const MAX_LEADS_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / LEADS_PAGE_SIZE);

export function getLeadsPage(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page <= MAX_LEADS_PAGE ? page : 1;
}

type Lead = {
  id: string;
  name: string;
  phone: string;
  summary: string;
  source: string;
  consent_at: Date;
  created_at: Date;
};

const globalForLeads = globalThis as typeof globalThis & {
  leadsPrisma?: PrismaClient;
};

export async function listLeads(page: number) {
  const url = process.env.MARKETING_DATABASE_URL;
  if (!url) throw new Error("Marketing database is not configured");

  const client =
    globalForLeads.leadsPrisma ??
    new PrismaClient({ datasourceUrl: url });
  globalForLeads.leadsPrisma = client;

  const rows = await client.$queryRaw<Lead[]>`
    SELECT id, name, phone, summary, source, consent_at, created_at
    FROM leads
    ORDER BY created_at DESC, id DESC
    LIMIT ${LEADS_PAGE_SIZE + 1} OFFSET ${(page - 1) * LEADS_PAGE_SIZE}
  `;
  return { leads: rows.slice(0, LEADS_PAGE_SIZE), hasNext: rows.length > LEADS_PAGE_SIZE };
}
