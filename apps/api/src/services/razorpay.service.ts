import crypto from "node:crypto";
import Razorpay from "razorpay";
import { env } from "../config/env";
import { ServiceUnavailableError } from "../utils/errors";

export function isRazorpayConfigured(): boolean {
  return Boolean(
    env.razorpayKeyId &&
      !env.razorpayKeyId.includes("replace_me") &&
      env.razorpayKeySecret &&
      !env.razorpayKeySecret.includes("replace_with"),
  );
}

function getRazorpayClient(): Razorpay {
  if (!isRazorpayConfigured()) {
    throw new ServiceUnavailableError(
      "Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured",
    );
  }
  return new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret,
  });
}

export async function createRazorpayOrder(params: {
  amountInInr: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}) {
  const client = getRazorpayClient();
  const amountSubunits = Math.round(params.amountInInr * 100);
  return client.orders.create({
    amount: amountSubunits,
    currency: params.currency,
    receipt: params.receipt,
    notes: params.notes,
  });
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!env.razorpayKeySecret || env.razorpayKeySecret.includes("replace_with")) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", env.razorpayKeySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(params.signature, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(rawBody: string | Buffer, signature: string): boolean {
  if (!env.razorpayWebhookSecret || env.razorpayWebhookSecret.includes("replace_with")) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", env.razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function issueRazorpayRefund(paymentId: string, amountInInr?: number) {
  const client = getRazorpayClient();
  return client.payments.refund(paymentId, {
    ...(amountInInr ? { amount: Math.round(amountInInr * 100) } : {}),
  });
}
