// 384-dim embeddings. "local" runs all-MiniLM-L6-v2 on CPU (no API key, text never leaves the server).
// "openai" uses text-embedding-3-small truncated to 384 dims.
let extractor: any;
async function local(texts: string[]): Promise<number[][]> {
  if (!extractor) {
    const { pipeline } = await import("@huggingface/transformers");
    extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const t = await extractor(texts.slice(i, i + 16), { pooling: "mean", normalize: true });
    out.push(...(t.tolist() as number[][]));
  }
  return out;
}
async function openai(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 64) {
    const r = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: "text-embedding-3-small", dimensions: 384, input: texts.slice(i, i + 64) }),
    });
    if (!r.ok) throw new Error("Embedding request failed");
    out.push(...((await r.json()) as any).data.map((d: any) => d.embedding));
  }
  return out;
}
export const embed = (texts: string[]) => (process.env.EMBEDDING_PROVIDER === "openai" ? openai(texts) : local(texts));
export const vec = (v: number[]) => `[${v.join(",")}]`;
