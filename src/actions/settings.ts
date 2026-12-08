"use server";

import prisma from "@/lib/db";
import { revalidatePath } from "next/cache";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { z } from "zod";
import { normalizeUsername } from "@/lib/username";

const profileSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  username: z.string().trim().min(1, "Username is required"),
  image: z.string().optional().or(z.literal("")),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(1, "New password is required"),
});

async function getSessionUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    throw new Error("Unauthorized: Not logged in");
  }
  return session.user;
}

export async function updateProfile(data: any) {
  try {
    const user = await getSessionUser();
    
    const parsed = profileSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const normalizedUsername = normalizeUsername(parsed.data.username);

    // Check if username is taken by someone else
    const existing = await prisma.user.findUnique({ where: { username: normalizedUsername } });
    if (existing && existing.id !== user.id) {
      return { success: false, error: "Username is already taken" };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: parsed.data.name,
        username: normalizedUsername,
        image: parsed.data.image || null,
      },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updatePassword(data: any) {
  try {
    const user = await getSessionUser();
    
    const parsed = passwordSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const account = await prisma.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
    });

    if (!account || !account.password) {
      return { success: false, error: "Account configuration error" };
    }

    const isValid = await verifyPassword({ hash: account.password, password: parsed.data.currentPassword });
    if (!isValid) {
      return { success: false, error: "Incorrect current password" };
    }

    const hashedPassword = await hashPassword(parsed.data.newPassword);

    await prisma.account.update({
      where: { id: account.id },
      data: { password: hashedPassword },
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
