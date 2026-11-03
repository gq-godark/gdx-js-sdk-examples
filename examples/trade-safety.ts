/**
 * Checks shared by the trader samples.
 * A post-only buy stays at least 500 under the mark, on the instrument tick.
 * After cancel, the sample's own order id must be absent.
 */

export function assertOrderAbsent(openIds: readonly string[], ownId: string): void {
  if (openIds.includes(ownId)) {
    throw new Error(`order still open: ${ownId}`);
  }
}
