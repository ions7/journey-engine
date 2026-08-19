import { MemoryStore } from "../adapters/memoryStore";
import { Enrollment, Journey, JourneyStep, MessageSender } from "../types";

export interface ProcessorOptions {
  /** Max enrollments handled per tick, to bound work and provider load. */
  batchSize?: number;
}

/**
 * The processor is the heart of the engine.
 *
 * On each `tick()` it picks up enrollments whose next step is due, executes
 * that step (send a message, or simply pass through a delay), then schedules
 * the following step. It is designed to be run repeatedly on a timer (a cron
 * job, a worker loop, a serverless schedule) — each tick is independent and
 * safe to retry.
 */
export class Processor {
  private batchSize: number;

  constructor(
    private store: MemoryStore,
    private sender: MessageSender,
    options: ProcessorOptions = {}
  ) {
    this.batchSize = options.batchSize ?? 100;
  }

  /** Process one batch of due enrollments. Returns how many were handled. */
  async tick(now: Date = new Date()): Promise<number> {
    const due = this.store.findDueEnrollments(now, this.batchSize);

    for (const enrollment of due) {
      const journey = this.store.getJourney(enrollment.journeyId);

      // If the journey vanished or was paused, pause the enrollment rather than
      // crashing the whole batch.
      if (!journey || journey.status !== "active") {
        this.pause(enrollment, "journey_inactive");
        continue;
      }

      await this.advance(enrollment, journey, now);
    }

    return due.length;
  }

  /** Execute the current step and schedule the next one. */
  private async advance(
    enrollment: Enrollment,
    journey: Journey,
    now: Date
  ): Promise<void> {
    const currentStep = journey.steps.find(
      (s) => s.order === enrollment.currentStepOrder
    );

    if (!currentStep) {
      this.pause(enrollment, "invalid_step_reference");
      return;
    }

    if (currentStep.type === "send_message") {
      await this.executeSend(enrollment, journey, currentStep);
    }
    // A delay step needs no action here — the wait already happened before this
    // step became due. We just move on to scheduling the next step.

    this.scheduleNext(enrollment, journey, currentStep, now);
  }

  private async executeSend(
    enrollment: Enrollment,
    journey: Journey,
    step: Extract<JourneyStep, { type: "send_message" }>
  ): Promise<void> {
    const recipient = this.store.getRecipient(enrollment.userId);
    if (!recipient) {
      this.store.recordDelivery({
        enrollmentId: enrollment.id,
        journeyId: journey.id,
        userId: enrollment.userId,
        stepOrder: step.order,
        messageId: step.messageId,
        status: "failed",
        error: "recipient_not_found",
        createdAt: new Date(),
      });
      return;
    }

    const result = await this.sender.send(recipient, step.messageId);

    this.store.recordDelivery({
      enrollmentId: enrollment.id,
      journeyId: journey.id,
      userId: enrollment.userId,
      stepOrder: step.order,
      messageId: step.messageId,
      status: result.ok
        ? "sent"
        : result.error === "not_subscribed"
        ? "skipped_unsubscribed"
        : "failed",
      error: result.ok ? undefined : result.error,
      createdAt: new Date(),
    });
  }

  /** Work out the following step and update the enrollment accordingly. */
  private scheduleNext(
    enrollment: Enrollment,
    journey: Journey,
    currentStep: JourneyStep,
    now: Date
  ): void {
    const nextStep = journey.steps.find(
      (s) => s.order === currentStep.order + 1
    );

    if (!nextStep) {
      // No more steps: the user has finished the journey.
      this.store.saveEnrollment({
        ...enrollment,
        status: "completed",
      });
      return;
    }

    // A delay step pushes the schedule into the future; anything else is due now.
    const nextStepAt =
      nextStep.type === "delay"
        ? new Date(now.getTime() + nextStep.delayMinutes * 60_000)
        : new Date(now);

    this.store.saveEnrollment({
      ...enrollment,
      currentStepOrder: nextStep.order,
      nextStepAt,
    });
  }

  private pause(enrollment: Enrollment, reason: string): void {
    this.store.saveEnrollment({
      ...enrollment,
      status: "paused",
      pausedReason: reason,
    });
  }
}
