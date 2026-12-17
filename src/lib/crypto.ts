/**
 * Utility to hash strings using standard SHA-256 via browser Web Crypto API.
 */
export async function hashPasswordSHA256(password: string): Promise<string> {
  const clean = password.trim();
  if (!clean) return '';

  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(clean);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback for Node.js / non-browser test environment
  try {
    const cryptoModule = await import('crypto');
    return cryptoModule.createHash('sha256').update(clean).digest('hex');
  } catch {
    return clean;
  }
}

/**
 * Verify if a plain password matches the expected SHA-256 hash.
 */
export async function verifyPasswordSHA256(password: string, expectedHash: string): Promise<boolean> {
  if (!password || !expectedHash) return false;
  const computed = await hashPasswordSHA256(password);
  return computed.toLowerCase() === expectedHash.trim().toLowerCase();
}

/**
 * Hash Kiosk Screen PIN using SHA-256 with fixed application salt.
 */
export async function hashKioskPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!clean) return '';
  return hashPasswordSHA256(`rfid-ekonomika-pin-v2:${clean}`);
}

/**
 * Verify if a plain input PIN matches the stored Kiosk PIN hash.
 */
export async function verifyKioskPinHash(inputPin: string, storedHash: string): Promise<boolean> {
  if (!inputPin || !storedHash) return false;
  const computed = await hashKioskPin(inputPin);
  return computed.toLowerCase() === storedHash.trim().toLowerCase();
}
