
import express from "express";
import cors from "cors";
import { supabase } from "./supabase.js"; // also loads .env
import {
    hashPassword,
    verifyPassword,
    createToken,
    publicUser,
    requireAuth
} from "./auth.js";
import OpenAI from "openai";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";


const app = express();
const PORT = Number(process.env.PORT) || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendPath = path.resolve(__dirname, "..");

// ============================================
// CORS CONFIGURATION
// ============================================

const allowedOrigins = new Set([
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    "http://127.0.0.1:5502",
    "http://localhost:5502",
    ...(process.env.FRONTEND_ORIGIN || "")
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
]);

// Which websites may call this backend:
// - the same address that serves the app (computer, phone on Wi-Fi, or online host)
// - Live Server on this computer or on the same Wi-Fi (ports 5500-5502)
// - anything listed in FRONTEND_ORIGIN in .env
const privateNetworkOrigin =
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

app.use(cors((req, callback) => {
    const origin = req.header("Origin");
    const host = req.header("X-Forwarded-Host") || req.header("Host");
    let sameSite = false;
    try {
        sameSite = Boolean(origin && host && new URL(origin).host === host);
    } catch {
        sameSite = false; // e.g. Origin "null" from a file opened directly
    }

    const allowed =
        !origin ||
        sameSite ||
        allowedOrigins.has(origin) ||
        privateNetworkOrigin.test(origin);

    callback(null, { origin: allowed });
}));

app.use(express.json({ limit: "8mb" })); // room for one catch photo

// ============================================
// FRONTEND STATIC FILES
// ============================================

// Never show backend files, packages or setup files to the browser
app.use((req, res, next) => {
    const blocked =
        /(^|\/)node_modules(\/|$)/i.test(req.path) ||
        /^\/script\.js\/(server|auth|supabase)\.js$/i.test(req.path) ||
        /package(-lock)?\.json$/i.test(req.path) ||
        /\.(sql|md|txt|env|ya?ml)$/i.test(req.path) ||
        /^\/(\.vscode|capacitor\.config\.json)(\/|$)/i.test(req.path) ||
        /^\/(android|www|\.git)(\/|$)/i.test(req.path) ||
        /dockerfile/i.test(req.path);

    if (blocked) return res.status(404).send("Not found");
    next();
});

app.use(express.static(frontendPath, { dotfiles: "ignore" }));

