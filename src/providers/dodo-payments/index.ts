import { RevenueError } from '../../errors.ts';
import { HttpClient } from '../../http.ts';
import { pageNumberCursor } from '../../pagination.ts';
import type {
  ProrationBehavior,
  RevenueCapabilities,
  RevenueProvider,
  TransportOptions,
} from '../../types.ts';
import { requireOptions, toUsagePayload, unsupported } from '../shared.ts';
import {
  mapError,
  toBaseUrl,
  toCheckoutFromSession,
  toCheckoutFromStatus,
  toCustomer,
  toLicenseKey,
  toOrderFromPayment,
  toProduct,
  toSubscription,
  type DodoCheckoutSession,
  type DodoCheckoutSessionStatus,
  type DodoCustomer,
  type DodoLicenseKey,
  type DodoListResponse,
  type DodoPayment,
  type DodoProduct,
  type DodoSubscription,
} from './common.ts';

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

const CAPABILITIES: RevenueCapabilities = {
  cancellationReason: true,
  checkoutCancelUrl: true,
  checkoutCustomAmount: false,
  checkoutDiscountCode: true,
  // Dodo expires a checkout session 24 hours after creation (15 minutes with `confirm=true`) and
  // accepts no override.
  checkoutExpiresAt: false,
  checkoutStatus: true,
  checkoutSuccessUrl: true,
  // The checkout's `subscription_data.trial_period_days` is not wired up yet.
  checkoutTrial: false,
  customerMetadata: true,
  // Dodo has no end-trial operation.
  endTrial: false,
  hostedCheckout: true,
  licenseKeys: true,
  listOrdersByCustomer: true,
  listSubscriptionsByCustomer: true,
  // Dodo has no pause/resume endpoint and no paused subscription status.
  pause: false,
  pauseBehaviors: [],
  portalReturnUrl: true,
  // There is no mode that switches now and defers the difference to the next invoice (`prorate`).
  prorationBehaviors: ['invoice_now', 'next_period', 'none'],
  revoke: true,
  subscriptionQuantity: false,
  uncancel: true,
  usageBatchReporting: true,
  usageReporting: true,
};

export interface DodoPaymentsProviderOptions extends TransportOptions {
  apiKey: string;
  server?: 'live' | 'test';
  /** Overrides `server`; used verbatim. */
  baseUrl?: string;
}

function toProrationBillingMode(behavior: ProrationBehavior | undefined): string {
  switch (behavior) {
    case undefined:
    case 'invoice_now':
      return 'prorated_immediately';
    // The field is required on a scheduled change too. Dodo names this mode for it: the new plan is
    // billed in full from the next billing date, so nothing is prorated.
    case 'next_period':
      return 'full_immediately';
    case 'none':
      return 'do_not_bill';
    default:
      throw unsupported('dodo-payments', `the ${behavior} proration behavior`);
  }
}

// Dodo numbers its pages from zero.
const pages = pageNumberCursor('dodo-payments', {
  startPage: 0,
  defaultLimit: DEFAULT_PAGE_SIZE,
  maxLimit: MAX_PAGE_SIZE,
  pageKey: 'page_number',
  limitKey: 'page_size',
});

// Dodo lists carry no has_more/total marker — a full page implies there may be more.
function nextCursor(page: number, limit: number, received: number): string | undefined {
  return pages.next(page, received === limit);
}

