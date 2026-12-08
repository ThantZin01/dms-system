import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { notifyUser } from "@/lib/push";

export async function POST() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await notifyUser({
      userId: session.user.id,
      title: "Dormitory MS Alerts Active",
      message:
        "You will now receive direct notifications on this device for your garbage turns, fees, water splits, and shared expenses.",
      url: "/settings",
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Failed to send test notification:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to send test notification" },
      { status: 500 }
    );
  }
}
