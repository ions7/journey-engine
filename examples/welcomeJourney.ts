/**
 * Runnable demo: a 3-step welcome journey.
 *
 *   Step 1  send "welcome"      (immediately on enrollment)
 *   Step 2  wait 2 minutes
 *   Step 3  send "day-1-tips"
 *
 * To keep the demo fast, the processor is driven with a simulated clock rather
 * than real wall-clock time, so the 2-minute delay resolves instantly.
 *
 * Run with:  npm run demo
 */
import { MemoryStore } from "../src/adapters/memoryStore";
import { ConsoleSender } from "../src/adapters/consoleSender";
import { EnrollmentService } from "../src/core/enrollmentService";
import { Processor } from "../src/core/processor";
import { deliveryStats } from "../src/core/analytics";
import { Journey } from "../src/types";

async function main() {
  const store = new MemoryStore();
  const sender = new ConsoleSender(0.15); // 15% simulated failure rate
  const enrollments = new EnrollmentService(store);
  const processor = new Processor(store, sender, { batchSize: 50 });

  // Define a journey.
  const journey: Journey = {
    id: "welcome",
    name: "Welcome Journey",
    status: "active",
    steps: [
      { type: "send_message", order: 1, messageId: "welcome" },
      { type: "delay", order: 2, delayMinutes: 2 },
      { type: "send_message", order: 3, messageId: "day-1-tips" },
    ],
  };
  store.saveJourney(journey);

  // Create some recipients — one of them unsubscribed.
  const users = ["alice", "bob", "carol", "dave", "erin"];
  users.forEach((userId, i) =>
    store.saveRecipient({ userId, subscribed: i !== 2 }) // carol unsubscribed
  );

  // Simulated clock. Each tick we advance time by a minute and process.
  let clock = new Date("2026-01-01T09:00:00Z");

  // Enrol everyone at the simulated start time.
  users.forEach((userId) => enrollments.enroll("welcome", userId, clock));

  console.log("Starting journey run...\n");

  for (let minute = 0; minute <= 4; minute++) {
    console.log(`t+${minute}m:`);
    const handled = await processor.tick(clock);
    if (handled === 0) console.log("  (nothing due)");
    clock = new Date(clock.getTime() + 60_000);
  }

  // Report.
  const stats = deliveryStats(store, "welcome");
  console.log("\nDelivery report:");
  console.log(`  delivered:    ${stats.delivered}`);
  console.log(`  unsubscribed: ${stats.unsubscribed}`);
  console.log(`  failed:       ${stats.failed}`);
  console.log(`  delivery rate: ${(stats.deliveryRate * 100).toFixed(1)}%`);

  const completed = store
    .allEnrollments()
    .filter((e) => e.status === "completed").length;
  console.log(`\n${completed}/${users.length} users completed the journey.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
