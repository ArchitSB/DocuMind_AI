# DocuMind AI

> Chat with your PDF documents using AI — powered by RAG, Gemini, and ChromaDB.

![DocuMind AI screenshot](frontend/public/image.png)

---

## What it is

DocuMind AI is a **Retrieval-Augmented Generation (RAG)** application that lets you upload PDF documents and ask natural-language questions about them. The system retrieves the most relevant passages from your documents and uses Google Gemini to generate grounded, cited answers — complete with source attribution and relevance scores.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite, plain CSS (no UI libraries) |
| Backend | Node.js + Express 5 |
| LLM | Google Gemini 2.5 Flash (`gemini-2.5-flash`) |
| Embeddings | Gemini Embedding 001 (`gemini-embedding-001`) |
| Vector DB | ChromaDB (local, cosine similarity) |
| PDF Parsing | `pdf-parse-new` |
| Text Splitting | LangChain `RecursiveCharacterTextSplitter` |

---

## Architecture

```
User uploads PDF
       │
       ▼
  [Express /api/ingest]
       │
       ├─ pdf-parse-new → extract raw text
       ├─ RecursiveCharacterTextSplitter → 1000-char chunks, 200 overlap
       ├─ Gemini Embedding 001 → embed each chunk
       └─ ChromaDB → store vectors + metadata

User sends a question
       │
       ▼
  [Express /api/chat]
       │
       ├─ Embed the question (Gemini Embedding 001)
       ├─ ChromaDB cosine search → top-3 relevant chunks
       ├─ Build prompt: system + conversation history + context + question
       ├─ Gemini 2.5 Flash → generate answer
       └─ Return { answer, sources[] }

Sources include: fileName, chunkIndex, relevanceScore, preview text
```

---

## Project Structure

```
DocuMind_AI/
├── backend/
│   ├── src/
│   │   ├── index.js      # Express server — /api/ingest, /api/chat, /api/documents
│   │   ├── ingest.js     # PDF parsing, chunking, embedding, ChromaDB storage
│   │   ├── agent.js      # RAG query logic — embed → retrieve → generate
│   │   └── memory.js     # (conversation memory utilities)
│   ├── uploads/          # Uploaded PDFs stored here
│   ├── chroma/           # ChromaDB data directory
│   ├── venv/             # Python venv for ChromaDB server
│   └── .env              # GOOGLE_API_KEY, CHROMA_URL
│
└── frontend/
    ├── src/
    │   ├── App.jsx               # Root layout — sidebar + chat area
    │   └── components/
    │       ├── FileUpload.jsx    # Drag-and-drop PDF upload with progress
    │       ├── DocumentList.jsx  # Lists all ingested documents
    │       ├── ChatWindow.jsx    # Chat interface with history management
    │       └── MessageBubble.jsx # Message rendering + collapsible sources
    └── public/
        └── image.png             # App screenshot
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.10+ (for ChromaDB)
- A Google AI Studio API key with access to Gemini models

### 1. Clone the repo

```bash
git clone <repo-url>
cd DocuMind_AI
```

### 2. Set up the backend

```bash
cd backend
npm install
```

Create a `.env` file:

```env
GOOGLE_API_KEY=your_google_api_key_here
CHROMA_URL=http://localhost:8000
PORT=3001
```

### 3. Start ChromaDB

ChromaDB runs as a local Python server. Set up the venv and start it:

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install chromadb
chroma run --path ./chroma
```

Leave this running. It listens on `http://localhost:8000` by default.

### 4. Start the backend

In a new terminal:

```bash
cd backend
npm start          # or: npm run dev  (hot-reload with --watch)
```

The backend runs on `http://localhost:3001`.

### 5. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## API Reference

### `POST /api/ingest`

Upload and ingest a PDF document.

- **Content-Type:** `multipart/form-data`
- **Field:** `file` — PDF file

```json
// Response
{
  "success": true,
  "document": {
    "docId": "uuid",
    "fileName": "report.pdf",
    "chunksStored": 42,
    "uploadedAt": "2025-06-16T10:00:00.000Z"
  }
}
```

### `POST /api/chat`

Send a question and receive a grounded answer.

```json
// Request
{
  "message": "What are the key findings?",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}

// Response
{
  "answer": "The key findings are...",
  "sources": [
    {
      "fileName": "report.pdf",
      "chunkIndex": 3,
      "relevanceScore": "0.872",
      "preview": "First 150 chars of the chunk..."
    }
  ]
}
```

### `GET /api/documents`

List all ingested documents for the current server session.

```json
{
  "documents": [
    {
      "docId": "uuid",
      "fileName": "report.pdf",
      "chunksStored": 42,
      "uploadedAt": "2025-06-16T10:00:00.000Z"
    }
  ]
}
```

---

## Features

- **Drag-and-drop upload** — drop a PDF or click to browse; shows live upload progress
- **Automatic chunking** — splits documents into 1000-character overlapping chunks for precise retrieval
- **Semantic search** — cosine similarity search over Gemini embeddings finds the most relevant passages
- **Multi-turn chat** — full conversation history is passed on every request so the model maintains context
- **Source attribution** — every AI response shows which document chunks were used, with relevance % and a text preview
- **Dark terminal UI** — monochrome, monospace aesthetic; no Tailwind, no component libraries
