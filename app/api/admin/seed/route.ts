import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { seedBatch, seedStatus } from "@/lib/seed/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;
  // Compared as fixed-length digests, so response time gives nothing away about the secret.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(request.headers.get("x-admin-secret") ?? ""), digest(secret));
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = await seedStatus();
  return NextResponse.json(status);
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const report = await seedBatch(20);
    return NextResponse.json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Seed failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
