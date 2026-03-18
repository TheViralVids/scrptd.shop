import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";
import { createClerkClient, verifyToken } from "@clerk/backend";

const PORT = Number.parseInt(process.env.PORT || "8787", 10);
const isVercel = Boolean(process.env.VERCEL);

const app = express();

app.use(express.json({ limit: "2mb" }));

// Vercel rewrites can change the incoming path that Express sees.
// Force Express routing to use the original URL so `/api/*` routes still match.
app.use((req, _res, next) => {
  if (req.originalUrl) req.url = req.originalUrl;
  next();
});

// local dev: Vite origin → API port
app.use(
  cors({
    origin: [/^http:\/\/localhost:\d+$/],
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "OPTIONS"],
  })
);

const clerkSecretKey = process.env.CLERK_SECRET_KEY;
const clerk = clerkSecretKey ? createClerkClient({ secretKey: clerkSecretKey }) : null;

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "missing_token" });
  if (!clerkSecretKey) return res.status(500).json({ error: "missing_clerk_secret" });

  try {
    const { sub } = await verifyToken(token, { secretKey: clerkSecretKey });
    req.userId = sub;
    next();
  } catch (e) {
    return res.status(401).json({ error: "invalid_token" });
  }
}

function safeState(state) {
  if (!state || typeof state !== "object") return {};
  return state;
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/state", requireAuth, async (req, res) => {
  if (!clerk) return res.status(500).json({ error: "clerk_not_configured" });
  try {
    const u = await clerk.users.getUser(req.userId);
    const state = safeState(u.privateMetadata?.affiliateOsState);
    res.json({ state });
  } catch (e) {
    res.status(500).json({ error: "load_failed" });
  }
});

app.put("/api/state", requireAuth, async (req, res) => {
  if (!clerk) return res.status(500).json({ error: "clerk_not_configured" });
  const incoming = safeState(req.body?.state);
  try {
    await clerk.users.updateUser(req.userId, {
      privateMetadata: { affiliateOsState: incoming },
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "save_failed" });
  }
});

const anthropicKey = process.env.ANTHROPIC_API_KEY;
const anthropic = anthropicKey ? new Anthropic({ apiKey: anthropicKey }) : null;

app.post("/api/anthropic/messages", requireAuth, async (req, res) => {
  if (!anthropic) return res.status(500).json({ error: "missing_anthropic_key" });

  const { messages, system, search } = req.body || {};
  if (!Array.isArray(messages)) return res.status(400).json({ error: "messages_required" });

  try {
    const body = {
      model: "claude-sonnet-4-5",
      max_tokens: 1000,
      system: typeof system === "string" ? system : "",
      messages,
    };

    if (search) {
      body.tools = [{ type: "web_search_20250305", name: "web_search" }];
    }

    const out = await anthropic.messages.create(body);
    const text = (out.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    res.json({ text });
  } catch (e) {
    res.status(500).json({ error: "anthropic_failed" });
  }
});

// Vercel will import this file as a function.
// For local dev, start an HTTP server.
if (!isVercel) {
  app.listen(PORT, () => {
    console.log(`API listening on http://localhost:${PORT}`);
  });
}

export default app;

