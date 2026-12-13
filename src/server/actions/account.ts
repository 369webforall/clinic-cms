"use server";

import { compare, hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { changePasswordSchema } from "@/lib/validations/doctors";

export type ActionResult =
  | { success: true }
  | { success: false; error: string };

export async function changeOwnPassword(
  raw: unknown
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };

  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password details",
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { passwordHash: true, isActive: true },
    });
    if (!user?.isActive) {
      return { success: false, error: "Account is not active" };
    }

    const currentMatches = await compare(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!currentMatches) {
      return { success: false, error: "Current password is incorrect" };
    }

    const newMatches = await compare(
      parsed.data.newPassword,
      user.passwordHash
    );
    if (newMatches) {
      return {
        success: false,
        error: "Choose a new password different from your current password",
      };
    }

    const passwordHash = await hash(parsed.data.newPassword, 12);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: session.user.id },
        data: { passwordHash, updatedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CHANGE_PASSWORD",
          entity: "User",
          entityId: session.user.id,
        },
      });
    });

    revalidatePath("/account/password");
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Failed to change password" };
  }
}
