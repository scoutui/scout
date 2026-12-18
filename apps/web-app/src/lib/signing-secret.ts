const PREFIX = "whsec_";
const SECRET_BYTES = 24;

/** A new secret for signing a webhook's messages, in the form Standard Webhooks gives: `whsec_` and 24 random bytes as base64. */
export function newSigningSecret(): string {
  return PREFIX + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(SECRET_BYTES))));
}

/** Whether `text` has the form `newSigningSecret` gives. */
export function isSigningSecret(text: string): boolean {
  return /^whsec_[A-Za-z0-9+/]{32}$/.test(text);
}