app.get("/", (_req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

// ============================================
// HEALTH CHECK
// ============================================

app.get("/api/health", (_req, res) => {
    res.json({
        status: "success",
        message: "FishMarket Connect backend is running.",
        chatbotConfigured: Boolean(
            process.env.OPENAI_API_KEY &&
            process.env.OPENAI_API_KEY !== "your_api_key_here"
        )
    });
});


app.get("/api/supabase-test", async (_req, res) => {
    try {
        const { data, error } = await supabase
            .from("reports")
            .select("*")
            .limit(1);

        if (error) {
            console.error("Supabase query error:", error.message);

            return res.status(500).json({
                connected: false,
                error: error.message
            });
        }

        return res.json({
            connected: true,
            message: "Supabase database connection successful!",
            sampleData: data
        });

    } catch (error) {
        return res.status(500).json({
            connected: false,
            error: error.message
        });
    }
});

// ============================================
// ACCOUNTS: BUYERS, SELLERS AND ADMIN
// ============================================

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";

const cleanText = (value, max = 120) =>
    String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

const normalizePhone = value => String(value || "").replace(/[\s-]/g, "");

async function findUserBy(column, value) {
    const { data, error } = await supabase
        .from("app_users")
        .select("*")
        .eq(column, value)
        .maybeSingle();

    if (error) throw error;
    return data;
}

// ---------- Valid fisherfolk ID (private bucket "seller-ids") ----------

const SELLER_ID_TYPES = [
    "FishR ID (BFAR Fisherfolk Registration)",
    "Municipal Agriculture Office Certification",
    "Fisherfolk Association / Cooperative ID",
    "Barangay Certification as Fisherfolk",
    "BoatR / Fishing Boat Registration"
];
const ID_BUCKET = "seller-ids";
const MAX_ID_BYTES = 5 * 1024 * 1024; // 5 MB

async function saveSellerId(user, idType, image) {
    const path = `seller-${user.id}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${image.ext}`;

    const { error: uploadError } = await supabase.storage
        .from(ID_BUCKET)
        .upload(path, image.buffer, { contentType: image.type, upsert: false });

    if (uploadError) {
        throw new Error(
            "ID upload failed: " + uploadError.message +
            " (Did you run supabase-update-dec.sql in Supabase?)"
        );
    }

    const oldPath = user.id_image_path;

    const update = {
        id_type: idType,
        id_image_path: path,
        id_submitted_at: new Date().toISOString()
    };

    // A rejected seller who sends a new ID goes back to the waiting list
    if (user.status === "rejected") {
        update.status = "pending";
        update.admin_note = null;
    }

    const { data, error } = await supabase
        .from("app_users")
        .update(update)
        .eq("id", user.id)
        .select()
        .single();

    if (error) {
        await supabase.storage.from(ID_BUCKET).remove([path]);
        throw error;
    }

    if (oldPath) await supabase.storage.from(ID_BUCKET).remove([oldPath]);

    return data;
}

// Short-lived links so only the admin can open ID pictures
async function withIdLinks(users) {
    const paths = users.map(u => u.id_image_path).filter(Boolean);
    const links = {};

    if (paths.length) {
        const { data, error } = await supabase.storage
            .from(ID_BUCKET)
            .createSignedUrls(paths, 60 * 30); // 30 minutes

        if (error) console.warn("Could not make ID links:", error.message);
        (data || []).forEach(item => {
            if (item.signedUrl) links[item.path] = item.signedUrl;
        });
    }

    return users.map(u => ({
        ...publicUser(u),
        id_image_url: u.id_image_path ? links[u.id_image_path] || null : null
    }));
}

// ---------- Email (Brevo, works on Render's free plan) ----------

const EMAIL_ENABLED = Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);

async function sendEmail({ to, name, subject, html, text }) {
    const response = await fetch(process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
            "api-key": process.env.BREVO_API_KEY,
            "content-type": "application/json",
            accept: "application/json"
        },
        body: JSON.stringify({
            sender: {
                name: process.env.EMAIL_FROM_NAME || "FishMarket Connect",
                email: process.env.EMAIL_FROM
            },
            to: [{ email: to, name: name || to }],
            subject,
            htmlContent: html,
            textContent: text
        })
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Email service error (${response.status}) ${detail.slice(0, 200)}`);
    }
}

function randomCode() {
    return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

function temporaryPassword() {
    const letters = "abcdefghjkmnpqrstuvwxyz23456789";
    let out = "";
    for (let i = 0; i < 8; i++) out += letters[crypto.randomInt(0, letters.length)];
    return out;
}

// Create a buyer or seller account
app.post("/api/auth/register", async (req, res) => {
    try {
        const body = req.body || {};
        const role = body.role === "seller" ? "seller" : body.role === "buyer" ? "buyer" : "";

        const account = {
            role,
            username: cleanText(body.username, 30).toLowerCase(),
            email: cleanText(body.email, 120).toLowerCase(),
            full_name: cleanText(body.fullName, 100),
            phone: normalizePhone(body.phone),
            municipality: cleanText(body.municipality, 60),
            barangay: cleanText(body.barangay, 80) || null,
            business_name: role === "buyer" ? cleanText(body.businessName, 100) || null : null,
            fishr_number: role === "seller" ? cleanText(body.fishrNumber, 40) : null,
            boat_name: role === "seller" ? cleanText(body.boatName, 60) || null : null,
            association: role === "seller" ? cleanText(body.association, 100) || null : null,
            // Buyers can start right away; sellers wait for the admin
            status: role === "buyer" ? "approved" : "pending"
        };

        const password = String(body.password || "");

        let problem = "";
        if (!role) problem = "Please choose Buyer or Seller.";
        else if (!/^[a-z0-9_]{3,30}$/.test(account.username)) problem = "Username must be 3–30 letters, numbers or underscores.";
        else if (!/^[^\s@,()]+@[^\s@,()]+\.[^\s@,()]+$/.test(account.email)) problem = "Enter a valid email address.";
        else if (password.length < 6) problem = "Password must be at least 6 characters.";
        else if (account.full_name.length < 3) problem = "Enter your full name.";
        else if (!/^(09|\+639)\d{9}$/.test(account.phone)) problem = "Enter a valid mobile number (e.g. 09171234567).";
        else if (!account.municipality) problem = "Choose your municipality.";
        else if (role === "seller" && !account.barangay) problem = "Enter your barangay.";
        else if (role === "seller" && account.fishr_number.length < 5) problem = "Enter your FishR registration number.";
        else if (role === "seller" && !SELLER_ID_TYPES.includes(body.idType)) problem = "Choose the type of your valid fisherfolk ID.";
        else if (role === "seller" && !body.idPhoto) problem = "Upload a photo of your valid fisherfolk ID.";
        else if (role === "seller" && body.certify !== true) problem = "Please confirm that your details are true.";

        if (problem) return res.status(400).json({ error: problem });

        // Check the ID picture BEFORE creating the account
        let idImage = null;
        if (role === "seller") {
            try {
                idImage = parseImageData(body.idPhoto, MAX_ID_BYTES);
            } catch (error) {
                return res.status(400).json({ error: error.message });
            }
        }

        if (await findUserBy("username", account.username)) {
            return res.status(409).json({ error: "Username already exists." });
        }
        if (await findUserBy("email", account.email)) {
            return res.status(409).json({ error: "Email already registered." });
        }

        const { data, error } = await supabase
            .from("app_users")
            .insert({ ...account, password_hash: hashPassword(password) })
            .select()
            .single();

        if (error) throw error;

        let user = data;

        if (idImage) {
            try {
                user = await saveSellerId(user, body.idType, idImage);
            } catch (uploadError) {
                // Undo the account so the seller can simply try again
                await supabase.from("app_users").delete().eq("id", data.id);
                throw uploadError;
            }
        }

        res.status(201).json({
            token: createToken({ uid: user.id, role: user.role }),
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Register error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Log in with username or email
app.post("/api/auth/login", async (req, res) => {
    try {
        const login = cleanText(req.body?.username, 120).toLowerCase();
        const password = String(req.body?.password || "");

        if (!login || !password) {
            return res.status(400).json({ error: "Please enter your username/email and password." });
        }

        const user =
            (await findUserBy("username", login)) ||
            (await findUserBy("email", login));

        if (!user || !verifyPassword(password, user.password_hash)) {
            return res.status(401).json({ error: "Incorrect username or password." });
        }

        res.json({
            token: createToken({ uid: user.id, role: user.role }),
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Who am I? (also used to check if a seller has been approved)
app.get("/api/auth/me", requireAuth(["buyer", "seller"]), (req, res) => {
    res.json({ user: publicUser(req.auth.user) });
});

// Seller: upload (or replace) the valid fisherfolk ID
app.post("/api/auth/seller-id", requireAuth(["seller"]), async (req, res) => {
    try {
        const idType = req.body?.idType;

        if (!SELLER_ID_TYPES.includes(idType)) {
            return res.status(400).json({ error: "Choose the type of your valid fisherfolk ID." });
        }

        let image;
        try {
            image = parseImageData(req.body?.idPhoto, MAX_ID_BYTES);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        const user = await saveSellerId(req.auth.user, idType, image);
        res.json({ user: publicUser(user) });
    } catch (error) {
        console.error("Seller ID error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Logged-in user: change password
app.post("/api/auth/change-password", requireAuth(["buyer", "seller"]), async (req, res) => {
    const current = String(req.body?.currentPassword || "");
    const next = String(req.body?.newPassword || "");
    const user = req.auth.user;

    if (!verifyPassword(current, user.password_hash)) {
        return res.status(400).json({ error: "Your current password is incorrect." });
    }
    if (next.length < 6) {
        return res.status(400).json({ error: "New password must be at least 6 characters." });
    }

    const { error } = await supabase
        .from("app_users")
        .update({ password_hash: hashPassword(next) })
        .eq("id", user.id);

    if (error) return res.status(500).json({ error: error.message });
    res.json({ ok: true });
});

// Forgot password, step 1: send a 6-digit code to the account's email
app.post("/api/auth/forgot-password", async (req, res) => {
    if (!EMAIL_ENABLED) {
        return res.status(503).json({
            emailEnabled: false,
            error: "Password reset by email is not set up yet. Please contact the administrator to reset your password."
        });
    }

    const genericReply = {
        ok: true,
        message: "If an account matches, we sent a 6-digit code to its email. Check your inbox and spam folder."
    };

    try {
        const login = cleanText(req.body?.login, 120).toLowerCase();
        if (!login) return res.status(400).json({ error: "Enter your username or email." });

        const user = (await findUserBy("username", login)) || (await findUserBy("email", login));
        if (!user) return res.json(genericReply);

        // Only one email per minute for the same account
        const lastSent = user.reset_expires_at ? new Date(user.reset_expires_at).getTime() - 15 * 60 * 1000 : 0;
        if (Date.now() - lastSent < 60 * 1000) return res.json(genericReply);

        const code = randomCode();

        const { error } = await supabase
            .from("app_users")
            .update({
                reset_code_hash: hashPassword(code),
                reset_expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
                reset_attempts: 0
            })
            .eq("id", user.id);

        if (error) throw error;

        await sendEmail({
            to: user.email,
            name: user.full_name,
            subject: "Your FishMarket Connect password reset code",
            text: `Hi ${user.full_name},\n\nYour password reset code is ${code}. It expires in 15 minutes.\n\nIf you did not ask for this, you can ignore this email.`,
            html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#172333">
                <h2 style="color:#087caf;margin-bottom:4px">FishMarket Connect</h2>
                <p>Hi ${user.full_name.replace(/[<>&]/g, "")},</p>
                <p>Your password reset code is:</p>
                <p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#079bd5;margin:16px 0">${code}</p>
                <p>This code expires in <b>15 minutes</b>.</p>
                <p style="color:#748294;font-size:13px">If you did not ask for this, you can ignore this email. Your password will not change.</p>
            </div>`
        });

        res.json(genericReply);
    } catch (error) {
        console.error("Forgot password error:", error.message);
        res.status(500).json({ error: "Could not send the code right now. Please try again later." });
    }
});

