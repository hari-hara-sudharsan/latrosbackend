// aiServices.js
import fetch from "node-fetch";

export async function askAI(question) {
  try {
    // Calls the local Ollama server (change "phi" to "gemma" or "tinyllama")
    const resp = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "phi",   // or "tinyllama", or "gemma"
        prompt: question,
        stream: false
      }),
    });

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Ollama error ${resp.status}: ${text}`);
    }

    const data = await resp.json();
    if (data.response) return data.response.trim();
    return "Sorry, I don't know the answer.";
  } catch (err) {
    console.error("askAI error:", err);
    return "AI service is unavailable at the moment.";
  }
}
