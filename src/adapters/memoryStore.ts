import {
  Journey,
  Enrollment,
  Recipient,
  DeliveryRecord,
} from "../types";

/**
 * A tiny in-memory persistence layer.
 *
 * In a real deployment these would be Postgres tables. The engine only depends
 * on the method signatures here, so swapping in a database adapter is a matter
 * of re-implementing this class — the core logic stays untouched.
 */
export class MemoryStore {
  private journeys = new Map<string, Journey>();
  private enrollments = new Map<string, Enrollment>();
  private recipients = new Map<string, Recipient>();
  private deliveries: DeliveryRecord[] = [];

  // --- Journeys ---
  saveJourney(journey: Journey): void {
    this.journeys.set(journey.id, journey);
  }

  getJourney(id: string): Journey | undefined {
    return this.journeys.get(id);
  }

  // --- Recipients ---
  saveRecipient(recipient: Recipient): void {
    this.recipients.set(recipient.userId, recipient);
  }

  getRecipient(userId: string): Recipient | undefined {
    return this.recipients.get(userId);
  }

  // --- Enrollments ---
  saveEnrollment(enrollment: Enrollment): void {
    this.enrollments.set(enrollment.id, enrollment);
  }

  getEnrollment(id: string): Enrollment | undefined {
    return this.enrollments.get(id);
  }

  /**
   * Returns active enrollments whose next step is due at or before `now`.
   * A real store would push this predicate into a SQL WHERE clause with an
   * index on (status, next_step_at) and a stable ORDER BY.
   */
  findDueEnrollments(now: Date, limit: number): Enrollment[] {
    const due: Enrollment[] = [];
    for (const e of this.enrollments.values()) {
      if (e.status === "active" && e.nextStepAt.getTime() <= now.getTime()) {
        due.push(e);
      }
    }
    // Oldest-due first, so nobody gets starved out of the batch.
    due.sort((a, b) => a.nextStepAt.getTime() - b.nextStepAt.getTime());
    return due.slice(0, limit);
  }

  allEnrollments(): Enrollment[] {
    return [...this.enrollments.values()];
  }

  // --- Deliveries ---
  recordDelivery(record: DeliveryRecord): void {
    this.deliveries.push(record);
  }

  allDeliveries(): DeliveryRecord[] {
    return [...this.deliveries];
  }
}
