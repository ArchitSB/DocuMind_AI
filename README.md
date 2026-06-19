# DocuMind AI

> An Agentic RAG system that chats with your documents and searches the web when it can't find the answer locally.

![DocuMind AI](frontend/public/image1.png)

---

## Features

- **PDF ingestion** — upload documents; they're parsed, chunked, and embedded into a local vector store
- **Semantic search** — cosine similarity over Gemini `text-embedding-001` vectors (3072-dim) against ChromaDB
- **Agentic routing** — the agent autonomously decides whether to answer from docs or fall back to live web search based on a relevance threshold (cosine distance < 0.4)
- **Source citations** — every response includes document chunks or web URLs with relevance scores and text previews
- **Conversation memory** — full multi-turn history is forwarded on every request; the model maintains context across the session
- **Dark developer UI** — monospace, terminal-aesthetic React frontend; no component libraries

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          INGESTION PIPELINE                         │
│                                                                     │
│   PDF Upload ──► pdf-parse-new ──► RecursiveCharacterTextSplitter   │
│                                     (1000 chars / 200 overlap)      │
│                                           │                         │
│                                           ▼                         │
│                              Gemini Embedding 001 API               │
│                              (3072-dim float vectors)               │
│                                           │                         │
│                                           ▼                         │
│                              ChromaDB (cosine space)                │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                           QUERY / AGENT LOOP                        │
│                                                                     │
│   User Message                                                      │
│        │                                                            │
│        ▼                                                            │
│   Gemini Embedding 001  ──►  ChromaDB top-3 query                   │
│                                      │                              │
│               ┌──────────────────────┴──────────────────────┐      │
│               │                                             │       │
│        distance < 0.4                              distance ≥ 0.4   │
│               │                                             │       │
│               ▼                                             ▼       │
│      ┌─────────────────┐                       ┌──────────────────┐ │
│      │  PATH A · DOCS  │                       │  PATH B · WEB   │ │
│      │                 │                       │                  │ │
│      │ Build context   │                       │ Tavily Search    │ │
│      │ from chunks +   │                       │ API → top-3 web  │ │
│      │ metadata        │                       │ results          │ │
│      └────────┬────────┘                       └───────┬──────────┘ │
│               │                                        │            │
│               └──────────────┬─────────────────────────┘           │
│                              │                                      │
│                              ▼                                      │
│                   Gemini 2.5 Flash (LLM)                            │
│              [system + history + context + query]                   │
│                              │                                      │
│                              ▼                                      │
│              { answer, sources[], searchType }                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 5 |
| Agent / Orchestration | LangChain.js (`@langchain/core`, `@langchain/community`) |
| LLM | Google Gemini 2.5 Flash (`gemini-2.5-flash`) |
| Embeddings | Gemini Embedding 001 (`gemini-embedding-001`, 3072-dim) |
| Vector DB | ChromaDB (local, cosine similarity, HTTP mode) |
| Web Search | Tavily Search API |
| PDF Parsing | `pdf-parse-new` |
| Frontend | React 19, Vite 8 |

---

## Agent Routing Logic

The system uses a single cosine distance threshold to decide how to answer every query — no LLM call required for routing.

### Path A — Answer from documents
```
distance < 0.4  →  at least one chunk is semantically close to the query
```
Top-3 chunks are pulled from ChromaDB, formatted as `[Source: fileName, chunk N]`, and passed as context to Gemini 2.5 Flash. The response includes document sources with relevance scores computed as `1 - distance`.

### Path B — Live web search fallback
```
distance ≥ 0.4  →  no sufficiently relevant chunk found in the corpus
```
The original query is forwarded to Tavily Search API (top-3 results). Web results are injected as context and the LLM answer explicitly signals that the information came from the web, not uploaded documents.

### Path C — Nothing found
If Tavily returns zero results, the agent surfaces a graceful message asking the user to rephrase or upload a relevant document.

---

## Project Structure

```
DocuMind_AI/
├── backend/
│   └── src/
│       ├── index.js      # Express server — routes for ingest / chat / documents
│       ├── ingest.js     # PDF parse → chunk → embed → store in ChromaDB
│       ├── agent.js      # Embed query → ChromaDB search → route → LLM generate
│       └── memory.js     # Conversation memory utilities
├── frontend/
│   └── src/
│       ├── App.jsx
│       └── components/
│           ├── FileUpload.jsx     # Drag-and-drop upload with progress
│           ├── DocumentList.jsx   # Lists ingested documents
│           ├── ChatWindow.jsx     # Multi-turn chat interface
│           └── MessageBubble.jsx  # Message + collapsible source citations
└── README.md
```

---

## Setup

### Prerequisites

- Node.js 18+
- Python 3.10+ (for ChromaDB server)
- [Google AI Studio API key](https://aistudio.google.com/app/apikey)
- [Tavily API key](https://tavily.com)

### 1. Clone

```bash
git clone <repo-url>
cd DocuMind_AI
```

### 2. Backend

```bash
cd backend
npm install
```

### 3. ChromaDB server

ChromaDB runs as a local Python HTTP server. Start it once and leave it running.

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install chromadb
chroma run --path ./chroma      # listens on :8000 by default
```

### 4. Environment variables

Create `backend/.env`:

```env
GOOGLE_API_KEY=your_google_api_key
TAVILY_API_KEY=your_tavily_api_key
CHROMA_URL=http://localhost:8000
PORT=3001
```

### 5. Start backend

```bash
# from backend/
npm start          # node src/index.js
npm run dev        # node --watch (hot reload)
```

### 6. Start frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GOOGLE_API_KEY` | Yes | Google AI Studio key — used for both LLM and embeddings |
| `TAVILY_API_KEY` | Yes | Tavily Search API key — web search fallback |
| `CHROMA_URL` | Yes | ChromaDB server URL (default: `http://localhost:8000`) |
| `PORT` | No | Backend port (default: `3001`) |

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/ingest` | Upload a PDF (`multipart/form-data`, field: `file`) — parse, embed, store |
| `POST` | `/api/chat` | Send a message; body: `{ message, history[] }` — returns `{ answer, sources[], searchType }` |
| `GET` | `/api/documents` | List all documents ingested in the current server session |

### `POST /api/chat` — request / response

```json
// Request
{
  "message": "What are the key findings?",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}

// Response — Path A (document)
{
  "answer": "The key findings are...",
  "searchType": "document",
  "sources": [
    {
      "type": "document",
      "fileName": "report.pdf",
      "chunkIndex": 3,
      "relevanceScore": "0.872",
      "preview": "..."
    }
  ]
}

// Response — Path B (web)
{
  "answer": "According to web sources...",
  "searchType": "web",
  "sources": [
    {
      "type": "web",
      "url": "https://...",
      "title": "...",
      "preview": "..."
    }
  ]
}
```

---

## How It Works — Embedding & Distance

Chunks and queries are both embedded with `gemini-embedding-001` (3072-dim). ChromaDB stores vectors in cosine space (`hnsw:space: cosine`), so distances are in `[0, 2]` — `0` is identical, `2` is opposite.

The relevance threshold `0.4` means: if the closest chunk is more than 40% of the way to being completely unrelated, don't trust it. Tune this constant in `backend/src/agent.js` (`RELEVANCE_THRESHOLD`) to trade off precision vs. fallback rate.
