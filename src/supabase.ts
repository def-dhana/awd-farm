// @ts-nocheck
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ""
).trim();

export const supabase =
  supabaseUrl.startsWith("http") && supabaseKey
    ? createClient(supabaseUrl, supabaseKey)
    : null;
