/**
 * Core domain types for the journey engine.
 *
 * A "journey" is an ordered sequence of steps. Users are "enrolled" into a
 * journey and advanced through its steps by a processor that runs on a timer.
 */

export type StepType = "delay" | "send_message";

export interface DelayStep {
  type: "delay";
  order: number;
  /** How long to wait before advancing to the next step. */
  delayMinutes: number;
}

export interface SendMessageStep {
  type: "send_message";
  order: number;
  /** Identifier of the message template to send at this step. */
  messageId: string;
}

export type JourneyStep = DelayStep | SendMessageStep;

export interface Journey {
  id: string;
  name: string;
  status: "active" | "paused";
  steps: JourneyStep[];
}

export type EnrollmentStatus = "active" | "completed" | "paused";

export interface Enrollment {
  id: string;
  journeyId: string;
  userId: string;
  status: EnrollmentStatus;
  /** Order of the step the user is currently waiting on. */
  currentStepOrder: number;
  /** When the current step becomes due for processing. */
  nextStepAt: Date;
  createdAt: Date;
  /** Optional reason recorded when an enrollment is paused. */
  pausedReason?: string;
}

export type DeliveryStatus = "sent" | "failed" | "skipped_unsubscribed";

export interface DeliveryRecord {
  enrollmentId: string;
  journeyId: string;
  userId: string;
  stepOrder: number;
  messageId: string;
  status: DeliveryStatus;
  error?: string;
  createdAt: Date;
}

/** A user that can receive messages. Kept intentionally minimal. */
export interface Recipient {
  userId: string;
  /** Whether the user is currently subscribed to receive messages. */
  subscribed: boolean;
}

/**
 * Pluggable message sender. Swap this out for any provider
 * (push, email, SMS, webhook) without touching the engine.
 */
export interface MessageSender {
  send(recipient: Recipient, messageId: string): Promise<{ ok: boolean; error?: string }>;
}
