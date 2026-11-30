import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

// Always load script.js/.env, even when the server is started from the project root
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const supabaseUrl = process.env.SUPABASE_URL?.trim();
// A secret key (sb_secret_...) is safer for a backend; the publishable/anon key also works
const supabaseKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ""
).trim();

if (!supabaseUrl || !supabaseKey) {
    throw new Error(
        "Supabase credentials are missing. Add SUPABASE_URL and SUPABASE_ANON_KEY to script.js/.env"
    );
}

export const supabase = createClient(supabaseUrl, supabaseKey);

console.log("Supabase client initialized successfully.");
