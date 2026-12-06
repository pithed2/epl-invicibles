import { createClient } from "@/lib/supabase/server";

// GET /api/health: confirms the app can reach the `epl` schema in Supabase.
export async function GET() {
  try {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("runs")
      .select("*", { count: "exact", head: true });
    if (error) {
      return Response.json({ ok: false, db: "error", detail: error.message }, { status: 500 });
    }
    return Response.json({ ok: true, db: "connected", runs: count ?? 0 });
  } catch (e) {
    return Response.json(
      { ok: false, db: "not configured", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
