import { MemoryStore } from "../adapters/memoryStore";

export interface DeliveryStats {
  delivered: number;
  unsubscribed: number;
  failed: number;
  deliveryRate: number;
}

/**
 * Turns raw delivery records into the numbers that actually matter when you
 * run lifecycle messaging: how many landed, how many were skipped because the
 * user unsubscribed, and how many genuinely failed.
 *
 * Delivery rate deliberately excludes unsubscribes from the denominator —
 * an unsubscribed user is not a delivery failure, and counting them as one
 * makes a healthy campaign look broken.
 */
export function deliveryStats(
  store: MemoryStore,
  journeyId?: string
): DeliveryStats {
  const records = store
    .allDeliveries()
    .filter((r) => !journeyId || r.journeyId === journeyId);

  const delivered = records.filter((r) => r.status === "sent").length;
  const unsubscribed = records.filter(
    (r) => r.status === "skipped_unsubscribed"
  ).length;
  const failed = records.filter((r) => r.status === "failed").length;

  const denominator = delivered + failed;
  const deliveryRate = denominator === 0 ? 0 : delivered / denominator;

  return { delivered, unsubscribed, failed, deliveryRate };
}
