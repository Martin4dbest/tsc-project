import "server-only";

import { getPaystackSecretKey } from "@/lib/payments/paystack";

const PAYSTACK_API = "https://api.paystack.co";

async function paystackRequest<T>(
  path: string,
  options?: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
  }
): Promise<T> {
  const response = await fetch(`${PAYSTACK_API}${path}`, {
    method: options?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${getPaystackSecretKey()}`,
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok || !result.status) {
    throw new Error(result.message || "Paystack request failed.");
  }

  return result as T;
}

export type PaystackBank = {
  id: number;
  name: string;
  code: string;
  slug?: string;
};

export async function getNigerianBanks() {
  return paystackRequest<{ status: boolean; data: PaystackBank[] }>(
    "/bank?country=nigeria&currency=NGN"
  );
}

export async function resolveNigerianBankAccount(
  accountNumber: string,
  bankCode: string
) {
  const params = new URLSearchParams({
    account_number: accountNumber,
    bank_code: bankCode,
  });

  return paystackRequest<{
    status: boolean;
    data: {
      account_number: string;
      account_name: string;
    };
  }>(`/bank/resolve?${params.toString()}`);
}

export async function createCommissionTransferRecipient(input: {
  accountName: string;
  accountNumber: string;
  bankCode: string;
  bankName: string;
}) {
  return paystackRequest<{
    status: boolean;
    data: {
      recipient_code: string;
      name: string;
      details: {
        account_number: string;
        bank_name: string;
        bank_code: string;
      };
    };
  }>("/transferrecipient", {
    method: "POST",
    body: {
      type: "nuban",
      name: input.accountName,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: "NGN",
      description: "TSC salesperson commission recipient",
    },
  });
}

export async function initiateCommissionTransfer(input: {
  amountKobo: number;
  recipientCode: string;
  reference: string;
  reason: string;
}) {
  return paystackRequest<{
    status: boolean;
    data: {
      transfer_code: string;
      reference: string;
      status: string;
      amount: number;
    };
  }>("/transfer", {
    method: "POST",
    body: {
      source: "balance",
      amount: input.amountKobo,
      recipient: input.recipientCode,
      reference: input.reference,
      reason: input.reason,
      currency: "NGN",
    },
  });
}

export async function verifyCommissionTransfer(reference: string) {
  return paystackRequest<{
    status: boolean;
    data: {
      reference: string;
      status: string;
      amount: number;
      currency: string;
      transfer_code: string;
      recipient: number | string;
      transferred_at?: string | null;
      failures?: unknown;
    };
  }>(`/transfer/verify/${encodeURIComponent(reference)}`);
}
