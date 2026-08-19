import { MemoryStore } from "../adapters/memoryStore";
import { EnrollmentService } from "./enrollmentService";
import { Processor } from "./processor";
import { deliveryStats } from "./analytics";
import { Journey, MessageSender, Recipient } from "../types";

/** A sender that always succeeds, for deterministic tests. */
class AlwaysOkSender implements MessageSender {
  sent: { userId: string; messageId: string }[] = [];
  async send(recipient: Recipient, messageId: string) {
    if (!recipient.subscribed) return { ok: false, error: "not_subscribed" };
    this.sent.push({ userId: recipient.userId, messageId });
    return { ok: true };
  }
}

function buildJourney(): Journey {
  return {
    id: "j1",
    name: "Test Journey",
    status: "active",
    steps: [
      { type: "send_message", order: 1, messageId: "hello" },
      { type: "delay", order: 2, delayMinutes: 5 },
      { type: "send_message", order: 3, messageId: "followup" },
    ],
  };
}

describe("Processor", () => {
  it("advances a user through every step and completes the journey", async () => {
    const store = new MemoryStore();
    const sender = new AlwaysOkSender();
    const enroll = new EnrollmentService(store);
    const processor = new Processor(store, sender);

    store.saveJourney(buildJourney());
    store.saveRecipient({ userId: "u1", subscribed: true });
    let clock = new Date("2026-01-01T00:00:00Z");
    const e = enroll.enroll("j1", "u1", clock);

    // Step 1 sends immediately.
    await processor.tick(clock);
    expect(sender.sent.map((s) => s.messageId)).toContain("hello");

    // Step 2 is a 5-minute delay; not due yet at t+1m.
    clock = new Date(clock.getTime() + 60_000);
    await processor.tick(clock);
    expect(sender.sent).toHaveLength(1);

    // After the delay elapses, one tick advances past the delay step and the
    // next makes step 3 due, sending the follow-up and completing the journey.
    clock = new Date(clock.getTime() + 6 * 60_000);
    await processor.tick(clock);
    await processor.tick(clock);
    expect(sender.sent.map((s) => s.messageId)).toContain("followup");

    const completed = store
      .allEnrollments()
      .find((x) => x.id === e.id);
    expect(completed?.status).toBe("completed");
  });

  it("counts an unsubscribed user as skipped, not failed", async () => {
    const store = new MemoryStore();
    const sender = new AlwaysOkSender();
    const enroll = new EnrollmentService(store);
    const processor = new Processor(store, sender);

    store.saveJourney(buildJourney());
    store.saveRecipient({ userId: "u2", subscribed: false });
    const clock = new Date("2026-01-01T00:00:00Z");
    enroll.enroll("j1", "u2", clock);

    await processor.tick(clock);

    const stats = deliveryStats(store, "j1");
    expect(stats.unsubscribed).toBe(1);
    expect(stats.failed).toBe(0);
  });
});
