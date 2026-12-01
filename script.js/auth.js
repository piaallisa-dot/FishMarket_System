import crypto from "crypto";
import { supabase } from "./supabase.js";

// =====================================================
// PASSWORDS (scrypt hashing, built into Node.js)
// The real password is never saved, only a hash of it.
// =====================================================

export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");
    return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
    const [scheme, salt, hash] = String(stored || "").split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;

    const test = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    return expected.length === test.length && crypto.timingSafeEqual(expected, test);
}

// =====================================================
// LOGIN TOKENS (signed, expire after 7 days)
// =====================================================

const SESSION_SECRET =
    process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

if (!process.env.SESSION_SECRET) {
    console.log(
        "Tip: add SESSION_SECRET=any-long-random-text to script.js/.env " +
        "so users stay logged in after the server restarts."
    );
}

const TOKEN_DAYS = 7;

function sign(data) {
    return crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
}

export function createToken(payload) {
    const body = Buffer.from(JSON.stringify({
        ...payload,
        exp: Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000
    })).toString("base64url");

    return `${body}.${sign(body)}`;
}

export function readToken(token) {
    const [body, signature] = String(token || "").split(".");
    if (!body || !signature) return null;

    const expected = sign(body);
    if (
        expected.length !== signature.length ||
        !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
    ) {
        return null;
    }

    try {
        const payload = JSON.parse(Buffer.from(body, "base64url").toString());
        return payload.exp > Date.now() ? payload : null;
    } catch {
        return null;
    }
}

// =====================================================
// USER HELPERS
// =====================================================

// Remove private fields before sending a user to the browser
export function publicUser(row) {
    if (!row) return null;
    const {
        password_hash,
        reset_code_hash,
        reset_expires_at,
        reset_attempts,
        id_image_path,
        ...safe
    } = row;
    return { ...safe, has_valid_id: Boolean(id_image_path) };
}

// Express middleware: figures out who is calling (or rejects)
// Usage: requireAuth()               -> any logged-in user or admin
//        requireAuth(["admin"])      -> admin only
//        requireAuth(["seller"])     -> sellers only
export function requireAuth(allowedRoles) {
    return async (req, res, next) => {
        const header = req.headers.authorization || "";
        const payload = readToken(header.replace(/^Bearer\s+/i, ""));

        if (!payload) {
            return res.status(401).json({ error: "Please log in again." });
        }

        if (payload.role === "admin") {
            req.auth = { role: "admin", user: null };
        } else {
            // Always read the latest account, so admin approval applies right away
            const { data: user, error } = await supabase
                .from("app_users")
                .select("*")
                .eq("id", payload.uid)
                .maybeSingle();

            if (error) {
                return res.status(500).json({ error: error.message });
            }

            if (!user) {
                return res.status(401).json({ error: "Account not found. Please log in again." });
            }

            req.auth = { role: user.role, user };
        }

        if (allowedRoles && !allowedRoles.includes(req.auth.role)) {
            return res.status(403).json({ error: "You are not allowed to do this." });
        }

        next();
    };
}
