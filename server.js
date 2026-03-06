import "dotenv/config";
import express from "express";
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "podravka-admin";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "";
const APP_BRAND_NAME = process.env.APP_BRAND_NAME || "Podravka Game";
const CORS_ORIGINS = (process.env.CORS_ORIGINS || "https://juhuuu.collab71.com,http://localhost:3000")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      })
    : null;
const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null;

const normalizeEmail = (value) => (value || "").trim().toLowerCase();
const normalizePhone = (value) => (value || "").replace(/[^0-9]+/g, "");
const isEmailValid = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const DAY_IN_MS = 24 * 60 * 60 * 1000;

app.use(express.json());

app.use((req, res, next) => {
  const origin = req.headers.origin || "";
  if (CORS_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, x-admin-password, Authorization"
  );
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.static(__dirname));

const requireSupabaseAdmin = (res) => {
  if (supabaseAdmin) return true;
  res.status(500).json({
    message:
      "Supabase admin nije konfigurisan. Postavite SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY.",
  });
  return false;
};

const getRecentIdentitySubmissions = async ({ email, phone }) => {
  const query = supabaseAdmin
    .from("submissions")
    .select("created_at")
    .or(`email.eq.${email},phone.eq.${phone}`)
    .order("created_at", { ascending: false })
    .limit(3);
  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || "Greska pri provjeri ogranicenja prijava.");
  }
  return Array.isArray(data) ? data : [];
};

const sendUserEmail = async ({ to, subject, html }) => {
  if (!resend || !RESEND_FROM_EMAIL) return { skipped: true };
  const { error } = await resend.emails.send({
    from: RESEND_FROM_EMAIL,
    to,
    subject,
    html,
  });
  if (error) throw new Error(error.message || "Email slanje nije uspjelo.");
  return { sent: true };
};

const buildApprovedEmailHtml = (fullName = "") => `
  <p>Pozdrav ${fullName},</p>
  <p>Vasa prijava je odobrena.</p>
  <p>Sada ucestvujete u nagradnoj igri. Sretno!</p>
  <hr />
  <p style="font-size:12px;color:#666;">${APP_BRAND_NAME}</p>
`;

const requireAdmin = (req, res, next) => {
  const adminPass = req.headers["x-admin-password"];
  if (!adminPass || adminPass !== ADMIN_PASSWORD) {
    return res.status(401).json({ message: "Neovlasten pristup." });
  }
  return next();
};

