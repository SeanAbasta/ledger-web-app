// Small ULID: 48-bit time + 80-bit randomness, Crockford base32, sortable by creation time.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function ulid(now: number = Date.now()): string {
  let t = now;
  let time = "";
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let rand = "";
  for (let i = 0; i < 16; i++) rand += ALPHABET[(bytes[i] ?? 0) % 32];
  return time + rand;
}

/** When a ULID was made, as an ISO time; undefined for an id that is not one. */
export function ulidTime(id: string): string | undefined {
  if (id.length !== 26) return undefined;
  let t = 0;
  for (const ch of id.slice(0, 10)) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return undefined;
    t = t * 32 + v;
  }
  return t <= 8.64e15 ? new Date(t).toISOString() : undefined;
}
