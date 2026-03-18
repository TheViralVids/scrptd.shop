import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";

const PORT = Number.parseInt(process.env.PORT || "8787", 10);
const isVercel = Boolean(process.env.VERCEL);

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(cors({
  origin: [
    /^http:\/\/localhost:\d+$/,
    "https://scrptd.shop",
    "https://www.scrptd.shop",
    /\.vercel\.app$/,
  ],
  allowedHeaders: ["Content-Type"],
  methods: ["GET", "POST", "OPTIONS"],
}));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

app.post("/api/anthropic/messages", async (req, res) => {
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
    if (search) body.tools = [{ type: "web_search_20250305", name: "web_search" }];

    const out = await anthropic.messages.create(body);
    const text = (out.content || []).filter(b => b.type === "text").map(b => b.text).join("");
    res.json({ text });
  } catch (e) {
    res.status(500).json({ error: "anthropic_failed", detail: e.message });
  }
});

if (!isVercel) {
  app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
}

export default app;