app.post("/api/submissions", async (req, res) => {
  if (!requireSupabaseAdmin(res)) return;

  const {
    message,
    fullName,
    address,
    city,
    postalCode,
    phone,
    email,
    rulesAccepted,
    viewerToken,
  } = req.body || {};

  const cleanMessage = (message || "").trim();
  const cleanFullName = (fullName || "").trim();
  const cleanAddress = (address || "").trim();
  const cleanCity = (city || "").trim();
  const cleanPostalCode = (postalCode || "").trim();
  const cleanPhone = normalizePhone(phone);
  const cleanEmail = normalizeEmail(email);
  const cleanViewerToken = (viewerToken || "").trim();

  if (!cleanMessage) {
    return res.status(400).json({ message: "Molimo vas unesite svoj juhuuu trenutak." });
  }
  if (!cleanFullName) {
    return res.status(400).json({ message: "Molimo vas unesite vase ime i prezime." });
  }
  if (!cleanAddress) {
    return res.status(400).json({ message: "Molimo vas unesite vasu adresu." });
  }
  if (!cleanCity) {
    return res.status(400).json({ message: "Molimo vas unesite vas grad." });
  }
  if (!cleanPostalCode) {
    return res.status(400).json({ message: "Molimo vas unesite vas postanski broj." });
  }
  if (!cleanPhone) {
    return res.status(400).json({ message: "Molimo vas unesite vas broj telefona." });
  }
  if (!cleanEmail) {
    return res.status(400).json({ message: "Molimo vas unesite vas e-mail." });
  }
  if (!isEmailValid(cleanEmail)) {
    return res.status(400).json({ message: "Molimo vas unesite ispravnu e-mail adresu." });
  }
  if (!rulesAccepted) {
    return res.status(400).json({ message: "Molimo vas prihvatite pravila o nagradnoj igri." });
  }
  if (!cleanViewerToken || cleanViewerToken.length < 12) {
    return res.status(400).json({ message: "Neispravan identifikator korisnika." });
  }

  try {
    const recentRows = await getRecentIdentitySubmissions({
      email: cleanEmail,
      phone: cleanPhone,
    });
    const nowTs = Date.now();
    const hasDailySubmission = recentRows.some((row) => {
      const createdAt = row?.created_at ? new Date(row.created_at).getTime() : 0;
      return createdAt > 0 && nowTs - createdAt < DAY_IN_MS;
    });
    if (hasDailySubmission) {
      return res.status(429).json({ message: "Vec ste poslali prijavu danas. Pokusajte ponovo sutra." });
    }

    if (recentRows.length >= 3) {
      return res
        .status(429)
        .json({ message: "Dosegli ste maksimalan broj prijava za ovu nagradnu igru." });
    }
  } catch (limitsError) {
    return res.status(500).json({
      message: `Doslo je do greske pri provjeri ogranicenja prijava. (${limitsError.message})`,
    });
  }

  const { data, error } = await supabaseAdmin
    .from("submissions")
    .insert({
      message: cleanMessage,
      full_name: cleanFullName,
      address: cleanAddress,
      city: cleanCity,
      postal_code: cleanPostalCode,
      phone: cleanPhone,
      email: cleanEmail,
      rules_accepted: true,
      viewer_token: cleanViewerToken,
      status: "pending",
    })
    .select("id, email")
    .single();

  if (error || !data) {
    const msg = error?.message || "";
    if (msg.includes("Vec ste poslali prijavu danas")) {
      return res.status(429).json({ message: "Vec ste poslali prijavu danas. Pokusajte ponovo sutra." });
    }
    if (msg.includes("Dosegli ste maksimalan broj prijava")) {
      return res
        .status(429)
        .json({ message: "Dosegli ste maksimalan broj prijava za ovu nagradnu igru." });
    }
    return res.status(500).json({ message: `Doslo je do greske pri slanju prijave. (${msg})` });
  }

  return res.status(201).json({
    id: data.id,
    email: data.email,
    message: "Prijava je uspjesno zaprimljena i trenutno ceka odobrenje admina.",
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.post("/api/admin/test-email", requireAdmin, async (req, res) => {
  const to = normalizeEmail(req.body?.email || "");
  if (!to) {
    return res.status(400).json({ message: "Molimo unesite e-mail adresu za test." });
  }

  try {
    await sendUserEmail({
      to,
      subject: "Test e-mail konfiguracije",
      html: `
        <p>Ovo je test e-mail iz aplikacije.</p>
        <p>Konfiguracija za slanje e-mailova je aktivna.</p>
        <hr />
        <p style="font-size:12px;color:#666;">${APP_BRAND_NAME}</p>
      `,
    });
    return res.json({ message: "Test e-mail je uspjesno poslan." });
  } catch (mailError) {
    return res.status(500).json({ message: `Test e-mail nije poslan: ${mailError.message}` });
  }
});

app.get("/api/stories", async (_req, res) => {
  if (!requireSupabaseAdmin(res)) return;

  const { data, error } = await supabaseAdmin
    .from("submissions")
    .select("id, message")
    .eq("status", "approved")
    .order("approved_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    return res.status(500).json({ message: "Greska pri ucitavanju kartica.", details: error.message });
  }

  return res.json({ data: data || [] });
});

app.get("/api/admin/submissions", requireAdmin, async (_req, res) => {
  if (!requireSupabaseAdmin(res)) return;
  const { data, error } = await supabaseAdmin
    .from("submissions")
    .select("id, message, full_name, city, email, phone, status, created_at, approved_at")
    .order("created_at", { ascending: false });

  if (error) {
    return res.status(500).json({ message: "Greska pri ucitavanju prijava.", details: error.message });
  }
  return res.json({ data: data || [] });
});

app.post("/api/admin/submissions/:id/approve", requireAdmin, async (req, res) => {
  if (!requireSupabaseAdmin(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: "Neispravan ID prijave." });
  }

  const { data, error } = await supabaseAdmin
    .from("submissions")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, email, full_name")
    .single();

  if (error || !data) {
    return res.status(500).json({ message: "Greska pri odobravanju prijave.", details: error?.message });
  }
  try {
    await sendUserEmail({
      to: data.email,
      subject: "Prijava je odobrena",
      html: buildApprovedEmailHtml(data.full_name || ""),
    });
  } catch (mailError) {
    return res.status(500).json({
      message: "Prijava je odobrena, ali e-mail nije poslan.",
      details: mailError.message,
    });
  }

  return res.json({ message: "Prijava je odobrena i e-mail je poslan.", id: data.id });
});

app.post("/api/admin/submissions/:id/reject", requireAdmin, async (req, res) => {
  if (!requireSupabaseAdmin(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: "Neispravan ID prijave." });
  }

  const { data, error } = await supabaseAdmin
    .from("submissions")
    .update({ status: "rejected", approved_at: null })
    .eq("id", id)
    .select("id")
    .single();

  if (error || !data) {
    return res.status(500).json({ message: "Greska pri odbijanju prijave.", details: error?.message });
  }
  return res.json({ message: "Prijava je odbijena.", id: data.id });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
