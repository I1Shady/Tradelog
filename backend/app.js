import express from "express";
import "dotenv/config";
import cors from "cors";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db, initDb } from "./db.js";

const app = express();
const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const isProduction = process.env.NODE_ENV === "production";
const allowedOrigins = new Set(
  (process.env.FRONTEND_ORIGINS || "http://localhost:5173")
    .split(",").map((value) => value.trim().replace(/\/$/, "")).filter(Boolean)
);

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin.replace(/\/$/, ""))) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-Requested-With"],
}));
app.use(express.json({ limit: "4mb" }));

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}
function setSessionCookie(res, token) {
  const secure = isProduction ? "; Secure" : "";
  const sameSite = isProduction ? "None" : "Lax";
  res.setHeader("Set-Cookie", `tradelog_session=${token}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=2592000${secure}`);
}
function clearSessionCookie(res) {
  const secure = isProduction ? "; Secure" : "";
  const sameSite = isProduction ? "None" : "Lax";
  res.setHeader("Set-Cookie", `tradelog_session=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0${secure}`);
}
async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${Buffer.from(key).toString("hex")}`;
}
async function verifyPassword(password, storedHash) {
  const [algorithm, saltHex, keyHex] = String(storedHash).split(":");
  if (algorithm !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, "hex"), expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const publicUser = (user) => ({ id: Number(user.id), email: user.email, createdAt: user.created_at, initialBalance: user.initial_balance == null ? null : Number(user.initial_balance) });
async function createSession(userId, res) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.query("DELETE FROM sessions WHERE expires_at <= NOW()");
  await db.query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [userId, sha256(token), expiresAt]);
  setSessionCookie(res, token);
}
async function loadUser(req, _res, next) {
  try {
    const token = cookies(req).tradelog_session;
    if (token && /^[a-f0-9]{64}$/i.test(token)) {
      const result = await db.query(`
        SELECT users.id, users.email, users.created_at, users.initial_balance
        FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()
      `, [sha256(token)]);
      req.user = result.rows[0] || null;
    }
    next();
  } catch (error) { next(error); }
}
app.use(async (req, res, next) => {
  try { await initDb(); next(); } catch (error) { next(error); }
});
app.use("/api", loadUser);
app.use("/api", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (!origin || !allowedOrigins.has(origin.replace(/\/$/, "")) || req.get("x-requested-with") !== "XMLHttpRequest") {
    return res.status(403).json({ error: "Untrusted request origin" });
  }
  next();
});
function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Authentication required" });
  next();
}
const rateLimits = new Map();
function rateLimit({ windowMs, max, key = (req) => req.ip }) {
  return (req, res, next) => {
    const now = Date.now(), id = key(req), current = rateLimits.get(id);
    if (!current || now - current.startedAt >= windowMs) {
      rateLimits.set(id, { startedAt: now, count: 1 }); return next();
    }
    if (++current.count > max) {
      res.set("Retry-After", String(Math.ceil((windowMs - (now - current.startedAt)) / 1000)));
      return res.status(429).json({ error: "Too many requests. Please try again later." });
    }
    next();
  };
}
const authLimit = rateLimit({ windowMs: 900000, max: 10 });
const aiLimit = rateLimit({ windowMs: 60000, max: 8, key: (req) => String(req.user?.id || req.ip) });

app.get("/", (_req, res) => res.json({ message: "TradeLog API is running" }));
app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

app.post("/api/auth/register", authLimit, async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return res.status(400).json({ error: "Enter a valid email address." });
    if (password.length < 10 || password.length > 128)
      return res.status(400).json({ error: "Password must be between 10 and 128 characters." });
    const passwordHash = await hashPassword(password);
    const result = await db.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at, initial_balance",
      [email, passwordHash]
    );
    const user = result.rows[0];
    await createSession(user.id, res);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "An account with this email already exists." });
    next(error);
  }
});
app.post("/api/auth/login", authLimit, async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const result = await db.query("SELECT id, email, password_hash, created_at, initial_balance FROM users WHERE lower(email) = $1", [email]);
    const user = result.rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash)))
      return res.status(401).json({ error: "Invalid email or password." });
    await createSession(user.id, res);
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});
app.get("/api/auth/me", (req, res) => res.json({ user: req.user ? publicUser(req.user) : null }));
app.put("/api/account", requireAuth, async (req, res, next) => {
  const initialBalance = Number(req.body?.initialBalance);
  if (!Number.isFinite(initialBalance) || initialBalance < 1 || initialBalance > 1000000000) {
    return res.status(400).json({ error: "Account balance must be between 1 and 1,000,000,000." });
  }
  try {
    const result = await db.query(
      "UPDATE users SET initial_balance = $1 WHERE id = $2 RETURNING id, email, created_at, initial_balance",
      [initialBalance, req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: "User not found." });
    res.json({ user: publicUser(result.rows[0]) });
  } catch (error) { next(error); }
});
app.get("/api/settings", requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      "SELECT checklist_items, trade_column_settings FROM users WHERE id = $1",
      [req.user.id]
    );
    res.json({ checklistItems: result.rows[0]?.checklist_items || [], columnSettings: result.rows[0]?.trade_column_settings || { hidden: [], custom: [] } });
  } catch (error) { next(error); }
});

app.put("/api/settings", requireAuth, async (req, res, next) => {
  const items = req.body?.checklistItems;
  if (!Array.isArray(items) || items.length > 50) {
    return res.status(400).json({ error: "Checklist must contain 0 to 50 items." });
  }
  const seen = new Set();
  for (const item of items) {
    if (!item || typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(item.id) ||
        typeof item.label !== "string" || !item.label.trim() || item.label.trim().length > 80 ||
        (item.weight !== undefined && (!Number.isInteger(item.weight) || item.weight < 1 || item.weight > 100)) ||
        seen.has(item.id)) {
      return res.status(400).json({ error: "Each checklist item needs a unique ID, a valid label, and an importance weight from 1 to 100." });
    }
    seen.add(item.id);
  }
  try {
    const normalized = items.map(({ id, label, weight }) => ({ id, label: label.trim(), weight: Number.isInteger(weight) ? weight : 10 }));
    const result = await db.query(
      "UPDATE users SET checklist_items = $1::jsonb WHERE id = $2 RETURNING checklist_items",
      [JSON.stringify(normalized), req.user.id]
    );
    res.json({ checklistItems: result.rows[0]?.checklist_items || [] });
  } catch (error) { next(error); }
});


app.put("/api/settings/columns", requireAuth, async (req, res, next) => {
  const settings = req.body?.columnSettings;
  if (!settings || !Array.isArray(settings.hidden) || !Array.isArray(settings.custom) || settings.hidden.length > 40 || settings.custom.length > 30) {
    return res.status(400).json({ error: "Invalid table column settings." });
  }
  const seen = new Set();
  for (const item of settings.custom) {
    if (!item || typeof item.id !== "string" || !/^custom_[a-z0-9_-]{1,50}$/.test(item.id) ||
        typeof item.label !== "string" || !item.label.trim() || item.label.trim().length > 40 || seen.has(item.id)) {
      return res.status(400).json({ error: "Custom columns need unique IDs and labels up to 40 characters." });
    }
    seen.add(item.id);
  }
  if (settings.hidden.some((id) => typeof id !== "string" || id.length > 80)) return res.status(400).json({ error: "Invalid hidden column ID." });
  try {
    const normalized = { hidden: [...new Set(settings.hidden)], custom: settings.custom.map(({ id, label }) => ({ id, label: label.trim() })) };
    const result = await db.query("UPDATE users SET trade_column_settings = $1::jsonb WHERE id = $2 RETURNING trade_column_settings", [JSON.stringify(normalized), req.user.id]);
    res.json({ columnSettings: result.rows[0]?.trade_column_settings || normalized });
  } catch (error) { next(error); }
});

app.post("/api/auth/logout", async (req, res, next) => {
  try {
    const token = cookies(req).tradelog_session;
    if (token && /^[a-f0-9]{64}$/i.test(token))
      await db.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
    clearSessionCookie(res);
    res.json({ success: true });
  } catch (error) { next(error); }
});

function formatTradeRow(row) {
  let checkItems = row.checklist;
  if (typeof checkItems === "string") { try { checkItems = JSON.parse(checkItems); } catch { /* legacy data */ } }
  return {
    id: Number(row.id), date: row.trade_date, symbol: row.symbol, exchange: row.exchange, timeframe: row.timeframe,
    side: row.side, entryPrice: row.entry_price, leverage: row.leverage, riskPercent: row.risk_pct,
    orderType: row.order_type, entryScreenshot: row.entry_screenshot,
    mentalState: row.mental, strategy: row.strategy, mistakes: row.mistakes, checkItems, notes: row.notes,
    stopLoss: row.stop_loss, takeProfit: row.take_profit, exitScreenshot: row.exit_screenshot,
    positionToAcc: row.position_pct, pnl: row.pnl_amount,
    status: row.status === "open" || row.status === "closed" ? row.status : row.pnl_amount !== null ? "closed" : "open",
    exitType: row.pnl_result, customFields: row.custom_fields || {},
  };
}
app.get("/api/trades", requireAuth, async (req, res, next) => {
  try {
    const result = await db.query("SELECT * FROM journal_entries WHERE user_id = $1 ORDER BY id DESC", [req.user.id]);
    res.json(result.rows.map(formatTradeRow));
  } catch (error) { next(error); }
});
app.get("/api/trades/:id", requireAuth, async (req, res, next) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid trade ID" });
  try {
    const result = await db.query("SELECT * FROM journal_entries WHERE id = $1 AND user_id = $2", [id, req.user.id]);
    if (!result.rows[0]) return res.status(404).json({ message: "Trade not found" });
    res.json(formatTradeRow(result.rows[0]));
  } catch (error) { next(error); }
});
app.post("/api/trades", requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.status !== undefined && !["open", "closed"].includes(b.status)) {
      return res.status(400).json({ error: "Status must be either open or closed." });
    }
    const status = b.status ?? (b.pnl_amount != null ? "closed" : "open");
    const values = [req.user.id, b.symbol ?? null, b.exchange ?? null, b.timeframe ?? null, b.side ?? null,
      b.entry_price ?? null, b.margin ?? null, b.leverage ?? null, b.order_value ?? null, b.order_type ?? null,
      b.mental ?? null, b.strategy ?? null, b.mistakes ?? null, b.checklist == null ? null : JSON.stringify(b.checklist),
      b.notes ?? null, b.stop_loss ?? null, b.take_profit ?? null, b.position_pct ?? null, b.risk_pct ?? null,
      b.pnl_amount ?? null, b.pnl_currency ?? null, b.pnl_result ?? null, status, JSON.stringify(b.custom_fields || {})];
    const result = await db.query(`
      INSERT INTO journal_entries (
        user_id, symbol, exchange, timeframe, side, entry_price, margin, leverage, order_value,
        order_type, mental, strategy, mistakes, checklist, notes, stop_loss, take_profit,
        position_pct, risk_pct, pnl_amount, pnl_currency, pnl_result, status, custom_fields
      ) VALUES (${values.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *
    `, values);
    res.status(201).json(formatTradeRow(result.rows[0]));
  } catch (error) { next(error); }
});
app.put("/api/trades/:id", requireAuth, async (req, res, next) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid trade ID" });
  const fieldMap = {
    date: "trade_date", symbol: "symbol", exchange: "exchange", timeframe: "timeframe", side: "side",
    entryPrice: "entry_price", positionMargin: "margin", leverage: "leverage", orderValue: "order_value",
    orderType: "order_type", entryScreenshot: "entry_screenshot", mentalState: "mental", strategy: "strategy",
    mistakes: "mistakes", checkItems: "checklist", notes: "notes", stopLoss: "stop_loss",
    takeProfit: "take_profit", exitScreenshot: "exit_screenshot", positionToAcc: "position_pct",
    riskPercent: "risk_pct", pnl: "pnl_amount", exitType: "pnl_result", status: "status", customFields: "custom_fields",
  };
  if (req.body?.status !== undefined && !["open", "closed"].includes(req.body.status)) {
    return res.status(400).json({ error: "Status must be either open or closed." });
  }
  const entries = Object.entries(req.body || {}).filter(([key, value]) =>
    key !== "id" && Object.hasOwn(fieldMap, key) && value !== undefined);
  if (!entries.length) return res.status(400).json({ error: "No valid fields provided" });
  try {
    const values = entries.map(([key, value]) => ["checkItems", "customFields"].includes(key) && value !== null ? JSON.stringify(value) : value);
    const assignments = entries.map(([key], index) => `"${fieldMap[key]}" = $${index + 1}`);
    values.push(id, req.user.id);
    const result = await db.query(
      `UPDATE journal_entries SET ${assignments.join(", ")} WHERE id = $${values.length - 1} AND user_id = $${values.length} RETURNING *`,
      values
    );
    if (!result.rows[0]) return res.status(404).json({ message: "Trade not found" });
    res.json(formatTradeRow(result.rows[0]));
  } catch (error) { next(error); }
});

app.delete("/api/trades/:id", requireAuth, async (req, res, next) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid trade ID" });
  try {
    const result = await db.query("DELETE FROM journal_entries WHERE id = $1 AND user_id = $2 RETURNING id", [id, req.user.id]);
    if (!result.rows[0]) return res.status(404).json({ message: "Trade not found" });
    res.json({ success: true, id: Number(result.rows[0].id) });
  } catch (error) { next(error); }
});

app.post("/api/transcribe", requireAuth, aiLimit, async (req, res, next) => {
  try {
    const { audio, mimeType = "audio/webm" } = req.body || {};
    if (typeof audio !== "string" || !audio.length) return res.status(400).json({ error: "Audio data is required." });
    if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({ error: "OpenRouter API key is not configured." });
    const format = mimeType.includes("mp4") ? "m4a" : mimeType.includes("wav") ? "wav" : "webm";
    const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json", "X-OpenRouter-Title": "TradeLog Voice Journal" },
      body: JSON.stringify({ model: "openai/whisper-1", input_audio: { data: audio, format } }),
    });
    const result = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || "Transcription failed." });
    res.json({ text: result.text || "" });
  } catch (error) { next(error); }
});
app.post("/api/process-voice", requireAuth, aiLimit, async (req, res, next) => {
  try {
    const { prompt } = req.body || {};
    if (typeof prompt !== "string" || !prompt.trim()) return res.status(400).json({ error: "Prompt is required." });
    if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({ error: "OpenRouter API key is not configured." });
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json", "X-OpenRouter-Title": "TradeLog Voice Journal" },
      body: JSON.stringify({ model: "deepseek/deepseek-v4.1-flash-1017", messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" } }),
    });
    const result = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || "AI processing failed." });
    res.json({ trade: result.choices?.[0]?.message?.content || "" });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  if (error.message === "Origin is not allowed by CORS") return res.status(403).json({ error: "Origin is not allowed." });
  console.error("Unhandled API error:", error);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
