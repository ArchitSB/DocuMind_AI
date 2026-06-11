import { createRequire } from "module";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import { ChromaClient } from "chromadb";
import fs from "fs";
import dotenv from "dotenv";

dotenv.config();

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse-new");

const COLLECTION_NAME = "documind_docs";
const chromaClient = new ChromaClient({ path: process.env.CHROMA_URL });

// Direct Gemini embedding — no LangChain wrapper needed
async function embedSingleText(text) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1/models/gemini-embedding-001:embedContent?key=${process.env.GOOGLE_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "models/gemini-embedding-001",
        content: { parts: [{ text }] },
      }),
    }
  );
  const data = await response.json();
  return data.embedding?.values;
}

// Embed multiple texts one by one
async function embedTexts(texts) {
  const vectors = [];
  for (const text of texts) {
    const vector = await embedSingleText(text);
    vectors.push(vector);
  }
  return vectors;
}

export async function ingestDocument(filePath, fileName, docId) {
  console.log(`\n[INGEST] Starting ingestion for: ${fileName}`);

  // STEP 1: Read PDF
  const pdfBuffer = fs.readFileSync(filePath);
  const pdfData = await pdfParse(pdfBuffer);
  const fullText = pdfData.text;
  console.log(`[INGEST] Extracted ${fullText.length} characters`);

  // STEP 2: Split into chunks
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });
  const chunks = await splitter.splitDocuments([
    new Document({ pageContent: fullText, metadata: { source: fileName } }),
  ]);
  console.log(`[INGEST] Split into ${chunks.length} chunks`);

  // STEP 3: Generate embeddings via Gemini
  const texts = chunks.map((c) => c.pageContent);
  console.log(`[INGEST] Generating embeddings for ${texts.length} chunks...`);
  const vectors = await embedTexts(texts);
  console.log(`[INGEST] Got ${vectors.length} vectors, each length ${vectors[0]?.length}`);

  // STEP 4: Store in ChromaDB
  const collection = await chromaClient.getOrCreateCollection({
    name: COLLECTION_NAME,
    metadata: { "hnsw:space": "cosine" },
    embeddingFunction: { generate: async () => [] },
  });

  await collection.add({
    ids: chunks.map((_, i) => `${docId}_chunk_${i}`),
    embeddings: vectors,
    documents: texts,
    metadatas: chunks.map((_, i) => ({
      docId,
      fileName,
      chunkIndex: i,
    })),
  });

  console.log(`[INGEST] Stored ${chunks.length} chunks in ChromaDB ✓`);
  return { chunksStored: chunks.length, docId, fileName };
}

export async function embedQuery(text) {
  return await embedSingleText(text);
}

export function getChromaClient() {
  return chromaClient;
}