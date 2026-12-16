import { env } from "@/config/env";
import { zarinpalOrigin } from "@/infrastructure/zarinpal/host";

const REQUEST_PATH = "/pg/v4/payment/request.json";
const VERIFY_PATH = "/pg/v4/payment/verify.json";
const REVERSE_PATH = "/pg/v4/payment/reverse.json";
const UNVERIFIED_PATH = "/pg/v4/payment/unVerified.json";

export type UnverifiedAuthority = {
  authority: string;
  amount: bigint;
};

export type GatewayCallResult = {
  networkError: boolean;
  code: number | null;
  authority: string;
  fee: bigint | null;
  refId: string;
  cardPan: string;
  cardHash: string;
  amount: bigint | null;
  authorities: UnverifiedAuthority[];
};

type GatewayOperation = "request" | "verify" | "reverse" | "unverified";

/** Why: payment, verify, and reverse share one JSON envelope and must not log it. */
async function postGateway(
  operation: GatewayOperation = "request",
  path: string = REQUEST_PATH,
  body: Record<string, unknown> = {},
): Promise<GatewayCallResult> {
  const url = `${zarinpalOrigin(env.zarinpalSandbox)}${path}`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    const text = await response.text();
    if (text.length > 1_000_000) return emptyGatewayResult(true);
    const parsed = parseGatewayBody(text);
    if (!parsed) return emptyGatewayResult(true);
    return parsed;
  } catch {
    console.error("[zarinpal] unavailable", operation);
    return emptyGatewayResult(true);
  }
}

/** Why: request sends the stored rial amount and keeps auto-verify off. */
export async function requestPayment(
  input: {
    amount?: bigint;
    description?: string;
    callbackUrl?: string;
    mobile?: string;
  } = {},
): Promise<GatewayCallResult> {
  const metadata: Record<string, string | boolean> = { auto_verify: false };
  const mobile = input.mobile ?? "";
  if (mobile.length > 0) metadata.mobile = mobile;
  return postGateway("request", REQUEST_PATH, {
    merchant_id: env.zarinpalMerchantId,
    amount: Number(input.amount ?? BigInt(0)),
    currency: "IRR",
    description: input.description ?? "",
    callback_url: input.callbackUrl ?? "",
    metadata,
  });
}

/** Why: verify must repeat the amount stored on the attempt, not a callback value. */
export async function verifyPayment(
  input: { amount?: bigint; authority?: string } = {},
): Promise<GatewayCallResult> {
  return postGateway("verify", VERIFY_PATH, {
    merchant_id: env.zarinpalMerchantId,
    amount: Number(input.amount ?? BigInt(0)),
    authority: input.authority ?? "",
  });
}

/** Why: reverse is a void of the authority and must not send ref_id. */
export async function reverseOnGateway(
  input: { authority?: string } = {},
): Promise<GatewayCallResult> {
  return postGateway("reverse", REVERSE_PATH, {
    merchant_id: env.zarinpalMerchantId,
    authority: input.authority ?? "",
  });
}

/** Why: a missed callback is recovered from paid-but-unverified authorities only. */
export async function listUnverified(): Promise<GatewayCallResult> {
  return postGateway("unverified", UNVERIFIED_PATH, {
    merchant_id: env.zarinpalMerchantId,
  });
}

/** Why: a missing or unreadable gateway body is a transport failure, not a rejection code. */
function emptyGatewayResult(networkError: boolean = true): GatewayCallResult {
  return {
    networkError,
    code: null,
    authority: "",
    fee: null,
    refId: "",
    cardPan: "",
    cardHash: "",
    amount: null,
    authorities: [],
  };
}

/** Why: success and error codes live in different places of the same envelope. */
function parseGatewayBody(text: string = ""): GatewayCallResult | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(quoteNumericRefId(text));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as { data?: unknown; errors?: unknown };
  const data = asRecord(record.data);
  const code = readCode(data, record.errors);
  return {
    networkError: false,
    code,
    authority: readString(data, "authority"),
    fee: readFee(data),
    refId: readRefId(data),
    cardPan: readString(data, "card_pan"),
    cardHash: readString(data, "card_hash"),
    amount: readAmount(data),
    authorities: readAuthorities(data),
  };
}

/** Why: ZarinPal puts the first success on data.code and rejections on errors.code. */
function readCode(data: Record<string, unknown> | null, errors: unknown): number | null {
  const dataCode = readNumber(data?.code);
  if (dataCode !== null) return dataCode;
  const errorRecord = asRecord(errors);
  const errorCode = readNumber(errorRecord?.code);
  if (errorCode !== null) return errorCode;
  if (Array.isArray(errors)) {
    const first = asRecord(errors[0]);
    return readNumber(first?.code);
  }
  return null;
}

/** Why: fee is optional and must stay a non-negative integer rial. */
function readFee(data: Record<string, unknown> | null): bigint | null {
  if (!data || !Object.prototype.hasOwnProperty.call(data, "fee")) return null;
  const fee = readNumber(data.fee);
  if (fee === null || fee < 0) return null;
  return BigInt(fee);
}

/** Why: an echoed amount is compared with the locked row and never trusted blindly. */
function readAmount(data: Record<string, unknown> | null): bigint | null {
  if (!data || !Object.prototype.hasOwnProperty.call(data, "amount")) return null;
  const amount = readNumber(data.amount);
  if (amount === null || amount < 0) return null;
  return BigInt(amount);
}

/** Why: JSON numbers above 2^53 would round ref_id before it is stored. */
function quoteNumericRefId(text: string = ""): string {
  return text.replace(/"ref_id"\s*:\s*(\d+)/g, '"ref_id":"$1"');
}

/** Why: ref_id is stored as text because the column is a string. */
function readRefId(data: Record<string, unknown> | null): string {
  const value = data?.ref_id;
  if (typeof value === "number" && Number.isInteger(value)) return String(value);
  if (typeof value === "string" && value.length > 0 && value.length <= 64) return value;
  return "";
}

/** Why: unverified recovery only needs authority and amount pairs. */
function readAuthorities(data: Record<string, unknown> | null): UnverifiedAuthority[] {
  const value = data?.authorities;
  if (!Array.isArray(value)) return [];
  const rows: UnverifiedAuthority[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const authority = readString(record, "authority");
    const amount = readNumber(record?.amount);
    if (authority.length === 0 || amount === null || amount < 0) continue;
    rows.push({ authority, amount: BigInt(amount) });
  }
  return rows;
}

/** Why: numeric gateway fields arrive as numbers or numeric strings. */
function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return null;
}

/** Why: optional strings from the gateway stay empty instead of undefined. */
function readString(data: Record<string, unknown> | null, key: string = ""): string {
  const value = data?.[key];
  if (typeof value !== "string") return "";
  return value;
}

/** Why: the envelope mixes objects, arrays, and empty error lists. */
function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
