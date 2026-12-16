/** Why: raw SQL returns the mapped status text, while Prisma updates use the enum name. */
export function isPendingStatus(status: string = ""): boolean {
  return status === "10-pending" || status === "pending";
}

/** Why: a credit may be finished only from a payment that is still open or already successful. */
export function isSuccessfulStatus(status: string = ""): boolean {
  return status === "50-successful" || status === "successful";
}
