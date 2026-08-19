import { randomUUID } from "crypto";
import { MemoryStore } from "../adapters/memoryStore";
import { Enrollment, Journey } from "../types";

/**
 * Handles enrolling users into a journey.
 *
 * Enrollment is where a lot of subtle bugs live in real systems: a user must
 * start at the right step, with a correct `nextStepAt`, and the journey must
 * actually be valid. We validate up front and fail loudly rather than letting
 * a broken enrollment sit silently in the queue.
 */
export class EnrollmentService {
  constructor(private store: MemoryStore) {}

  enroll(journeyId: string, userId: string, now: Date = new Date()): Enrollment {
    const journey = this.store.getJourney(journeyId);
    if (!journey) {
      throw new Error(`Journey not found: ${journeyId}`);
    }
    this.validateJourney(journey);

    const firstStep = journey.steps[0];

    // If the journey opens with a delay, honour it. Otherwise the first step is
    // due immediately.
    const nextStepAt =
      firstStep.type === "delay"
        ? new Date(now.getTime() + firstStep.delayMinutes * 60_000)
        : new Date(now);

    const enrollment: Enrollment = {
      id: randomUUID(),
      journeyId,
      userId,
      status: "active",
      currentStepOrder: firstStep.order,
      nextStepAt,
      createdAt: new Date(now),
    };

    this.store.saveEnrollment(enrollment);
    return enrollment;
  }

  /** A journey must have steps, ordered contiguously, with valid message refs. */
  private validateJourney(journey: Journey): void {
    if (journey.steps.length === 0) {
      throw new Error(`Journey has no steps: ${journey.id}`);
    }
    const ordered = [...journey.steps].sort((a, b) => a.order - b.order);
    ordered.forEach((step, i) => {
      if (step.order !== i + 1) {
        throw new Error(
          `Journey ${journey.id} has a gap in step order near step ${step.order}`
        );
      }
      if (step.type === "send_message" && !step.messageId) {
        throw new Error(
          `send_message step ${step.order} in journey ${journey.id} is missing a messageId`
        );
      }
    });
  }
}
