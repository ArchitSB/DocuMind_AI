import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChromaClient } from "chromadb";
import { TavilySearchResults } from "@langchain/community/tools/tavily_search";
import { embedQuery } from "./ingest.js";
import dotenv from "dotenv";

dotenv.config();

const COLLECTION_NAME = "documind_docs";
const chromaClient = new ChromaClient({ path: process.env.CHROMA_URL });

const llm = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: process.env.GOOGLE_API_KEY,
  temperature: 0.3,
});

// Tavily web search tool
const webSearch = new TavilySearchResults({
  maxResults: 3,
  apiKey: process.env.TAVILY_API_KEY,
});

// Threshold: cosine distance below this = relevant chunk found
// Distance range is 0 (identical) to 2 (opposite)
// 0.4 means "less than 40% similar = not relevant enough, go to web"
const RELEVANCE_THRESHOLD = 0.4;

async function searchDocuments(queryVector) {
  try {
    const collection = await chromaClient.getCollection({
      name: COLLECTION_NAME,
      embeddingFunction: { generate: async () => [] },
    });

    const results = await collection.query({
      queryEmbeddings: [queryVector],
      nResults: 3,
    });

    return {
      chunks: results.documents[0],
      metadatas: results.metadatas[0],
      distances: results.distances[0],
    };
  } catch (err) {
    // Collection might be empty if no docs uploaded yet
    console.log("[AGENT] No collection found or empty:", err.message);
    return { chunks: [], metadatas: [], distances: [] };
  }
}

function isRelevant(distances) {
  // Check if at least one chunk is close enough to the query
  return distances.length > 0 && distances[0] < RELEVANCE_THRESHOLD;
}

export async function chat(userMessage, conversationHistory = []) {
  console.log(`\n[AGENT] ── New Query ──────────────────────`);
  console.log(`[AGENT] User: ${userMessage}`);

  // STEP 1: Embed the query
  const queryVector = await embedQuery(userMessage);
  console.log(`[AGENT] Query embedded ✓`);

  // STEP 2: Search documents
  const { chunks, metadatas, distances } = await searchDocuments(queryVector);
  console.log(`[AGENT] Retrieved ${chunks.length} chunks from ChromaDB`);
  chunks.forEach((chunk, i) => {
    console.log(`[AGENT]   Chunk ${i + 1} distance: ${distances[i]?.toFixed(3)} — "${chunk.slice(0, 60)}..."`);
  });

  // STEP 3: AGENT DECISION — docs or web?
  const docRelevant = isRelevant(distances);
  console.log(`[AGENT] Decision: ${docRelevant ? "📄 ANSWER FROM DOCS" : "🌐 FALLBACK TO WEB SEARCH"}`);

  let answer;
  let sources = [];
  let searchType; // "document" | "web" | "none"

  if (docRelevant) {
    // ── PATH A: Answer from documents ──────────────────────────────
    searchType = "document";

    const context = chunks
      .map((chunk, i) => `[Source: ${metadatas[i]?.fileName}, chunk ${metadatas[i]?.chunkIndex}]\n${chunk}`)
      .join("\n\n---\n\n");

    const systemPrompt = `You are DocuMind, an intelligent document assistant.
Answer questions based ONLY on the provided document context.
Always cite which document and chunk your answer came from.
Be concise and accurate.`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...conversationHistory,
      {
        role: "user",
        content: `Document context:\n\n${context}\n\nQuestion: ${userMessage}`,
      },
    ];

    const response = await llm.invoke(messages);
    answer = response.content;

    sources = metadatas.map((m, i) => ({
      type: "document",
      fileName: m.fileName,
      chunkIndex: m.chunkIndex,
      relevanceScore: (1 - distances[i]).toFixed(3),
      preview: chunks[i].slice(0, 150) + "...",
    }));

  } else {
    // ── PATH B: Web search fallback ────────────────────────────────
    searchType = "web";
    console.log(`[AGENT] Searching web for: "${userMessage}"`);

    let webResults = [];
    try {
      const rawResults = await webSearch.invoke(userMessage);
      // Tavily returns a JSON string
      webResults = typeof rawResults === "string" ? JSON.parse(rawResults) : rawResults;
      console.log(`[AGENT] Web search returned ${webResults.length} results`);
    } catch (err) {
      console.log("[AGENT] Web search failed:", err.message);
    }

    if (webResults.length > 0) {
      const webContext = webResults
        .map((r, i) => `[Web Source ${i + 1}: ${r.url}]\n${r.content}`)
        .join("\n\n---\n\n");

      const systemPrompt = `You are DocuMind, an intelligent document assistant.
The user asked a question that wasn't found in their uploaded documents.
You searched the web and found relevant information.
Answer based on the web results. Always mention that this came from a web search, not the uploaded documents.
Be concise and accurate.`;

      const messages = [
        { role: "system", content: systemPrompt },
        ...conversationHistory,
        {
          role: "user",
          content: `Web search results:\n\n${webContext}\n\nQuestion: ${userMessage}`,
        },
      ];

      const response = await llm.invoke(messages);
      answer = response.content;

      sources = webResults.map((r) => ({
        type: "web",
        url: r.url,
        title: r.title || r.url,
        preview: r.content?.slice(0, 150) + "...",
      }));

    } else {
      // ── PATH C: Nothing found anywhere ────────────────────────────
      searchType = "none";
      answer = "I couldn't find relevant information in your uploaded documents or on the web. Could you rephrase your question or upload a relevant document?";
      sources = [];
    }
  }

  console.log(`[AGENT] Answer (${searchType}): ${answer.slice(0, 100)}...`);

  return { answer, sources, searchType };
}