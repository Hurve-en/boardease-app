import {api} from "@/lib/api";

export type AdminBill = {
  billId: string;
  tenantName: string;
  roomNumber: string | null;
  billingMonth: string;
  totalAmount: string;
  outstandingBalance: string;
  dueDate: string;
  status: "paid" | "partial" | "unpaid";
};

export type PaymentSubmission = {
  submissionId: string;
  billId: string;
  submittedBy: string;
  amount: string;
  referenceNumber: string | null;
  receiptUrl: string | null;
  status: "pending" | "approved" | "needs_update";
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  paymentDate: string | null;
  tenantFirstName: string | null;
  tenantLastName: string | null;
  billingMonth: string;
  outstandingBalance: string;
};

type BillListResponse = {bills: AdminBill[]};

export async function fetchAdminPayments(month: string, signal: AbortSignal) {
  const [billData, submissions] = await Promise.all([
    api<BillListResponse>(`/api/bills?month=${encodeURIComponent(month)}`, {signal}),
    api<PaymentSubmission[]>("/api/payment-submissions", {signal}),
  ]);
  return {bills: billData.bills, submissions};
}

// The screen stays locked while saving, so no request may hang.
export async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  message = "The server didn’t respond. Please try again.",
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await run(controller.signal);
  } catch (cause) {
    if (!controller.signal.aborted) throw cause;
    throw new Error(message);
  } finally {
    clearTimeout(timer);
  }
}

// A write that times out may still have reached the server.
const postPayment = (body: object) =>
  withTimeout(
    (signal) =>
      api("/api/payments", {method: "POST", body: JSON.stringify(body), signal}),
    "The server didn’t respond. The payment may or may not have been saved.",
  );

export function approvePaymentSubmission(
  submission: PaymentSubmission,
  paymentDate: string,
) {
  return postPayment({
    billId: submission.billId,
    amount: Number(submission.amount),
    paymentDate,
    submissionId: submission.submissionId,
  });
}

export function updatePaymentSubmission(
  submissionId: string,
  status: "pending" | "needs_update",
  reviewNote?: string,
) {
  return withTimeout((signal) =>
    api("/api/payment-submissions", {
      method: "PATCH",
      body: JSON.stringify({submissionId, status, reviewNote}),
      signal,
    }),
  );
}

export function recordManualPayment(
  billId: string,
  amount: number,
  paymentDate: string,
) {
  return postPayment({billId, amount, paymentDate});
}