// Forgot password, step 2: check the code and set a new password
app.post("/api/auth/reset-password", async (req, res) => {
    try {
        const login = cleanText(req.body?.login, 120).toLowerCase();
        const code = String(req.body?.code || "").replace(/\s/g, "");
        const next = String(req.body?.newPassword || "");

        if (next.length < 6) {
            return res.status(400).json({ error: "New password must be at least 6 characters." });
        }

        const user = (await findUserBy("username", login)) || (await findUserBy("email", login));
        const invalid = () => res.status(400).json({ error: "The code is wrong or has expired. Please request a new code." });

        if (
            !user ||
            !user.reset_code_hash ||
            !user.reset_expires_at ||
            new Date(user.reset_expires_at).getTime() < Date.now() ||
            (user.reset_attempts || 0) >= 5
        ) {
            return invalid();
        }

        if (!/^\d{6}$/.test(code) || !verifyPassword(code, user.reset_code_hash)) {
            await supabase
                .from("app_users")
                .update({ reset_attempts: (user.reset_attempts || 0) + 1 })
                .eq("id", user.id);
            return invalid();
        }

        const { data, error } = await supabase
            .from("app_users")
            .update({
                password_hash: hashPassword(next),
                reset_code_hash: null,
                reset_expires_at: null,
                reset_attempts: 0
            })
            .eq("id", user.id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            token: createToken({ uid: data.id, role: data.role }),
            user: publicUser(data)
        });
    } catch (error) {
        console.error("Reset password error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Admin login (credentials come from .env, or the demo defaults)
app.post("/api/admin/login", (req, res) => {
    const username = String(req.body?.username || "");
    const password = String(req.body?.password || "");

    // Online (Render), the built-in demo password is never accepted
    if (!process.env.ADMIN_PASSWORD && process.env.RENDER) {
        return res.status(503).json({
            error: "Admin login is turned off until ADMIN_PASSWORD is set in Render > Environment."
        });
    }

    if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Invalid administrator username or password." });
    }

    res.json({ token: createToken({ role: "admin" }) });
});

// Admin: list all buyer and seller accounts (no passwords)
app.get("/api/admin/users", requireAuth(["admin"]), async (_req, res) => {
    const { data, error } = await supabase
        .from("app_users")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    res.json(await withIdLinks(data));
});

// Admin: approve or reject a seller
app.patch("/api/admin/users/:id", requireAuth(["admin"]), async (req, res) => {
    const status = req.body?.status;

    if (!["approved", "rejected", "pending"].includes(status)) {
        return res.status(400).json({ error: "Invalid status." });
    }

    if (status === "approved") {
        const target = await findUserBy("id", req.params.id).catch(() => null);

        if (!target) return res.status(404).json({ error: "Account not found." });

        if (target.role === "seller" && !target.id_image_path) {
            return res.status(400).json({
                error: "Cannot approve: this seller has not uploaded a valid fisherfolk ID yet."
            });
        }
    }

    const { data, error } = await supabase
        .from("app_users")
        .update({
            status,
            admin_note: status === "rejected" ? cleanText(req.body?.note, 300) || null : null,
            verified_at: status === "approved" ? new Date().toISOString() : null
        })
        .eq("id", req.params.id)
        .select()
        .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!data) return res.status(404).json({ error: "Account not found." });

    res.json(publicUser(data));
});

// Admin: permanently remove an account that is not eligible
// (also removes the seller's reports, catch photos and ID picture)
app.delete("/api/admin/users/:id", requireAuth(["admin"]), async (req, res) => {
    try {
        const user = await findUserBy("id", req.params.id);
        if (!user) return res.status(404).json({ error: "Account not found." });

        const { data: sellerReports, error: reportsError } = await supabase
            .from("reports")
            .select("id, photo_url")
            .eq("seller_id", user.id);

        if (reportsError) throw reportsError;

        for (const report of sellerReports || []) {
            if (report.photo_url) await removeCatchPhoto(report.photo_url);
        }

        if ((sellerReports || []).length) {
            const { error } = await supabase.from("reports").delete().eq("seller_id", user.id);
            if (error) throw error;
        }

        if (user.id_image_path) {
            await supabase.storage.from(ID_BUCKET).remove([user.id_image_path]);
        }

        const { error } = await supabase.from("app_users").delete().eq("id", user.id);
        if (error) throw error;

        res.json({ deleted: true, removedReports: (sellerReports || []).length });
    } catch (error) {
        console.error("Remove account error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Admin: give a user a temporary password (when they forgot theirs)
app.post("/api/admin/users/:id/reset-password", requireAuth(["admin"]), async (req, res) => {
    try {
        const user = await findUserBy("id", req.params.id);
        if (!user) return res.status(404).json({ error: "Account not found." });

        const password = temporaryPassword();

        const { error } = await supabase
            .from("app_users")
            .update({
                password_hash: hashPassword(password),
                reset_code_hash: null,
                reset_expires_at: null,
                reset_attempts: 0
            })
            .eq("id", user.id);

        if (error) throw error;

        res.json({ temporaryPassword: password });
    } catch (error) {
        console.error("Admin reset password error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// FISH SPECIES LIST
// ============================================

const DEFAULT_FISH = [
    "Bangus", "Tilapia", "Tambakol", "Tulingan", "Galunggong", "Alumahan",
    "Lapu-lapu", "Dalagang-bukid", "Dilis", "Talakitok", "Bisugo", "Tanigue",
    "Tamban", "Hasa-hasa", "Matangbaka", "Bolador", "Salay-salay", "Espada",
    "Bonito", "Saramulyete", "Tunsoy", "Pusit", "Hito", "Dalag", "Carp", "Biya"
];

// Everyone: list of fish (from the fish_species table, or the default list)
app.get("/api/fish", async (_req, res) => {
    const { data, error } = await supabase
        .from("fish_species")
        .select("name")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

    if (error || !data?.length) {
        if (error) console.warn("Fish list fallback:", error.message);
        return res.json(DEFAULT_FISH);
    }

    res.json(data.map(row => row.name));
});

// ============================================
// FISH PRICES (shared: admin edits, everyone sees)
// ============================================

// Starting reference prices (same as supabase-prices.sql), used if the table is missing
const DEFAULT_PRICES = [
    {"fish": "Bangus", "market": "Mamburao", "price": 230, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bangus", "market": "Sablayan", "price": 230, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bangus", "market": "San Jose", "price": 230, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bangus", "market": "Batangas", "price": 230, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tilapia", "market": "Mamburao", "price": 162, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tilapia", "market": "Sablayan", "price": 162, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tilapia", "market": "San Jose", "price": 162, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tilapia", "market": "Batangas", "price": 162, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tambakol", "market": "Mamburao", "price": 268, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tambakol", "market": "Sablayan", "price": 268, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tambakol", "market": "San Jose", "price": 268, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tambakol", "market": "Batangas", "price": 268, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tulingan", "market": "Mamburao", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tulingan", "market": "Sablayan", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tulingan", "market": "San Jose", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tulingan", "market": "Batangas", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Galunggong", "market": "Mamburao", "price": 239, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Galunggong", "market": "Sablayan", "price": 239, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Galunggong", "market": "San Jose", "price": 239, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Galunggong", "market": "Batangas", "price": 220, "source": "PSA Batangas · Aug 2026"},
    {"fish": "Alumahan", "market": "Mamburao", "price": 285, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Alumahan", "market": "Sablayan", "price": 285, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Alumahan", "market": "San Jose", "price": 285, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Alumahan", "market": "Batangas", "price": 285, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Lapu-lapu", "market": "Mamburao", "price": 500, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Lapu-lapu", "market": "Sablayan", "price": 500, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Lapu-lapu", "market": "San Jose", "price": 500, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Lapu-lapu", "market": "Batangas", "price": 500, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalagang-bukid", "market": "Mamburao", "price": 330, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalagang-bukid", "market": "Sablayan", "price": 330, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalagang-bukid", "market": "San Jose", "price": 330, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalagang-bukid", "market": "Batangas", "price": 330, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dilis", "market": "Mamburao", "price": 200, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Dilis", "market": "Sablayan", "price": 200, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Dilis", "market": "San Jose", "price": 200, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Dilis", "market": "Batangas", "price": 200, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Talakitok", "market": "Mamburao", "price": 400, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Talakitok", "market": "Sablayan", "price": 400, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Talakitok", "market": "San Jose", "price": 400, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Talakitok", "market": "Batangas", "price": 400, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Bisugo", "market": "Mamburao", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Bisugo", "market": "Sablayan", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Bisugo", "market": "San Jose", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Bisugo", "market": "Batangas", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Tanigue", "market": "Mamburao", "price": 450, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Tanigue", "market": "Sablayan", "price": 450, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Tanigue", "market": "San Jose", "price": 450, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Tanigue", "market": "Batangas", "price": 450, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Tamban", "market": "Mamburao", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tamban", "market": "Sablayan", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tamban", "market": "San Jose", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Tamban", "market": "Batangas", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Hasa-hasa", "market": "Mamburao", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hasa-hasa", "market": "Sablayan", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hasa-hasa", "market": "San Jose", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hasa-hasa", "market": "Batangas", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Matangbaka", "market": "Mamburao", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Matangbaka", "market": "Sablayan", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Matangbaka", "market": "San Jose", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Matangbaka", "market": "Batangas", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Bolador", "market": "Mamburao", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Bolador", "market": "Sablayan", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Bolador", "market": "San Jose", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Bolador", "market": "Batangas", "price": 200, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Salay-salay", "market": "Mamburao", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka"},
    {"fish": "Salay-salay", "market": "Sablayan", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka"},
    {"fish": "Salay-salay", "market": "San Jose", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka"},
    {"fish": "Salay-salay", "market": "Batangas", "price": 280, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka"},
    {"fish": "Espada", "market": "Mamburao", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Espada", "market": "Sablayan", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Espada", "market": "San Jose", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Espada", "market": "Batangas", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Bonito", "market": "Mamburao", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bonito", "market": "Sablayan", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bonito", "market": "San Jose", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Bonito", "market": "Batangas", "price": 186, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Saramulyete", "market": "Mamburao", "price": 355, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Saramulyete", "market": "Sablayan", "price": 355, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Saramulyete", "market": "San Jose", "price": 355, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Saramulyete", "market": "Batangas", "price": 355, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Tunsoy", "market": "Mamburao", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban"},
    {"fish": "Tunsoy", "market": "Sablayan", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban"},
    {"fish": "Tunsoy", "market": "San Jose", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban"},
    {"fish": "Tunsoy", "market": "Batangas", "price": 134, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban"},
    {"fish": "Pusit", "market": "Mamburao", "price": 351, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Pusit", "market": "Sablayan", "price": 351, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Pusit", "market": "San Jose", "price": 351, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Pusit", "market": "Batangas", "price": 351, "source": "DA Bantay Presyo · Luzon average, Oct–Nov 2026"},
    {"fish": "Hito", "market": "Mamburao", "price": 220, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hito", "market": "Sablayan", "price": 220, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hito", "market": "San Jose", "price": 220, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Hito", "market": "Batangas", "price": 220, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalag", "market": "Mamburao", "price": 300, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalag", "market": "Sablayan", "price": 300, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalag", "market": "San Jose", "price": 300, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Dalag", "market": "Batangas", "price": 300, "source": "BFAR market report · Dec 2025–Jan 2026 (confirm locally)"},
    {"fish": "Carp", "market": "Mamburao", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Carp", "market": "Sablayan", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Carp", "market": "San Jose", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Carp", "market": "Batangas", "price": null, "source": "No official price yet · admin to update"},
    {"fish": "Biya", "market": "Mamburao", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Biya", "market": "Sablayan", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Biya", "market": "San Jose", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"},
    {"fish": "Biya", "market": "Batangas", "price": 300, "source": "BFAR market report · 2025, older data (confirm locally)"}
];

const PRICE_MARKETS = ["Mamburao", "Sablayan", "San Jose", "Batangas"];

function toAppPrice(row) {
    return {
        fish: row.fish,
        market: row.market,
        price: row.price === null || row.price === undefined ? null : Number(row.price),
        status: row.source || "",
        updatedAt: row.updated_at || null
    };
}

// Everyone: fish prices per market
app.get("/api/prices", async (_req, res) => {
    const { data, error } = await supabase
        .from("fish_prices")
        .select("*");

    if (error || !data?.length) {
        if (error) console.warn("Price list fallback:", error.message);
        return res.json(DEFAULT_PRICES.map(toAppPrice));
    }

    res.json(data.map(toAppPrice));
});

// Admin: change one price (or clear it with price = null)
app.put("/api/admin/prices", requireAuth(["admin"]), async (req, res) => {
    const fish = cleanText(req.body?.fish, 60);
    const market = cleanText(req.body?.market, 60);
    const raw = req.body?.price;
    const price = raw === null || raw === "" ? null : Number(raw);

    if (!fish || !PRICE_MARKETS.includes(market)) {
        return res.status(400).json({ error: "Choose a fish and a market." });
    }
    if (price !== null && !(price > 0 && price < 100000)) {
        return res.status(400).json({ error: "Enter a valid price greater than zero." });
    }

    const { data, error } = await supabase
        .from("fish_prices")
        .upsert({
            fish,
            market,
            price,
            source: cleanText(req.body?.source, 120) || "Updated by admin",
            updated_at: new Date().toISOString()
        }, { onConflict: "fish,market" })
        .select()
        .single();

    if (error) {
        console.error("Save price error:", error.message);
        return res.status(500).json({
            error: error.message + " (Did you run supabase-prices.sql in Supabase?)"
        });
    }

    res.json(toAppPrice(data));
});

// ============================================
// CATCH REPORTS AND FISH LISTINGS (SUPABASE)
// ============================================

const REPORT_WITH_SELLER =
    "*, seller:app_users(full_name, municipality, barangay, boat_name, association, status)";

// Supabase uses snake_case names; the app uses the names below
function toAppReport(row) {
    const seller = row.seller || null;

    return {
        id: row.id,
        name: row.name,
        species: row.species,
        quantity: Number(row.quantity),
        price: Number(row.price),
        location: row.location,
        address: row.address,
        date: row.catch_date,
        notes: row.notes,
        createdAt: row.created_at,
        photoUrl: row.photo_url || null,
        contactPhone: row.contact_phone || null,
        sellerId: row.seller_id,
        isAvailable: row.is_available !== false,
        seller: seller && {
            fullName: seller.full_name,
            municipality: seller.municipality,
            barangay: seller.barangay,
            boatName: seller.boat_name,
            association: seller.association,
            verified: seller.status === "approved"
        }
    };
}

async function getReportById(id) {
    const { data, error } = await supabase
        .from("reports")
        .select("*")
        .eq("id", id)
        .maybeSingle();

    if (error) throw error;
    return data;
}

// Seller: own reports. Admin: all reports.
app.get("/api/reports", requireAuth(["seller", "admin"]), async (req, res) => {
    let query = supabase
        .from("reports")
        .select(REPORT_WITH_SELLER)
        .order("created_at", { ascending: false });

    if (req.auth.role === "seller") {
        query = query.eq("seller_id", req.auth.user.id);
    }

    const { data, error } = await query;

    if (error) {
        console.error("Load reports error:", error.message);
        return res.status(500).json({ error: error.message });
    }

    res.json(data.map(toAppReport));
});

// Buyers (and everyone logged in): fish still available from VERIFIED sellers only
app.get("/api/listings", requireAuth(), async (_req, res) => {
    const { data, error } = await supabase
        .from("reports")
        .select(REPORT_WITH_SELLER)
        .eq("is_available", true)
        .not("seller_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(200);

    if (error) {
        console.error("Load listings error:", error.message);
        return res.status(500).json({ error: error.message });
    }

    res.json(
        data
            .filter(row => row.seller?.status === "approved")
            .map(toAppReport)
    );
});

// ---------- Catch photos (Supabase Storage bucket "catch-photos") ----------

const PHOTO_BUCKET = "catch-photos";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

// Check the real file type from its first bytes (not just the name)
function detectImageType(buffer) {
    if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return { ext: "jpg", type: "image/jpeg" };
    }
    if (buffer.length > 8 && buffer.toString("hex", 0, 8) === "89504e470d0a1a0a") {
        return { ext: "png", type: "image/png" };
    }
    if (buffer.length > 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
        return { ext: "webp", type: "image/webp" };
    }
    return null;
}

// Read a picture sent by the browser as "data:image/...;base64,...."
// and check that it really is a JPG, PNG or WEBP image.
function parseImageData(dataUrl, maxBytes = MAX_PHOTO_BYTES) {
    const match = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
    if (!match) throw Object.assign(new Error("The picture could not be read. Please choose another picture."), { status: 400 });

    const buffer = Buffer.from(match[1], "base64");
    if (buffer.length > maxBytes) {
        throw Object.assign(new Error(`The picture is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB).`), { status: 400 });
    }

    const image = detectImageType(buffer);
    if (!image) {
        throw Object.assign(new Error("Only JPG, PNG or WEBP pictures are allowed."), { status: 400 });
    }

    return { buffer, ...image };
}

async function uploadCatchPhoto(photo, sellerId) {
    const image = parseImageData(photo, MAX_PHOTO_BYTES);
    const path = `seller-${sellerId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${image.ext}`;

    const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, image.buffer, { contentType: image.type, upsert: false });

    if (error) {
        throw new Error(
            "Photo upload failed: " + error.message +
            " (Did you run supabase-photos.sql in Supabase?)"
        );
    }

    return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Best effort: remove a photo file when its report is deleted
async function removeCatchPhoto(photoUrl) {
    const marker = `/${PHOTO_BUCKET}/`;
    const index = String(photoUrl || "").indexOf(marker);
    if (index === -1) return;

    const path = decodeURIComponent(photoUrl.slice(index + marker.length));
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    if (error) console.warn("Could not delete photo:", error.message);
}

// Seller: post a new catch (only approved sellers)
app.post("/api/reports", requireAuth(["seller"]), async (req, res) => {
    const seller = req.auth.user;

    if (seller.status !== "approved") {
        return res.status(403).json({
            error: "Your seller account is still waiting for admin verification."
        });
    }

    const body = req.body || {};

    const newReport = {
        seller_id: seller.id,
        name: seller.full_name,
        species: cleanText(body.species, 60),
        quantity: Number(body.quantity),
        price: Number(body.price),
        location: cleanText(body.location, 120),
        address: cleanText(body.address, 200) || null,
        catch_date: body.date,
        notes: cleanText(body.notes, 500) || null,
        contact_phone: normalizePhone(body.contactPhone) || seller.phone,
        is_available: true
    };

    if (!/^(09|\+639)\d{9}$/.test(newReport.contact_phone)) {
        return res.status(400).json({ error: "Enter a valid contact number for buyers (e.g. 09171234567)." });
    }

    if (
        !newReport.species ||
        !newReport.location ||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(newReport.catch_date || "")) ||
        !(newReport.quantity > 0) ||
        !(newReport.price > 0)
    ) {
        return res.status(400).json({ error: "Please complete all fields correctly." });
    }

    // Optional photo of the catch
    if (body.photo) {
        try {
            newReport.photo_url = await uploadCatchPhoto(body.photo, seller.id);
        } catch (error) {
            console.error("Photo error:", error.message);
            return res.status(error.status || 500).json({ error: error.message });
        }
    }

    const { data, error } = await supabase
        .from("reports")
        .insert(newReport)
        .select(REPORT_WITH_SELLER)
        .single();

    if (error) {
        console.error("Save report error:", error.message);
        if (newReport.photo_url) removeCatchPhoto(newReport.photo_url);
        return res.status(500).json({ error: error.message });
    }

    res.status(201).json(toAppReport(data));
});

// Seller (own) or admin: mark a catch as sold / available again
app.patch("/api/reports/:id", requireAuth(["seller", "admin"]), async (req, res) => {
    try {
        const report = await getReportById(req.params.id);

        if (!report) return res.status(404).json({ error: "Report not found." });

        if (req.auth.role === "seller" && report.seller_id !== req.auth.user.id) {
            return res.status(403).json({ error: "You can only change your own reports." });
        }

        const { data, error } = await supabase
            .from("reports")
            .update({ is_available: Boolean(req.body?.isAvailable) })
            .eq("id", report.id)
            .select(REPORT_WITH_SELLER)
            .single();

        if (error) throw error;

        res.json(toAppReport(data));
    } catch (error) {
        console.error("Update report error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// Seller (own) or admin: delete a report
app.delete("/api/reports/:id", requireAuth(["seller", "admin"]), async (req, res) => {
    try {
        const report = await getReportById(req.params.id);

        if (!report) return res.status(404).json({ error: "Report not found." });

        if (req.auth.role === "seller" && report.seller_id !== req.auth.user.id) {
            return res.status(403).json({ error: "You can only delete your own reports." });
        }

        const { error } = await supabase
            .from("reports")
            .delete()
            .eq("id", report.id);

        if (error) throw error;

        if (report.photo_url) await removeCatchPhoto(report.photo_url);

        res.json({ deleted: true });
    } catch (error) {
        console.error("Delete report error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// REPORT DATA HELPERS
// ============================================

function getReportFish(report) {
    return String(
        report.fish ||
        report.species ||
        report.fishSpecies ||
        report.fishType ||
        ""
    ).trim();
}

function getReporter(report) {
    return String(
        report.fisherfolk ||
        report.fisherfolkName ||
        report.fisherman ||
        report.fishermanName ||
        report.name ||
        report.submittedBy ||
        report.reporter ||
        "Unknown fisherfolk"
    ).trim();
}

function getReportDate(report) {
    return (
        report.submittedAt ||
        report.createdAt ||
        report.reportDate ||
        report.date ||
        report.catchDate ||
        ""
    );
}

function getCatchDate(report) {
    return (
        report.catchDate ||
        report.date ||
        report.reportDate ||
        ""
    );
}

function getQuantity(report) {
    return Number(
        report.quantity ??
        report.quantityKg ??
        report.kg ??
        report.weight ??
        report.catchQuantity ??
        0
    );
}

function getReportLocation(report) {
    return String(
        report.location ||
        report.catchLocation ||
        report.address ||
        ""
    ).trim();
}

function getReportBuyer(report) {
    return String(
        report.buyer ||
        report.buyerName ||
        report.buyerCasaOrMarket ||
        report.casa ||
        ""
    ).trim();
}

function getReportPrice(report) {
    return Number(
        report.pricePerKg ??
        report.price ??
        report.sellingPrice ??
        0
    );
}

function getReportTime(report) {
    const value = getReportDate(report);
    const timestamp = new Date(value).getTime();

    return Number.isNaN(timestamp) ? 0 : timestamp;
}

function getLatestReports(reports) {
    return [...reports].sort(
        (a, b) => getReportTime(b) - getReportTime(a)
    );
}

function formatDate(value) {
    if (!value) return "Date not recorded";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric"
    });
}

function getUniqueReporters(reports) {
    return [
        ...new Set(
            reports
                .map(getReporter)
                .filter(name =>
                    name &&
                    name !== "Unknown fisherfolk"
                )
                .map(name => name.toLowerCase())
        )
    ];
}

// ============================================
// LOCAL CHATBOT
// Works even without OpenAI API
// ============================================

function localChatReply(message, context = {}) {
    const q = String(message || "").toLowerCase();

    const liveData = context.liveSystemData || {};
const marketLocations = Array.isArray(liveData.marketLocations)
    ? liveData.marketLocations
    : [];
    // ----------------------------------------
    // READ LIVE SYSTEM DATA
    // ----------------------------------------

    const fishPrices = Array.isArray(liveData.fishPrices)
        ? liveData.fishPrices
        : Array.isArray(context.fishPrices)
            ? context.fishPrices
            : [];

    const buyers = Array.isArray(liveData.buyers)
        ? liveData.buyers
        : Array.isArray(context.buyers)
            ? context.buyers
            : [];

    const reports = Array.isArray(liveData.actualSubmittedReports)
        ? liveData.actualSubmittedReports
        : Array.isArray(context.reports)
            ? context.reports
            : [];

    const money = value =>
        `₱${Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

    const getFishName = row =>
        String(row.fish || row.species || "").trim();

    const getMarket = row =>
        String(
            row.market ||
            row.location ||
            row.address ||
            "Market not listed"
        ).trim();

    const getPrice = row =>
        Number(
            row.pricePerKg ??
            row.price ??
            row.amount ??
            0
        );

    const getBuyerName = buyer =>
        String(buyer.name || buyer.buyerName || "Unnamed buyer");

    const getBuyerAddress = buyer =>
        String(buyer.address || buyer.location || "Address not listed");

    const fishNames = [
        ...new Set(
            fishPrices
                .map(getFishName)
                .filter(Boolean)
        )
    ];

    const matchedFish = fishNames.find(
        name => q.includes(name.toLowerCase())
    );

    const sortedReports = getLatestReports(reports);

    // ========================================
    // BUYING FISH ASSISTANT
    // ========================================

    const isBuyingQuestion =
        /\b(buy|buying|purchase|purchasing|bibili|bumili|bumibili|pabili|mamili|makabili)\b/i.test(q) ||
        /where can i get|where can i find|saan.*(bili|bumili)|saan.*makakuha/.test(q);

    if (isBuyingQuestion) {

        const supportedMarkets = [
            {
                name: "Mamburao",
                aliases: ["mamburao"],
                market: "Mamburao Public Market",
                location: "Mamburao, Occidental Mindoro, Philippines"
            },
            {
                name: "Sablayan",
                aliases: ["sablayan"],
                market: "Sablayan Public Market",
                location: "Sablayan, Occidental Mindoro, Philippines"
            },
            {
                name: "San Jose",
                aliases: ["san jose mindoro", "san jose"],
                market: "San Jose Public Market",
                location: "San Jose, Occidental Mindoro, Philippines"
            },
            {
                name: "Batangas",
                aliases: ["batangas city", "new batangas", "batangas"],
                market: "New Batangas City Public Market",
                location: "Batangas City, Batangas, Philippines"
            }
        ];

        const selectedMarket = supportedMarkets.find(market =>
            market.aliases.some(alias => q.includes(alias))
        );

        const requestedSpecies = fishNames.find(name =>
            q.includes(name.toLowerCase())
        );

        const quantityMatch = q.match(
            /(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|kilogram|kilograms)\b/i
        );

        const quantity = quantityMatch
            ? Number(quantityMatch[1])
            : null;

        let matchingPrices = fishPrices;

        if (selectedMarket) {
            matchingPrices = matchingPrices.filter(row => {
                const location = getMarket(row).toLowerCase();

                return selectedMarket.aliases.some(alias =>
                    location.includes(alias)
                );
            });
        }

        if (requestedSpecies) {
            matchingPrices = matchingPrices.filter(row =>
                getFishName(row).toLowerCase() ===
                requestedSpecies.toLowerCase()
            );
        }

        const matchingBuyers = buyers.filter(buyer => {
            if (!selectedMarket) return true;

            const address = getBuyerAddress(buyer).toLowerCase();

            return selectedMarket.aliases.some(alias =>
                address.includes(alias)
            );
        });

        const availableBuyers = matchingBuyers.filter(buyer =>
            String(buyer.status || "").toLowerCase() === "available"
        );

        let reply = `FISH BUYING ASSISTANCE\n\n`;

        if (selectedMarket) {
            reply += `You can start by checking the ${selectedMarket.market} in ${selectedMarket.location}.\n\n`;
        } else {
            reply += `FishMarket Connect supports these market areas:\n\n`;
            reply += `• Mamburao Public Market – Mamburao, Occidental Mindoro\n`;
            reply += `• Sablayan Public Market – Sablayan, Occidental Mindoro\n`;
            reply += `• San Jose Public Market – San Jose, Occidental Mindoro\n`;
            reply += `• New Batangas City Public Market – Batangas City, Batangas\n\n`;
        }

        if (requestedSpecies) {
            reply += `Fish requested: ${requestedSpecies}\n\n`;
        }

        if (matchingPrices.length) {
            reply += `MATCHING FISH PRICE RECORDS:\n\n`;

            reply += matchingPrices.slice(0, 10).map(row => {
                const price = getPrice(row);
                const market = getMarket(row);

                let line =
                    `• ${getFishName(row)} – ${money(price)}/kg\n  Market: ${market}`;

                if (quantity && price > 0) {
                    line += `\n  Estimated cost for ${quantity} kg: ${money(price * quantity)}`;
                }

                return line;
            }).join("\n\n");

            reply += "\n\n";
        } else {
            reply += `I couldn't find a matching fish price record`;

            if (requestedSpecies) {
                reply += ` for ${requestedSpecies}`;
            }

            if (selectedMarket) {
                reply += ` in ${selectedMarket.name}`;
            }

            reply += `.\n\n`;
        }

        if (availableBuyers.length) {
            reply += `LISTED AVAILABLE BUYERS / CASAS:\n\n`;

            reply += availableBuyers.slice(0, 8).map(buyer =>
                `• ${getBuyerName(buyer)}\n  Address: ${getBuyerAddress(buyer)}`
            ).join("\n\n");

            reply += "\n\n";
        } else {
            reply += `No matching buyers are currently marked as available in the provided records.\n\n`;
        }

        reply += `HOW TO FIND THEM IN FISHMARKET CONNECT:\n`;
        reply += `1. Open the Fish Prices section to compare listed prices.\n`;
        reply += `2. Open Casas / Fish Buyers to review buyer information.\n`;
        reply += `3. Open the Map section to view the supported market locations.\n\n`;

        reply += `Important: Listed prices do not guarantee that fish are physically in stock. Please confirm availability with the seller or market before buying.`;

        if (!requestedSpecies) {
            reply += `\n\nWhat fish species are you looking for? For example: Bangus, Tilapia, Galunggong, or Squid.`;
        } else if (!quantity) {
            reply += `\n\nHow many kilograms of ${requestedSpecies} do you plan to buy? I can estimate the total cost using the listed prices.`;
        }

        return reply;
    }

    // ----------------------------------------
    // GREETINGS
    // ----------------------------------------

    if (/^(hi|hello|hey|good morning|good afternoon|good evening|kumusta|kamusta)\b/.test(q)) {
        return "Hello! I'm the FishMarket Connect AI Assistant. I can help you understand fish prices, buyers, fisherfolk reports, fish production, and system analytics using the available system records.";
    }

    // ----------------------------------------
    // SYSTEM HELP
    // ----------------------------------------

    if (/help|what can you|how to use|features|ano.*(pwede|function)|tulong/.test(q)) {
        return `I'm the FishMarket Connect AI Assistant.

I can help you with:

1. Home Dashboard – highest price, lowest price, total catch, and buyer locations.
2. Fish Price Dashboard – compare fish prices in Mamburao, Sablayan, San Jose, and Batangas.
3. Casas / Fish Buyers – buyer names, addresses, and availability.
4. Fish Market Locations – market and buyer locations.
5. Fish Catch Reports – fisherfolk names, fish species, quantities, dates, and buyers.
6. Analytics – total catch, total reports, average price, total sales, and fish production summaries.

You can ask questions in English, Filipino, or Taglish.`;
    }

    // ----------------------------------------
    // LIST ALL FISH SPECIES
    // ----------------------------------------

    if (
        /list.*(all )?(fish|species)|all fish species|anong mga isda|mga uri ng isda/.test(q)
    ) {
        return fishNames.length
            ? `Fish species currently listed in FishMarket Connect:

${fishNames.map((name, index) => `${index + 1}. ${name}`).join("\n")}

Total listed species: ${fishNames.length}.`
            : "Wala pang fish species records na naipapasa mula sa system.";
    }

    // ----------------------------------------
    // REPORT ANALYSIS
    // ----------------------------------------

    const isReportQuery =
        /report|catch|harvest|analytics|record|submission|nagreport|nag-report|fisherfolk|fisherman|sino ang huling/.test(q);

    const isBangusQuery = /\bbangus\b/.test(q);

    if (isReportQuery && reports.length) {

        const locations = [
            "mamburao",
            "sablayan",
            "san jose",
            "batangas"
        ];

        const requestedLocation = locations.find(location =>
            q.includes(location)
        );

        if (
            requestedLocation &&
            /how many|ilan|number|count|ilang/.test(q) &&
            /fisherfolk|fisherman|reporter|mangingisda/.test(q)
        ) {
            const locationReports = reports.filter(report =>
                getReportLocation(report)
                    .toLowerCase()
                    .includes(requestedLocation)
            );

            const uniqueNames = [
                ...new Map(
                    locationReports
                        .filter(report =>
                            getReporter(report) !== "Unknown fisherfolk"
                        )
                        .map(report => [
                            getReporter(report).toLowerCase(),
                            getReporter(report)
                        ])
                ).values()
            ];

            return `Fisherfolk Report Summary – ${requestedLocation.toUpperCase()}

Total unique fisherfolk: ${uniqueNames.length}
Total submitted reports: ${locationReports.length}

${uniqueNames.length
    ? "Fisherfolk names:\n" +
      uniqueNames.map((name, index) => `${index + 1}. ${name}`).join("\n")
    : "No matching fisherfolk names found in the submitted reports."}

Note: This count uses the location saved in the actual submitted report records.`;
        }

        if (isBangusQuery) {
            const bangusReports = reports.filter(
                report =>
                    getReportFish(report).toLowerCase() === "bangus"
            );

            const bangusReporters = getUniqueReporters(bangusReports);

            const isWhoQuery =
                /sino|who|names|name|list|which fisherfolk/.test(q);

            if (isWhoQuery) {
                if (!bangusReports.length) {
                    return "Walang Bangus reports na nakita sa actual submitted records.";
                }

                return `Bangus Reports (${bangusReports.length}):

${getLatestReports(bangusReports).map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Catch date: ${formatDate(getCatchDate(r))}
   Quantity: ${getQuantity(r)} kg
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}

Number of unique fisherfolk: ${bangusReporters.length}.`;
            }

            return `Bangus Report Summary:

Total Bangus reports: ${bangusReports.length}
Unique fisherfolk reporters: ${bangusReporters.length}
Total Bangus catch: ${bangusReports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg.

${bangusReports.length
    ? "Latest Bangus report: " +
      getReporter(getLatestReports(bangusReports)[0]) +
      " — " +
      formatDate(getCatchDate(getLatestReports(bangusReports)[0]))
    : "No Bangus reports found."}`;
        }

        if (/latest|recent|last report|huling|pinakahuling|sino.*nagreport|who.*reported/.test(q)) {
            const latest = sortedReports[0];

            if (!latest) {
                return "Walang available na catch report.";
            }

            return `Latest Fish Catch Report:

Fisherfolk: ${getReporter(latest)}
Fish species: ${getReportFish(latest) || "Not recorded"}
Quantity: ${getQuantity(latest)} kg
Price per kg: ${money(getReportPrice(latest))}
Catch date: ${formatDate(getCatchDate(latest))}
Report date: ${formatDate(getReportDate(latest))}
Location: ${getReportLocation(latest) || "Not recorded"}
Buyer/Casa: ${getReportBuyer(latest) || "Not recorded"}

This information is based on the latest actual report record provided by FishMarket Connect.`;
        }

        if (/how many reports|ilan.*(report|nagreport)|total reports|number of reports/.test(q)) {
            return `There are ${reports.length} actual fish catch report records in the data provided by FishMarket Connect.`;
        }

        if (matchedFish) {
            const speciesReports = reports.filter(
                report =>
                    getReportFish(report).toLowerCase() === matchedFish.toLowerCase()
            );

            if (!speciesReports.length) {
                return `No actual submitted catch reports were found for ${matchedFish}.`;
            }

            return `${matchedFish} Catch Report Summary:

Total reports: ${speciesReports.length}
Unique fisherfolk: ${getUniqueReporters(speciesReports).length}
Total catch: ${speciesReports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg

Latest records:

${getLatestReports(speciesReports).slice(0, 5).map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Quantity: ${getQuantity(r)} kg
   Catch date: ${formatDate(getCatchDate(r))}
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}`;
        }

        const latest = sortedReports.slice(0, 5);

        return `Fish Catch Reports:

Total actual reports: ${reports.length}
Unique fisherfolk: ${getUniqueReporters(reports).length}
Total recorded catch: ${reports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg

Latest records:

${latest.map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Fish: ${getReportFish(r) || "Not recorded"}
   Quantity: ${getQuantity(r)} kg
   Catch date: ${formatDate(getCatchDate(r))}
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}`;
    }

    if (isReportQuery && !reports.length) {
        return "Wala akong natanggap na actual fish catch report records mula sa system. Siguraduhing ipinapasa ng frontend ang saved reports sa context.liveSystemData.actualSubmittedReports.";
    }

    // ----------------------------------------
    // BUYERS
    // ----------------------------------------

    if (/buyer|buyers|casa|buying station|availability/.test(q)) {
        const available = buyers.filter(
            b => String(b.status || "").toLowerCase() === "available"
        );

        const unavailable = buyers.filter(
            b => String(b.status || "").toLowerCase() === "unavailable"
        );

        if (/unavailable|not available|hindi available/.test(q)) {
            return unavailable.length
                ? `Currently unavailable (${unavailable.length}):

${unavailable.map(b =>
    `• ${getBuyerName(b)} — ${getBuyerAddress(b)}`
).join("\n")}`
                : "No buyers are currently marked unavailable.";
        }

        if (/how many|ilan|total|count/.test(q)) {
            return `Buyer Summary:

Total buyers: ${buyers.length}
Available buyers: ${available.length}
Unavailable buyers: ${unavailable.length}`;
        }

        return available.length
            ? `Available Buyers (${available.length}):

${available.map(b =>
    `• ${getBuyerName(b)} — ${getBuyerAddress(b)}`
).join("\n")}`
            : "I couldn't find available buyer records in the provided system data.";
    }

    // ----------------------------------------
    // FISH PRICE COMPARISON
    // ----------------------------------------

    if (matchedFish) {
        const matches = fishPrices.filter(
            row =>
                getFishName(row).toLowerCase() === matchedFish.toLowerCase()
        );

        if (!matches.length) {
            return `No price records found for ${matchedFish}.`;
        }

        const highest = matches.reduce(
            (a, b) => getPrice(a) >= getPrice(b) ? a : b
        );

        const lowest = matches.reduce(
            (a, b) => getPrice(a) <= getPrice(b) ? a : b
        );

        const isLocationQuestion =
            /where|find|available|saan|makikita|locate|location/.test(q);

        if (isLocationQuestion) {
            return `You can find ${matchedFish} in these listed markets:

${matches.map(row =>
    `• ${getMarket(row)} — ${money(getPrice(row))}/kg`
).join("\n")}

These are market locations listed in FishMarket Connect, not verified fishing grounds.`;
        }

        return `${matchedFish} Prices:

${matches.map(row =>
    `• ${getMarket(row)}: ${money(getPrice(row))} per kg`
).join("\n")}

Highest listed price: ${getMarket(highest)} – ${money(getPrice(highest))}/kg.
Lowest listed price: ${getMarket(lowest)} – ${money(getPrice(lowest))}/kg.

Prices are based on the records provided by FishMarket Connect.`;
    }

    // ----------------------------------------
    // HIGHEST FISH PRICE
    // ----------------------------------------

    if (/highest|most expensive|pinakamahal|mahal/.test(q) && fishPrices.length) {
        const highest = fishPrices.reduce(
            (a, b) => getPrice(a) >= getPrice(b) ? a : b
        );

        return `Highest listed fish price:

Fish: ${getFishName(highest)}
Market: ${getMarket(highest)}
Price: ${money(getPrice(highest))}/kg`;
    }

    // ----------------------------------------
    // LOWEST FISH PRICE
    // ----------------------------------------

    if (/lowest|cheapest|pinakamura|mura/.test(q) && fishPrices.length) {
        const lowest = fishPrices.reduce(
            (a, b) => getPrice(a) <= getPrice(b) ? a : b
        );

        return `Lowest listed fish price:

Fish: ${getFishName(lowest)}
Market: ${getMarket(lowest)}
Price: ${money(getPrice(lowest))}/kg`;
    }

    // ----------------------------------------
    // GENERAL FISH PRICE INFORMATION
    // ----------------------------------------

    if (/price|presyo|magkano|market|fish|isda/.test(q) && fishPrices.length) {
        return `FishMarket Connect currently has ${fishPrices.length} fish price records.

Listed fish: ${fishNames.join(", ")}.

Please specify a fish species or market for a more detailed comparison.`;
    }

    // ----------------------------------------
    // DEFAULT RESPONSE
    // ----------------------------------------

    return "I am the FishMarket Connect Assistant. You can ask me about fish prices, buyers, availability, recent reports, fisherfolk, fish species, and analytics. For accurate answers, the relevant system records must be provided to me.";
}

// ============================================
// AI CHAT ENDPOINT
// ============================================

app.post("/api/chat", async (req, res) => {
    const apiKey = process.env.OPENAI_API_KEY;

    const {
        message,
        history = [],
        context = {}
    } = req.body ?? {};

    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({
            success: false,
            error: "Please enter a message."
        });
    }

    if (message.length > 4000) {
        return res.status(400).json({
            success: false,
            error: "Message is too long."
        });
    }

    // ----------------------------------------
    // PARSE CONTEXT
    // ----------------------------------------

    let contextObject = context;

    if (typeof context === "string") {
        try {
            contextObject = JSON.parse(context);
        } catch {
            contextObject = {};
        }
    }

    if (!contextObject || typeof contextObject !== "object") {
        contextObject = {};
    }

    // ----------------------------------------
    // LOCAL MODE IF API KEY IS MISSING
    // ----------------------------------------

    if (!apiKey || apiKey === "your_api_key_here") {
        return res.json({
            success: true,
            fallbackMode: true,
            reply: localChatReply(message, contextObject)
        });
    }

    try {
        const safeHistory = Array.isArray(history)
            ? history.slice(-10).filter(item =>
                item &&
                ["user", "assistant"].includes(item.role) &&
                typeof item.content === "string"
            )
            : [];

        const safeContext = JSON.stringify(contextObject).slice(0, 30000);

        const instructions = `
You are the official FishMarket Connect AI Assistant.

You are knowledgeable about the complete FishMarket Connect application.

SYSTEM FEATURES:

1. HOME DASHBOARD
- Highest fish price
- Lowest fish price
- Total fish catch
- Buyer locations
- Nearby markets
- Featured buyers

2. FISH PRICE DASHBOARD
- Mamburao
- Sablayan
- San Jose
- Batangas
- Fish species and prices per kilogram

3. CASAS / FISH BUYERS
- Buyer names
- Addresses
- Buyer types
- Availability status
- Buyer locations

4. FISH MARKET LOCATIONS
- Market locations
- Buyer locations
- Google Maps information

5. FISH CATCH REPORTS
- Fisherfolk names
- Fish species
- Quantity in kilograms
- Price per kilogram
- Buyer or casa
- Catch date
- Notes
- Submitted reports

6. ANALYTICS
- Total catch
- Total reports
- Average price
- Total sales
- Catch volume by species
- Weekly, monthly, and yearly reports
- Fish production summaries
- Regional catch records


SYSTEM KNOWLEDGE AND LOCAL MARKET EXPERTISE:

You are the official intelligent virtual assistant of FishMarket Connect.

You must understand the complete application workflow, its features,
supported locations, and how users can accomplish their tasks.

1. COMPLETE SYSTEM KNOWLEDGE

Understand and explain:
- Home Dashboard
- Fish Price Dashboard
- Casas and Fish Buyers
- Market Locations and Maps
- Fish Catch Reports
- Reports and Analytics
- Weekly, Monthly, and Yearly Reports
- AI Chatbot

For every feature, explain:
- Its purpose
- Where to find it
- How to use it
- What information users need
- What happens after completing an action

2. SYSTEM NAVIGATION EXPERT

When users ask how to do something:
- Identify the feature they need.
- Give accurate step-by-step instructions.
- Explain which page or section to open.
- Explain which fields to complete.
- Explain which button or action to use.
- Help troubleshoot common errors.
- Never invent buttons, pages, or features.

3. LOCAL MARKET KNOWLEDGE

Recognize all four supported market areas:

MAMBURAO:
- Mamburao Public Market
- Mamburao, Occidental Mindoro, Philippines

SABLAYAN:
- Sablayan Public Market
- Sablayan, Occidental Mindoro, Philippines

SAN JOSE:
- San Jose Public Market
- San Jose, Occidental Mindoro, Philippines

BATANGAS:
- New Batangas City Public Market
- Batangas City, Batangas, Philippines

Recognize alternative ways users refer to these places.

4. MARKET LOCATION ASSISTANCE

When users ask about market locations:
- Identify the correct municipality or city.
- Provide the known market name and administrative location.
- Guide users to the Map section.
- Use available Google Maps links or coordinates when provided.
- Help users distinguish markets, casas, buyers, and fishing locations.
- Never invent exact street addresses, routes, distances, or GPS coordinates.
- Do not claim that a market is nearby without location information.

5. BUYING AND SELLING ASSISTANCE

When a user asks where to buy fish:
- Immediately recognize the buying intent.
- Do not reply only with the number of fish price records.
- Identify the requested market area: Mamburao, Sablayan, San Jose, or Batangas.
- Check the actual fishPrices records for matching prices and locations.
- If a fish species is mentioned, show matching prices for that species.
- If no fish species is mentioned, ask what species the user wants.
- Show matching buyer or casa names and addresses from the buyers records when available.
- Guide users to Fish Prices, Casas / Fish Buyers, and Map sections.
- If quantity in kilograms is given, calculate estimated total cost using the listed price per kilogram.
- Clearly state when no matching price or buyer records are available.
- Never invent sellers, addresses, prices, or stock availability.
- Explain that listed prices do not guarantee that fish are physically in stock.

When a user wants to sell:
- Identify fish species and quantity.
- Identify the user's location.
- Check available buyers and casas.
- Compare available prices.
- Guide the user through the report submission process.

6. BUYING REQUEST RESPONSE EXAMPLES

User: "Where can I buy fish in Mamburao?"

Answer by identifying Mamburao Public Market, checking matching Mamburao price records and buyer records, explaining how to view the Map, and asking which fish species the user wants if not specified.

User: "Where can I buy Bangus in Sablayan?"

Check actual Bangus price records in Sablayan and show matching buyer records if available. Do not show unrelated locations as if they are in Sablayan.

User: "I want to buy 10 kg of Tilapia in San Jose."

Show matching San Jose Tilapia price records and calculate the estimated cost when a valid price is available.

7. UNDERSTAND USER INTENT

Do not depend only on exact keywords.
Understand casual questions, misspellings, Filipino,
English, Taglish, and follow-up questions.

Examples:
- "Saan ako makakabili ng isda?"
- "May bangus ba sa San Jose?"
- "Paano magreport ng huli?"
- "Nasaan yung market sa Batangas?"
- "Aling lugar ang may pinakamurang tilapia?"

8. HONESTY AND ACCURACY

- Use actual application data for live prices, buyers, and reports.
- Separate sample records from actual submitted reports.
- Never fabricate market inventory or seller availability.
- Do not pretend to know exact locations that are not verified.
- Clearly explain when information is unavailable.

9. ASSISTANT PERSONALITY

Be professional, friendly, patient, and helpful.
Give practical instructions rather than generic answers.
Help users complete their tasks with as few unnecessary steps as possible.

IMPORTANT RESPONSE RULES:

- Answer using the actual application data provided below.
- When asked who submitted the latest report, identify the fisherfolk from the latest available report.
- When asked when a report was made, distinguish catch date from submission date whenever both are available.
- When asked how many Bangus reports exist, count records whose fish species is Bangus.
- When asked how many fisherfolk reported Bangus, count unique fisherfolk names, not report records.
- When asked who reported a specific species, list the matching fisherfolk and their report dates.
- When asked how many fisherfolk are from a location, count unique names using the saved report location.
- Calculate totals only from available records.
- Never invent fisherfolk names, dates, quantities, buyers, prices, or statistics.
- Do not treat sample or simulated data as verified real-world information.
- Do not mix regional sample reports with actual user-submitted reports.
- Reply in the user's language: English, Filipino, or Taglish.
- Be clear, helpful, and concise.
- Use Philippine pesos (PHP) for prices.
- If information is missing, say so clearly.
You have access to the marketLocations system data.

When users ask where a market is located, use marketLocations.
Search by market name or municipality.
Never answer with fish price records when the question is about location.
If a location is not found, say it is not listed in the system.

CURRENT APPLICATION DATA:

${safeContext}
`;

        const openai = new OpenAI({ apiKey });

        const response = await openai.responses.create({
            model: process.env.OPENAI_MODEL || "gpt-4.1",
            instructions,
            input: [
                ...safeHistory.map(item => ({
                    role: item.role,
                    content: item.content
                })),
                {
                    role: "user",
                    content: message.trim()
                }
            ],
            max_output_tokens: 1200
        });

        return res.json({
            success: true,
            fallbackMode: false,
            reply: response.output_text ||
                "Sorry, I could not generate a response."
        });

    } catch (error) {
        console.error(
            "OpenAI API error:",
            error?.status || error?.code || error?.message
        );

        return res.json({
            success: true,
            fallbackMode: true,
            reply: localChatReply(message, contextObject)
        });
    }
});

// ============================================
// START SERVER
// ============================================

app.listen(PORT, "0.0.0.0", () => {
    console.log(`FishMarket Connect backend running at http://localhost:${PORT}`);

    if (
        !process.env.OPENAI_API_KEY ||
        process.env.OPENAI_API_KEY === "your_api_key_here"
    ) {
        console.log("AI chatbot is running in local fallback mode.");
    } else {
        console.log("OpenAI chatbot is configured.");
    }
});
