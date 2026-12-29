const utf8 = new TextEncoder();
function key(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    utf8.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
export async function sign(
  raw: string,
  timestamp: number | string,
  secret: string,
) {
  const bytes = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    utf8.encode(timestamp + "." + raw),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verify(
  raw: string,
  headers: Headers,
  secret: string,
  now = Math.floor(Date.now() / 1000),
) {
  const stamp = headers.get("X-LendLoop-Timestamp") ?? "",
    signature = headers.get("X-LendLoop-Signature") ?? "";
  if (
    !secret ||
    !/^\d{10}$/.test(stamp) ||
    Math.abs(Number(stamp) - now) > 300 ||
    !/^([0-9a-f]{64})$/.test(signature)
  )
    return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) =>
    parseInt(pair, 16),
  );
  return crypto.subtle.verify(
    "HMAC",
    await key(secret),
    bytes,
    utf8.encode(stamp + "." + raw),
  );
}