export function dodoPayments(options: DodoPaymentsProviderOptions): RevenueProvider {
  requireOptions('dodo-payments', { apiKey: options.apiKey });
  const http = new HttpClient({
    provider: 'dodo-payments',
    baseUrl: toBaseUrl(options),
    fetchImpl: options.fetch,
    userAgent: options.userAgent,
    authHeaders: () => ({ Authorization: `Bearer ${options.apiKey}` }),
    mapError,
    secrets: () => [options.apiKey],
  });

  async function patchSubscription(
    id: string,
    body: Record<string, unknown>,
    signal: AbortSignal | undefined,
  ) {
    const { data } = await http.json<DodoSubscription>(`/subscriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
      signal,
    });
    return toSubscription(data);
  }

  return {
    name: 'dodo-payments',
    capabilities: CAPABILITIES,

    async listProducts(params) {
      const { page, limit, query } = pages.read(params.cursor, params.limit);
      const { data } = await http.json<DodoListResponse<DodoProduct>>('/products', {
        query: { ...query, archived: false },
        signal: params.signal,
      });
      return {
        items: data.items.map(toProduct),
        cursor: nextCursor(page, limit, data.items.length),
      };
    },

    async getProduct(params) {
      const { data } = await http.json<DodoProduct>(`/products/${encodeURIComponent(params.id)}`, {
        signal: params.signal,
      });
      return toProduct(data);
    },

    async createCheckout(params) {
      const { data } = await http.json<DodoCheckoutSession>('/checkouts', {
        method: 'POST',
        body: {
          product_cart: params.items.map((item) => ({
            product_id: item.product,
            quantity: item.quantity ?? 1,
          })),
          customer:
            params.customerId !== undefined
              ? { customer_id: params.customerId }
              : params.customerEmail !== undefined
                ? { email: params.customerEmail }
                : undefined,
          return_url: params.successUrl,
          cancel_url: params.cancelUrl,
          discount_codes: params.discountCode !== undefined ? [params.discountCode] : undefined,
          metadata: params.metadata,
        },
        signal: params.signal,
      });
      return toCheckoutFromSession(data);
    },

    async getCheckout(params) {
      const { data } = await http.json<DodoCheckoutSessionStatus>(
        `/checkouts/${encodeURIComponent(params.id)}`,
        {
          signal: params.signal,
        },
      );
      return toCheckoutFromStatus(data);
    },

    async getCustomer(params) {
      const { data } = await http.json<DodoCustomer>(
        `/customers/${encodeURIComponent(params.id)}`,
        {
          signal: params.signal,
        },
      );
      return toCustomer(data);
    },

    async listCustomers(params) {
      const { page, limit, query } = pages.read(params.cursor, params.limit);
      const { data } = await http.json<DodoListResponse<DodoCustomer>>('/customers', {
        query: { ...query, email: params.email },
        signal: params.signal,
      });
      return {
        items: data.items.map(toCustomer),
        cursor: nextCursor(page, limit, data.items.length),
      };
    },

    async createCustomer(params) {
      // Dodo Payments requires both a name and an email.
      const { data } = await http.json<DodoCustomer>('/customers', {
        method: 'POST',
        body: { email: params.email, name: params.name, metadata: params.metadata },
        signal: params.signal,
      });
      return toCustomer(data);
    },

    async updateCustomer(params) {
      const { data } = await http.json<DodoCustomer>(
        `/customers/${encodeURIComponent(params.id)}`,
        {
          method: 'PATCH',
          body: { email: params.email, name: params.name, metadata: params.metadata },
          signal: params.signal,
        },
      );
      return toCustomer(data);
    },

    async getSubscription(params) {
      const { data } = await http.json<DodoSubscription>(
        `/subscriptions/${encodeURIComponent(params.id)}`,
        {
          signal: params.signal,
        },
      );
      return toSubscription(data);
    },

    async listSubscriptions(params) {
      const { page, limit, query } = pages.read(params.cursor, params.limit);
      const { data } = await http.json<DodoListResponse<DodoSubscription>>('/subscriptions', {
        query: { ...query, customer_id: params.customerId },
        signal: params.signal,
      });
      return {
        items: data.items.map(toSubscription),
        cursor: nextCursor(page, limit, data.items.length),
      };
    },

    async cancelSubscription(params) {
      return patchSubscription(
        params.id,
        {
          cancel_at_next_billing_date: true,
          cancellation_feedback: params.reason,
          cancellation_comment: params.comment,
        },
        params.signal,
      );
    },

    async uncancelSubscription(params) {
      return patchSubscription(params.id, { cancel_at_next_billing_date: false }, params.signal);
    },

    async changeSubscriptionPlan(params) {
      // `POST /change-plan` returns 200 with an empty body — the subscription is re-fetched
      // to return the updated state. `cancel_scheduled_change_plan` replaces any waiting change
      // instead of failing with 409, matching Polar.
      await http.json<undefined>(`/subscriptions/${encodeURIComponent(params.id)}/change-plan`, {
        method: 'POST',
        body: {
          product_id: params.product,
          quantity: params.quantity ?? 1,
          proration_billing_mode: toProrationBillingMode(params.prorationBehavior),
          effective_at:
            params.prorationBehavior === 'next_period' ? 'next_billing_date' : undefined,
          cancel_scheduled_change_plan: true,
        },
        signal: params.signal,
      });
      const { data } = await http.json<DodoSubscription>(
        `/subscriptions/${encodeURIComponent(params.id)}`,
        {
          signal: params.signal,
        },
      );
      return toSubscription(data);
    },

    async changeSubscriptionQuantity() {
      throw unsupported('dodo-payments', 'changing a subscription quantity');
    },

    async endSubscriptionTrial() {
      throw unsupported('dodo-payments', 'ending a trial early');
    },

    async pauseSubscription() {
      throw unsupported('dodo-payments', 'pausing a subscription');
    },

    async resumeSubscription() {
      throw unsupported('dodo-payments', 'resuming a subscription');
    },

    async revokeSubscription(params) {
      return patchSubscription(params.id, { status: 'cancelled' }, params.signal);
    },

    async createCustomerPortalSession(params) {
      // Parameters go in the query string on this POST.
      const { data } = await http.json<{ link: string }>(
        `/customers/${encodeURIComponent(params.customerId)}/customer-portal/session`,
        {
          method: 'POST',
          query: { return_url: params.returnUrl },
          signal: params.signal,
        },
      );
      return { url: data.link, raw: data };
    },

    async reportUsage(params) {
      // The endpoint takes up to 1,000 events per call. Splitting a longer list is the caller's job.
      // Timestamps older than 1 hour or more than 5 minutes ahead are rejected with 400 — a much
      // tighter backdating window than Polar (unbounded) or Stripe (35 days).
      await http.json<unknown>('/events/ingest', {
        method: 'POST',
        body: {
          events: params.events.map((event) => ({
            // `event_id` is required and is what Dodo dedupes on across requests. A generated one
            // is unique per attempt, so a retry without a caller-supplied `idempotencyKey`
            // double-counts.
            event_id: event.idempotencyKey ?? crypto.randomUUID(),
            customer_id: event.customerId,
            event_name: event.eventName,
            timestamp: event.timestamp?.toISOString(),
            // Metadata values must stay primitive — `Metadata` already enforces that. An
            // unknown `customer_id` is dropped silently instead of erroring.
            metadata: toUsagePayload(event),
          })),
        },
        signal: params.signal,
      });
    },

    async listOrders(params) {
      const { page, limit, query } = pages.read(params.cursor, params.limit);
      // `/payments` takes no sort parameter and documents no ordering guarantee — the order is
      // provider-defined and unverified.
      const { data } = await http.json<DodoListResponse<DodoPayment>>('/payments', {
        query: { ...query, status: 'succeeded', customer_id: params.customerId },
        signal: params.signal,
      });
      return {
        items: data.items.map(toOrderFromPayment),
        cursor: nextCursor(page, limit, data.items.length),
      };
    },

    async getOrder(params) {
      const { data } = await http.json<DodoPayment>(`/payments/${encodeURIComponent(params.id)}`, {
        signal: params.signal,
      });
      return toOrderFromPayment(data);
    },

    async getOrderInvoiceUrl(params) {
      // `invoice_url` is a field on the payment itself; `GET /invoices/payments/{id}` returns
      // the PDF bytes rather than a URL.
      const { data } = await http.json<DodoPayment>(`/payments/${encodeURIComponent(params.id)}`, {
        signal: params.signal,
      });
      if (!data.invoice_url) {
        throw new RevenueError(`Dodo Payments has no invoice for payment ${params.id}`, {
          code: 'not_found',
          provider: 'dodo-payments',
        });
      }
      return data.invoice_url;
    },

    // The merchant routes are `/license_keys` (underscore); the credential-free activate,
    // validate, and deactivate routes are `/licenses`. All three below are marked deprecated in
    // Dodo's SDK in favour of an entitlements-based replacement, but remain functional.
    async listLicenseKeys(params) {
      const { page, limit, query } = pages.read(params.cursor, params.limit);
      const { data } = await http.json<DodoListResponse<DodoLicenseKey>>('/license_keys', {
        query,
        signal: params.signal,
      });
      return {
        items: data.items.map(toLicenseKey),
        cursor: nextCursor(page, limit, data.items.length),
      };
    },

    async getLicenseKey(params) {
      const { data } = await http.json<DodoLicenseKey>(
        `/license_keys/${encodeURIComponent(params.id)}`,
        {
          signal: params.signal,
        },
      );
      return toLicenseKey(data);
    },

    async updateLicenseKey(params) {
      const { data } = await http.json<DodoLicenseKey>(
        `/license_keys/${encodeURIComponent(params.id)}`,
        {
          method: 'PATCH',
          body: {
            activations_limit: params.activationLimit,
            disabled: params.disabled,
            expires_at: params.expiresAt === null ? null : params.expiresAt?.toISOString(),
          },
          signal: params.signal,
        },
      );
      return toLicenseKey(data);
    },
  };
}
