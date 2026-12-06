// Reads Supabase settings. The Vercel + Supabase integration sets these names.
// Publishable key is the new name; anon key is the older name. Either works.
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }
  return { url, key };
}

// All game tables live in their own schema so they don't mix with other
// apps in the shared Supabase project.
export const DB_SCHEMA = "epl" as const;
