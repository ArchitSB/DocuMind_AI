import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChromaClient } from "chromadb";
import { embedQuery } from "./ingest.js";
import dotenv from "dotenv";

dotenv.config();

const COLLECTION_NAME = "documind_docs";
const chromaClient = new ChromaClient({ path: process.env.CHROMA_URL });

// The LLM that will generate answers
const llm = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: process.env.GOOGLE_API_KEY,
  temperature: 0.3,
});

export async function chat(userMessage, conversationHistory = []) {
  console.log(`\n[AGENT] User: ${userMessage}`);

  // STEP 1: Embed the user's question0
  const queryVector = await embedQuery(userMessage);
  console.log(`[AGENT] Query embedded, searching ChromaDB...`);

  // STEP 2: Search ChromaDB for relevant chunks
  const collection = await chromaClient.getCollection({
    name: COLLECTION_NAME,
    embeddingFunction: { generate: async () => [] },
  });

  const results = await collection.query({
    queryEmbeddings: [queryVector],
    nResults: 3, // get top 3 most relevant chunks
  });

  const relevantChunks = results.documents[0];
  const metadatas = results.metadatas[0];
  const distances = results.distances[0];

  console.log(`[AGENT] Found ${relevantChunks.length} relevant chunks`);
  relevantChunks.forEach((chunk, i) => {
    console.log(`[AGENT] Chunk ${i+1} (distance: ${distances[i]?.toFixed(3)}): ${chunk.slice(0, 80)}...`);
  });

  // STEP 3: Build context from retrieved chunks
  const context = relevantChunks
    .map((chunk, i) => `[Source: ${metadatas[i]?.fileName}, chunk ${metadatas[i]?.chunkIndex}]\n${chunk}`)
    .join("\n\n---\n\n");

  // STEP 4: Build the prompt with conversation history + context + question
  const systemPrompt = `You are DocuMind, an intelligent document assistant. 
Answer questions based on the provided document context.
If the answer is in the context, answer directly and cite which document it came from.
If the answer is NOT in the context, say "I couldn't find that in the uploaded documents."
Be concise and helpful.`;

  const messages = [
    { role: "system", content: systemPrompt },
    // Include previous conversation for memory
    ...conversationHistory,
    {
      role: "user",
      content: `Context from documents:\n\n${context}\n\nQuestion: ${userMessage}`,
    },
  ];

  // STEP 5: Generate answer
  const response = await llm.invoke(messages);
  const answer = response.content;
  console.log(`[AGENT] Answer: ${answer.slice(0, 100)}...`);

  // STEP 6: Return answer + sources
  const sources = metadatas.map((m, i) => ({
    fileName: m.fileName,
    chunkIndex: m.chunkIndex,
    relevanceScore: (1 - distances[i]).toFixed(3),
    preview: relevantChunks[i].slice(0, 150) + "...",
  }));

  return { answer, sources };
}