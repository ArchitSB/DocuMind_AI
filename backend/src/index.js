import { chat } from "./agent.js";
import express from "express";
import cors from "cors";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { ingestDocument } from "./ingest.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Multer: save uploaded PDFs to /uploads folder
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "../uploads"));
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed"), false);
    }
  },
});

// In-memory document registry
const uploadedDocs = [];

// ─── ROUTE: Upload + Ingest PDF ───────────────────────────────────────────────
app.post("/api/ingest", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const docId = uuidv4();
    const fileName = req.file.originalname;
    const filePath = req.file.path;

    console.log(`\n[SERVER] Upload received: ${fileName}`);

    const result = await ingestDocument(filePath, fileName, docId);

    const doc = {
      docId,
      fileName,
      chunksStored: result.chunksStored,
      uploadedAt: new Date().toISOString(),
    };
    uploadedDocs.push(doc);

    res.json({ success: true, document: doc });
  } catch (err) {
    console.error("[SERVER] Ingest error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── ROUTE: List documents ─────────────────────────────────────────────────────
app.get("/api/documents", (req, res) => {
  res.json({ documents: uploadedDocs });
});

// ─── ROUTE: Chat (agent wired up in Step 3) ────────────────────────────────────
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }
    const result = await chat(message, history);
    res.json(result);
  } catch (err) {
    console.error("[SERVER] Chat error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`\n[SERVER] DocuMind running on http://localhost:${PORT}`);
});