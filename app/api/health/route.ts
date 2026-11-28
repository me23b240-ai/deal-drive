import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/db/client";

export const dynamic = "force-dynamic";

/** Temporary diagnostic. It reports which settings exist (never their values) and a few row counts. Delete it afterwards. */
export async function GET() {
  const out: Record<string, unknown> = {
    now: new Date().toISOString(),
    vercelEnv: process.env.VERCEL_ENV ?? null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
    },
  };
  try {
    out.supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    out.supabaseHost = null;
  }
  try {
    const sb = getServiceClient();
    const events = await sb.from("events").select("id, name, as_of, is_seed");
    out.events = events.error ? events.error.message : events.data;
    const count = async (table: string) => {
      const r = await sb.from(table).select("id", { count: "exact", head: true }).eq("event_id", "saarang-2027");
      return r.error ? r.error.message : r.count;
    };
    out.saarang = { brands: await count("brands"), deals: await count("deals"), team_members: await count("team_members") };
  } catch (error) {
    out.dbError = error instanceof Error ? error.message : String(error);
  }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}