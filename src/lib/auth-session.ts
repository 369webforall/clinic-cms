export function isAccountSessionValid(
  account: { isActive: boolean; updatedAt: Date } | null,
  accountUpdatedAt: string
) {
  return (
    account !== null &&
    account.isActive &&
    account.updatedAt.toISOString() === accountUpdatedAt
  );
}
