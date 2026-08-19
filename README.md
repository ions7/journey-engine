# Journey Engine

A small, provider-agnostic engine for **multi-step user journeys and lifecycle messaging** — the kind of system that powers automated onboarding flows, drip campaigns, and behavioural notifications.

Users are enrolled into a journey and advanced through its steps by a processor that runs on a timer. Steps can **wait** (a delay) or **act** (send a message). Message delivery is tracked so you can measure how a campaign actually performed.

> This is a clean, self-contained reference implementation written to demonstrate the architecture. It ships with an in-memory store and a console-based sender so it runs with zero external services; both are swappable for a real database and a real messaging provider.

## Why it's built this way

- **The processor is idempotent per tick.** Each run picks up only what's *due*, executes one step, and schedules the next. Runs are independent, so it's safe to drive from a cron job, a worker loop, or a serverless schedule, and safe to retry.
- **Persistence and delivery are behind interfaces.** The engine depends on a `MemoryStore` shape and a `MessageSender` interface — not on any specific database or provider. Swapping in Postgres or a push/email/SMS provider means re-implementing an adapter, not touching the core.
- **Failure is a first-class outcome.** An unsubscribed user is recorded as *skipped*, not *failed* — so a healthy campaign doesn't look broken. Delivery rate deliberately excludes unsubscribes from the denominator.
- **Broken enrollments pause, they don't crash.** A missing journey, a bad step reference, or a paused journey pauses just that enrollment with a reason, leaving the rest of the batch to run.

## Architecture

```
enroll(user) ──▶ Enrollment (currentStepOrder, nextStepAt)
                     │
        ┌────────────┴─────────────┐
        │   Processor.tick(now)    │   ◀── run on a timer
        └────────────┬─────────────┘
                     │  for each DUE enrollment:
                     │    • send_message → deliver + record
                     │    • delay        → pass through
                     │    • then schedule the next step
                     ▼
              DeliveryRecord[] ──▶ analytics (delivered / unsubscribed / failed)
```

| Piece | Responsibility |
|---|---|
| `EnrollmentService` | Validates a journey and enrolls a user at the correct first step |
| `Processor` | Picks up due enrollments each tick, executes a step, schedules the next |
| `MessageSender` | Pluggable delivery (demo uses a console sender; swap for a real provider) |
| `MemoryStore` | Pluggable persistence (swap for Postgres in production) |
| `analytics` | Turns raw delivery records into delivered / unsubscribed / failed + rate |

## Run it

```bash
npm install
npm run demo    # runs a 3-step welcome journey against a simulated clock
npm test        # unit tests for the processor
```

The demo enrols five users into a *welcome → wait 2 min → day-1 tips* journey (one user is unsubscribed) and prints a delivery report:

```
Delivery report:
  delivered:    7
  unsubscribed: 2
  failed:       1
  delivery rate: 87.5%

5/5 users completed the journey.
```

## Taking it to production

The two swaps that turn this into a real system:

1. **Store** — re-implement `MemoryStore` against Postgres. `findDueEnrollments` becomes a `WHERE status = 'active' AND next_step_at <= now()` query with an index on `(status, next_step_at)` and a stable `ORDER BY`, so no enrollment gets starved out of a batch.
2. **Sender** — implement `MessageSender` for your provider (push, email, SMS, webhook). The engine doesn't care which.

## License

MIT — free to use, adapt, and learn from.
