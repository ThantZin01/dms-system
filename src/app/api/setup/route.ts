import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function GET(req: Request) {
  try {
    // Delete existing admin account and user
    await prisma.account.deleteMany({
      where: {
        user: {
          OR: [{ username: "admin" }, { email: "admin@dms.local" }, { email: "admin@dorm.com" }],
        },
      },
    });
    await prisma.user.deleteMany({
      where: {
        OR: [{ username: "admin" }, { email: "admin@dms.local" }, { email: "admin@dorm.com" }],
      },
    });

    // Use better auth to create the admin user with username
    const response = await auth.api.signUpEmail({
      body: {
        email: "admin@dms.local",
        username: "admin",
        password: "password123",
        name: "System Admin",
      },
      headers: req.headers,
    });

    if (response?.user?.id) {
      await prisma.user.update({
        where: { id: response.user.id },
        data: { role: "ADMIN", username: "admin" },
      });
    }

    return NextResponse.json({ success: true, data: response });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, stack: error.stack });
  }
}
