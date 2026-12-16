// Pulls the chat .txt out of a WhatsApp export .zip, entirely in the browser:
// the archive (and any media in it) never leaves the device.

import { AppError } from "./errors";

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;

export async function extractChatFromZip(zip: Blob, maxBytes: number): Promise<string> {
  const invalid = new AppError("zipInvalid");
  const read = async (start: number, end: number) =>
    new DataView(await zip.slice(start, end).arrayBuffer());

  // The end-of-central-directory record sits in the last 64KB.
  const tailStart = Math.max(0, zip.size - 65557);
  const tail = await read(tailStart, zip.size);
  let eocd = tail.byteLength - 22;
  while (eocd >= 0 && tail.getUint32(eocd, true) !== EOCD) eocd--;
  if (eocd < 0) throw invalid;

  const count = tail.getUint16(eocd + 10, true);
  const dirSize = tail.getUint32(eocd + 12, true);
  const dirStart = tail.getUint32(eocd + 16, true);
  const dir = await read(dirStart, dirStart + dirSize);

  let entry: { method: number; packed: number; size: number; offset: number } | null = null;
  for (let i = 0, p = 0; i < count && p + 46 <= dir.byteLength; i++) {
    if (dir.getUint32(p, true) !== CENTRAL) throw invalid;
    const nameLength = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLength));
    if (name.toLowerCase().endsWith(".txt") && (!entry || name.endsWith("_chat.txt"))) {
      entry = {
        method: dir.getUint16(p + 10, true),
        packed: dir.getUint32(p + 20, true),
        size: dir.getUint32(p + 24, true),
        offset: dir.getUint32(p + 42, true),
      };
    }
    p += 46 + nameLength + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }

  if (!entry) throw new AppError("zipNoChat");
  if (entry.size > maxBytes) throw new AppError("fileTooLarge");

  const header = await read(entry.offset, entry.offset + 30);
  const dataStart = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = zip.slice(dataStart, dataStart + entry.packed);

  if (entry.method === 0) return data.text();
  if (entry.method !== 8 || typeof DecompressionStream === "undefined") {
    throw new AppError("zipUnsupported");
  }
  return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}
