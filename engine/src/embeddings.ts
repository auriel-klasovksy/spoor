// On-device embeddings for identifying fields (commitment in field-understanding).
//
// The engine depends only on the Embedder interface. The default embedder is a small,
// dependency-free hashed n-gram embedding that runs anywhere the engine runs; a host may
// plug in a neural sentence-embedding model running on the device instead.

export interface Embedder {
  embed(text: string): Float32Array;
}

const DIM = 512;
const STOP = new Set(['the', 'a', 'an', 'your', 'you', 'of', 'please', 'enter', 'are', 'is', 'do', 'what', 'in', 'to', 'for', 'and', 'or', 'any', 'this', 'with', 'if', 'will', 'be', 'by', 'on', 'have', 'our', 'we', 'us', 'at']);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

export class HashedNgramEmbedder implements Embedder {
  private cache = new Map<string, Float32Array>();

  embed(text: string): Float32Array {
    const cached = this.cache.get(text);
    if (cached) return cached;
    const v = new Float32Array(DIM);
    const words = tokens(text);
    for (const w of words) {
      v[hash('w:' + w) % DIM] += 2;
      const padded = `#${w}#`;
      for (let i = 0; i + 3 <= padded.length; i++) v[hash('c:' + padded.slice(i, i + 3)) % DIM] += 1;
    }
    for (let i = 0; i + 1 < words.length; i++) v[hash('b:' + words[i] + ' ' + words[i + 1]) % DIM] += 1.5;
    let norm = 0;
    for (const x of v) norm += x * x;
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < DIM; i++) v[i] /= norm;
    this.cache.set(text, v);
    return v;
  }
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

export function similarity(e: Embedder, a: string, b: string): number {
  return cosine(e.embed(a), e.embed(b));
}
