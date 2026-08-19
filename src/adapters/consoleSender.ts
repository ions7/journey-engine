import { MessageSender, Recipient } from "../types";

/**
 * A demo message sender that logs to the console instead of calling a real
 * provider. It simulates a small failure rate so the delivery-tracking and
 * unsubscribe logic in the engine can be observed end to end.
 *
 * Replace this with a real adapter (push provider, email, SMS, webhook) that
 * implements the same `MessageSender` interface.
 */
export class ConsoleSender implements MessageSender {
  constructor(private failureRate = 0.1) {}

  async send(
    recipient: Recipient,
    messageId: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!recipient.subscribed) {
      return { ok: false, error: "not_subscribed" };
    }
    if (Math.random() < this.failureRate) {
      return { ok: false, error: "provider_timeout" };
    }
    console.log(
      `  → sent "${messageId}" to ${recipient.userId}`
    );
    return { ok: true };
  }
}
