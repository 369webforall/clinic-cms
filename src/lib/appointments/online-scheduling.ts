import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export const SCHEDULING_DISABLED_MESSAGE =
  "Online booking is temporarily unavailable and will be back soon. Please call the clinic.";

export function schedulingDisabledResponse() {
  return NextResponse.json(
    { code: "ONLINE_SCHEDULING_DISABLED", error: SCHEDULING_DISABLED_MESSAGE },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}

export async function lockOnlineScheduling(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ enabled: boolean }[]>`
    SELECT "enabled" FROM "OnlineSchedulingSetting" WHERE "id" = 1 FOR SHARE
  `;
  if (rows.length !== 1) {
    throw new Error("Online scheduling setting is missing");
  }
  return rows[0].enabled;
}
