import { NextResponse } from "next/server";

export async function requirePrimadexAdmin(): Promise<
  { authorized: true; email: string } | { authorized: false; response: NextResponse }
> {
  const { auth } = await import("@/auth");
  const session = await auth();
  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const email = session?.user?.email?.trim().toLowerCase() || "";
  if (!email) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (adminEmails.length > 0 && !adminEmails.includes(email)) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 }),
    };
  }

  return { authorized: true, email };
}
