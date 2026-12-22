/**
 * Encodage compact sans serveur via CompressionStream('deflate-raw') + Base64URL.
 * Utilisé pour les paquets de relecture (#relecture=...) et les parcours thématiques (#parcours=...).
 * N'utilise jamais brotli (absent de Chrome/Edge).
 */

export const MAX_URL_TOKEN_CHARS = 2000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(token: string): Uint8Array {
  const padded = token.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function compressionDisponible(): boolean {
  return typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";
}

export async function compresserPaquet(
  data: unknown,
  maxChars = MAX_URL_TOKEN_CHARS,
): Promise<{ token: string; tropLong: boolean }> {
  const json = JSON.stringify(data);
  const rawBytes = new TextEncoder().encode(json);

  if (!compressionDisponible()) {
    const token = bytesToBase64Url(rawBytes);
    return { token, tropLong: token.length > maxChars };
  }

  const cs = new CompressionStream("deflate-raw");
  const writer = cs.writable.getWriter();
  // Consommer cs.readable en parallèle pour éviter tout interblocage du flux Web Streams
  const readPromise = new Response(cs.readable).arrayBuffer();
  await writer.write(rawBytes);
  await writer.close();
  const compressed = new Uint8Array(await readPromise);
  const token = bytesToBase64Url(compressed);
  return { token, tropLong: token.length > maxChars };
}

export async function decompresserPaquet<T = unknown>(token: string): Promise<T | null> {
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const bytes = base64UrlToBytes(token);
    if (!compressionDisponible()) {
      const text = new TextDecoder().decode(bytes);
      return JSON.parse(text) as T;
    }
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    const readPromise = new Response(ds.readable).arrayBuffer();
    await writer.write(bytes);
    await writer.close();
    const out = new Uint8Array(await readPromise);
    const text = new TextDecoder().decode(out);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function lireHashParam(
  name: string,
  hash = typeof window !== "undefined" ? window.location.hash : "",
): string | null {
  if (!hash || hash.length < 2) return null;
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(body);
  const val = params.get(name);
  return val && val.trim().length > 0 ? val.trim() : null;
}
