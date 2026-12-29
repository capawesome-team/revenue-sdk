---
paths:
  - 'src/client.ts'
  - 'src/types.ts'
  - 'src/providers/**'
  - 'test/**'
---

# Unified subscription status model (decided — do not relitigate)

`status: 'incomplete' | 'trialing' | 'active' | 'past_due' | 'unpaid' | 'paused' | 'canceled'` — `canceled` is TERMINAL only. A scheduled "cancel at period end" is `cancelAtPeriodEnd: true` with `status` unchanged (+ `endsAt`). A scheduled "pause at period end" works the same way: `pauseAtPeriodEnd: true` with `status` unchanged (+ `resumesAt`); `status` only becomes `paused` once the pause takes effect.

| Unified    | Polar                        | Lemon Squeezy      | Stripe                       | Paddle   | Dodo                       |
| ---------- | ---------------------------- | ------------------ | ---------------------------- | -------- | -------------------------- |
| incomplete | incomplete                   | —                  | incomplete                   | —        | pending                    |
| trialing   | trialing                     | on_trial           | trialing                     | trialing | —                          |
| active     | active                       | active, cancelled¹ | active                       | active   | active                     |
| past_due   | past_due                     | past_due           | past_due                     | past_due | on_hold                    |
| unpaid     | unpaid                       | unpaid             | unpaid                       | —        | —                          |
| paused     | paused                       | paused             | paused, pause_collection²    | paused   | —                          |
| canceled   | canceled, incomplete_expired | expired            | canceled, incomplete_expired | canceled | cancelled, failed, expired |

¹ LS `cancelled` → `active` + `cancelAtPeriodEnd: true`.

² Stripe's `pause_collection` leaves the raw status untouched ("the subscription status will be unchanged and will not be updated to `paused`") → mapped to `paused` anyway, EXCEPT when the raw status is `canceled` (terminal outranks a leftover `pause_collection`). Stripe's raw `paused` status is a different mechanism: a trial that ended without a payment method. `resumeSubscription` reads the subscription first to pick the right endpoint (`pause_collection: null` vs `POST /v1/subscriptions/{id}/resume`).

`cancelAtPeriodEnd` detection: Polar `cancel_at_period_end`; LS status `cancelled`; **Stripe `cancel_at_period_end || cancel_at !== null`** (flexible billing mode portal cancellations set only `cancel_at`); Paddle `scheduled_change?.action === 'cancel'`; Dodo `cancel_at_next_billing_date`.

`pauseAtPeriodEnd` detection: Polar `pause_at_period_end`; Paddle `scheduled_change?.action === 'pause'`; always `false` for LS, Stripe and Dodo (none can schedule a pause).

Pause support (`pause` / `pauseBehaviors`): Polar `true` / `['period_end']` (`resumes_at` must fall after the current period end; resume is immediate — new billing period + charge); LS `true` / `['immediately']` (`mode` fixed to `void`); Stripe `true` / `['immediately']` (`pause_collection`, period-end would need Subscription Schedules); Paddle `true` / `['immediately', 'period_end']` (`on_resume` not exposed); Dodo `false` / `[]`. The client throws `unsupported` when `pause` is false or an explicitly passed `behavior` is not in `pauseBehaviors`; omitting `behavior` uses the provider default.

`WebhookEvent.subscriptionChange` is the EDGE for these levels (`cancel_scheduled | past_due | paused | resumed | uncanceled`), derived ONLY from the provider's event string — **never from payload state**, which stays set for the rest of the period and would re-fire on every later event. Sibling field, not extra `WebhookEventType` members: coverage is uneven (`paused` 3/5, `uncanceled` 2/5), so a fine-grained union would imply a uniformity that does not exist. No `subscription.revoked` — that is what `subscription.canceled` already means here; Polar's naming is inverted (its `canceled` is the schedule, its `revoked` the end).

# Proration behaviors

`prorate`, `invoice_now` and `none` switch at once and differ in the bill only. `next_period` defers the change ITSELF to the end of the current period, and the new price is billed from there. It is a value of its own because no provider's version of it matches `none` ("switch now, bill nothing extra").

- Polar: `proration_behavior: 'next_period'`, for a plan and for `units`. Pending on `raw.pending_update`, undone with `PATCH { pending_update: null }`. OpenAPI version 2026-10, not verified live.
- Dodo: `POST /change-plan` with `effective_at: 'next_billing_date'` and `cancel_scheduled_change_plan: true` (always sent on `change-plan` so a later change replaces a pending one, matching Polar). `proration_billing_mode` stays required there → `full_immediately`, the mode Dodo's own customer portal uses for a scheduled change. Pending on `raw.scheduled_change`. Not verified live.
- Stripe: would need Subscription Schedules. Paddle: an `items` update applies at once, and `*_next_billing_period` only defers the BILL. LS: no equivalent on the subscription PATCH. All three → `unsupported`.

The returned `Subscription` keeps the OLD plan and quantity while a change is pending. There is no normalized field for the pending change; it stays on `raw`.
