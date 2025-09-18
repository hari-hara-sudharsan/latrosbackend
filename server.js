// server.js (ESM)
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import "dotenv/config";
import prisma from "./prismaClient.js";
import { askAI } from "./aiServices.js";  // ✅ use askAI
import { createClient } from "@supabase/supabase-js";

const app = express();
const PORT = process.env.PORT || 5000;

// --- Supabase admin client (server only) — use service role key ---
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

app.use(cors());
app.use(bodyParser.json());

// --- Auth Middleware: Expects "Authorization: Bearer <access_token>" ---
async function verifyAuth(req, res, next) {
  try {
    const auth = req.headers.authorization;
    if (!auth) return res.status(401).json({ error: "Missing Authorization header" });

    const token = auth.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Invalid Authorization header" });

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: "Invalid token" });

    req.user = data.user; // The full Supabase user object
    next();
  } catch (err) {
    console.error("verifyAuth error:", err);
    res.status(500).json({ error: "Auth verification failed" });
  }
}

/* --- GET messages for authenticated user --- */
app.get("/messages", verifyAuth, async (req, res) => {
  try {
    const msgs = await prisma.messages.findMany({
      where: { user_id: req.user.id },
      orderBy: { timestamp: "asc" },
      include: { users: true },
    });
    res.json(msgs);
  } catch (err) {
    console.error("GET /messages error:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

/* --- POST message (user) --- */
app.post("/messages", verifyAuth, async (req, res) => {
  const { message, source } = req.body;
  const user_id = req.user.id;

  try {
    // Ensure user exists
    await prisma.users.upsert({
      where: { id: user_id },
      update: {},
      create: {
        id: user_id,
        name: req.user.user_metadata?.full_name ?? req.user.email ?? "Anonymous",
      },
    });

    const newMessage = await prisma.messages.create({
      data: { user_id, message, source: source ?? "user" },
    });

    res.json(newMessage);
  } catch (err) {
    console.error("POST /messages error:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

/* --- POST /ask (hybrid: FAQ -> Ollama AI fallback) --- */
app.post("/ask", verifyAuth, async (req, res) => {
  const { question, language } = req.body;
  const user_id = req.user.id;

  try {
    // 1) Search local FAQ
    const faq = await prisma.faq.findFirst({
      where: {
        question: { contains: question, mode: "insensitive" },
        ...(language && { language }),
      },
    });

    if (faq) {
      // Store convos
      await Promise.all([
        prisma.messages.create({
          data: { user_id, message: question, source: "user" },
        }),
        prisma.messages.create({
          data: { user_id, message: faq.answer, source: "bot" },
        }),
      ]);
      return res.json({ answer: faq.answer, source: "faq" });
    }

    // 2) Fallback: Ollama AI
    const aiAnswer = await askAI(question);

    // Store both user & bot Q/A
    await Promise.all([
      prisma.messages.create({
        data: { user_id, message: question, source: "user" },
      }),
      prisma.messages.create({
        data: { user_id, message: aiAnswer, source: "bot" },
      }),
    ]);

    res.json({ answer: aiAnswer, source: "ollama" });
  } catch (err) {
    console.error("/ask error:", err);
    res.status(500).json({ error: err.message || "Server error" });
  }
});

/* --- Healthcheck endpoint --- */
app.get("/health", (req, res) => res.json({ ok: true }));

/* --- Graceful shutdown --- */
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

app.listen(PORT, () =>
  console.log(`🚀 Server running on http://localhost:${PORT}`)
);
