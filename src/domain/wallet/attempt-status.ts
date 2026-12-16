/** Why: raw SQL returns the mapped status text, while Prisma updates use the enum name. */
export function isPendingStatus(status: string = ""): boolean {
  return status === "10-pending" || status === "pending";
}

/** Why: a credit may be finished only from a payment that is still open or already successful. */
export function isSuccessfulStatus(status: string = ""): boolean {
  return status === "50-successful" || status === "successful";
}

/** Why: a timed-out void stays open so the same reverse can be completed once. */
export function isReversePendingStatus(status: string = ""): boolean {
  return status === "70-reverse_pending" || status === "reverse_pending";
}

/** Why: a finished void must not debit the ledger a second time. */
export function isReversedStatus(status: string = ""): boolean {
  return status === "90-reversed" || status === "reversed";
}
