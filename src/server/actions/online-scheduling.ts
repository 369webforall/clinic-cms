"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function setOnlineScheduling(enabled: boolean) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { success: false as const, error: "Only administrators can change online scheduling." };
  }
  if (typeof enabled !== "boolean") {
    return { success: false as const, error: "Invalid scheduling setting." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.onlineSchedulingSetting.update({ where: { id: 1 }, data: { enabled } });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "UPDATE_ONLINE_SCHEDULING",
          entity: "OnlineSchedulingSetting",
          entityId: "1",
          details: { enabled },
        },
      });
    }, { maxWait: 5_000, timeout: 20_000 });
    revalidatePath("/admin");
    return { success: true as const };
  } catch (error) {
    console.error("Failed to update online scheduling", error);
    return { success: false as const, error: "Could not update online scheduling. Please try again." };
  }
}
