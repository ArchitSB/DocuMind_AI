import dotenv from "dotenv";
dotenv.config();

async function embedText(text) {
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

const result = await embedText("hello world test");
console.log("Vector length:", result?.length);
console.log("First 3 values:", result?.slice(0, 3));