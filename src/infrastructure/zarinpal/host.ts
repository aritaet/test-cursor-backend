/** Why: sandbox and production must never be mixed on one payment. */
export function zarinpalOrigin(sandbox: boolean = true): string {
  if (sandbox) return "https://sandbox.zarinpal.com";
  return "https://payment.zarinpal.com";
}

/** Why: the browser must open StartPay on the same host that issued the authority. */
export function zarinpalStartPayUrl(authority: string = "", sandbox: boolean = true): string {
  return `${zarinpalOrigin(sandbox)}/pg/StartPay/${encodeURIComponent(authority)}`;
}
