export type ProviderName =
  'dodo-payments' | 'lemon-squeezy' | 'paddle' | 'polar' | 'stripe' | 'testing';

export interface BaseParams {
  signal?: AbortSignal;
}

export interface TransportOptions {
  fetch?: typeof fetch;
  /** Sent as the `User-Agent` header of every request. Defaults to `revenue-sdk`. */
  userAgent?: string;
}

export interface Page<T> {
  items: T[];
  /** Opaque cursor for the next page; absent on the last page. */
  cursor?: string;
}

export type Metadata = Record<string, string | number | boolean>;

export type BillingInterval = 'day' | 'week' | 'month' | 'year';

export type PriceType = 'one_time' | 'recurring';

export type PriceModel = 'custom' | 'fixed' | 'metered' | 'seat_based' | 'tiered';

export interface Price {
  id: string;
  /** The identifier `checkouts.create` accepts for this price (provider-dependent: Polar product ID, Lemon Squeezy variant ID, Stripe price ID, Paddle price ID, Dodo Payments product ID). */
  checkoutRef: string;
  type: PriceType;
  /** Only `fixed` prices are fully normalized; inspect `raw` for the other models. */
  model: PriceModel;
  /** Amount in the currency's minor units; `null` unless `model` is `fixed`. */
  amount: number | null;
  /** Lowercase ISO 4217 currency code. */
  currency: string;
  interval?: BillingInterval;
  intervalCount?: number;
  trialDays?: number;
  raw: unknown;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  prices: Price[];
  raw: unknown;
}

export type CheckoutStatus = 'complete' | 'expired' | 'open';

export interface Checkout {
  id: string;
  url: string;
  /** `null` when the provider does not expose a checkout status (see capabilities). */
  status: CheckoutStatus | null;
  customerId?: string;
  customerEmail?: string;
  subscriptionId?: string;
  metadata?: Metadata;
  expiresAt?: Date;
  raw: unknown;
}

export interface Customer {
  id: string;
  email: string;
  name?: string;
  metadata?: Metadata;
  createdAt?: Date;
  raw: unknown;
}

export type SubscriptionStatus =
  'active' | 'canceled' | 'incomplete' | 'past_due' | 'paused' | 'trialing' | 'unpaid';

export interface SubscriptionMeter {
  /** The meter's identifier. */
  id: string;
  name: string;
  /** Units consumed in the current meter period. */
  consumedUnits: number;
  /** Units granted upfront (included allowance or credits). */
  creditedUnits: number;
  /** Amount accrued for this meter so far in the current period, in the currency's minor units. */
  amount: number;
  raw: unknown;
}

export interface Subscription {
  id: string;
  /** `canceled` is terminal. A pending "cancel at period end" keeps the status unchanged and sets `cancelAtPeriodEnd`. */
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  /** Whether a pause is scheduled for the end of the current period. The status stays unchanged until it takes effect. */
  pauseAtPeriodEnd: boolean;
  customerId: string;
  productId?: string;
  priceId?: string;
  quantity?: number;
  /** Lowercase ISO 4217 currency code. */
  currency?: string;
  /** Amount in the currency's minor units per billing interval. */
  amount?: number;
  interval?: BillingInterval;
  intervalCount?: number;
  currentPeriodStart?: Date;
  currentPeriodEnd?: Date;
  /** The meter period that usage is invoiced on, when the product has a meter cycle. Only Polar reports it. */
  currentMeterPeriodStart?: Date;
  currentMeterPeriodEnd?: Date;
  trialEndsAt?: Date;
  /** When a paused — or pause-scheduled — subscription resumes automatically; absent for an indefinite pause. */
  resumesAt?: Date;
  startedAt?: Date;
  /** When access ends: the effective date of a scheduled cancellation, or the end of a grace period. */
  endsAt?: Date;
  /** When the subscription actually terminated. */
  endedAt?: Date;
  /** Per-meter usage for the current period. Absent unless the provider reports it inline — only Polar does. */
  meters?: SubscriptionMeter[];
  metadata?: Metadata;
  raw: unknown;
}

/** Drafts are excluded from `orders.list` rather than reported — `void` covers cancelled bills. */
export type OrderStatus =
  'failed' | 'paid' | 'partially_refunded' | 'pending' | 'refunded' | 'void';

export interface Order {
  id: string;
  status: OrderStatus;
  /** Total charged to the customer in the currency's minor units — after discounts and credits, including tax. */
  amount?: number;
  currency?: string;
  customerId?: string;
  customerEmail?: string;
  subscriptionId?: string;
  createdAt?: Date;
  /** Set once any of the order was refunded. Stripe never reports it — a refund leaves no trace on the invoice. */
  refundStatus?: 'full' | 'partial';
  metadata?: Metadata;
  raw: unknown;
}

export interface CustomerPortalSession {
  url: string;
  raw: unknown;
}

/** Polar reports `granted`/`revoked` instead; Lemon Squeezy's never-activated `inactive` is `active` here. */
export type LicenseKeyStatus = 'active' | 'disabled' | 'expired';

export interface LicenseKey {
  id: string;
  /** The key itself. Merchant reads may return a masked form — see `raw` for the provider's exact value. */
  key: string;
  status: LicenseKeyStatus;
  /** Maximum simultaneous activations; absent when unlimited. */
  activationLimit?: number;
  /** Activations currently in use. */
  activationCount?: number;
  expiresAt?: Date;
  customerId?: string;
  productId?: string;
  raw: unknown;
}

export interface LicenseKeyActivation {
  id: string;
  /** The instance name supplied at activation time. */
  label?: string;
  createdAt?: Date;
  raw: unknown;
}

export interface LicenseKeyValidation {
  /** The provider's verdict — always authoritative, unlike the locally derived `status`. */
  valid: boolean;
  /** Absent on Dodo Payments, whose validate response carries nothing but a boolean. */
  licenseKey?: LicenseKey;
  /** The matched activation, when the call supplied an activation id. */
  activation?: LicenseKeyActivation;
  raw: unknown;
}

export type CancellationReason =
  | 'customer_service'
  | 'low_quality'
  | 'missing_features'
  | 'other'
  | 'switched_service'
  | 'too_complex'
  | 'too_expensive'
  | 'unused';

export type PauseBehavior = 'immediately' | 'period_end';

/**
 * What a plan or quantity change does to the money. `next_period` also defers the change itself: the
 * subscription keeps its plan and quantity until the current period ends, and the new price is billed
 * from the next one.
 */
export type ProrationBehavior = 'invoice_now' | 'next_period' | 'none' | 'prorate';

export type WebhookEventType =
  | 'checkout.completed'
  | 'customer.updated'
  | 'license.issued'
  | 'order.paid'
  | 'subscription.canceled'
  | 'subscription.created'
  | 'subscription.updated'
  | 'unknown';

/**
 * A subscription lifecycle transition the provider named in its event string. Never inferred from
 * payload state: fields like `cancelAtPeriodEnd` stay set for the rest of the period, so reading them
 * would report the same transition on every later event.
 */
export type SubscriptionChange =
  'cancel_scheduled' | 'past_due' | 'paused' | 'resumed' | 'uncanceled';

/** The fields every normalized webhook event carries, whatever its type. */
export interface WebhookEventBase {
  /** The provider's original event type string. */
  providerType: string;
  /**
   * Provider-namespaced key for de-duplicating deliveries (`<provider>:<id>`). Stable across the
   * provider's retries and dashboard replays. Lemon Squeezy publishes no event id, so its key is a
   * SHA-256 of the raw body — as is any Polar or Dodo Payments delivery parsed without its headers.
   *
   * Deduplicates redeliveries of one event, not a provider's several events for one state change.
   */
  idempotencyKey: string;
  /** When the event occurred, per the provider's envelope. Absent on Lemon Squeezy, which sends none. */
  createdAt?: Date;
  raw: unknown;
}

export interface CheckoutCompletedEvent extends WebhookEventBase {
  type: 'checkout.completed';
  checkout: Checkout;
}

export interface CustomerUpdatedEvent extends WebhookEventBase {
  type: 'customer.updated';
  customer: Customer;
}

export interface LicenseIssuedEvent extends WebhookEventBase {
  type: 'license.issued';
  /** Which key the event refers to. Always set, even when `licenseKey` is not. */
  licenseKeyId: string;
  /** The issued key. Absent on Polar, which sends only a masked form — fetch it with `licenseKeys.get`. */
  licenseKey?: LicenseKey;
}

export interface OrderPaidEvent extends WebhookEventBase {
  type: 'order.paid';
  order: Order;
}

export interface SubscriptionCanceledEvent extends WebhookEventBase {
  type: 'subscription.canceled';
  subscription: Subscription;
}

export interface SubscriptionCreatedEvent extends WebhookEventBase {
  type: 'subscription.created';
  subscription: Subscription;
}

export interface SubscriptionUpdatedEvent extends WebhookEventBase {
  type: 'subscription.updated';
  subscription: Subscription;
  /**
   * Which lifecycle transition the provider named, when it named one. Absent where the provider has no
   * dedicated event — see the webhook events reference for per-provider coverage.
   */
  subscriptionChange?: SubscriptionChange;
}

/** A provider event outside the normalized set. Never an error — provider catalogs keep growing. */
export interface UnknownEvent extends WebhookEventBase {
  type: 'unknown';
  /**
   * The checkout behind a Polar `checkout.updated` or Stripe `checkout.session.*` that has not reached
   * a paid state — the event only becomes `checkout.completed` once it has.
   */
  checkout?: Checkout;
}

export type WebhookEvent =
  | CheckoutCompletedEvent
  | CustomerUpdatedEvent
  | LicenseIssuedEvent
  | OrderPaidEvent
  | SubscriptionCanceledEvent
  | SubscriptionCreatedEvent
  | SubscriptionUpdatedEvent
  | UnknownEvent;

export interface RevenueCapabilities {
  /** Whether `subscriptions.cancel` forwards `reason`/`comment` to the provider. */
  cancellationReason: boolean;
  /** Whether `checkouts.create` supports `cancelUrl`. */
  checkoutCancelUrl: boolean;
  /** Whether `checkouts.create` supports `customAmount` for a pay-what-you-want price. */
  checkoutCustomAmount: boolean;
  /** Whether `checkouts.create` supports `discountCode`. */
  checkoutDiscountCode: boolean;
  /** Whether `checkouts.create` supports `expiresAt`. The others expire checkouts on a fixed schedule. */
  checkoutExpiresAt: boolean;
  /** Whether `Checkout.status` is populated. */
  checkoutStatus: boolean;
  /** Whether `checkouts.create` supports `successUrl`. Paddle configures redirects in Paddle.js instead. */
  checkoutSuccessUrl: boolean;
  /** Whether `checkouts.create` supports `trial: 'none'`. */
  checkoutTrial: boolean;
  /** Whether `customers.create` and `customers.update` support `metadata`. */
  customerMetadata: boolean;
  /** Whether `subscriptions.endTrial` is supported. */
  endTrial: boolean;
  /** Whether `checkouts.create` returns a ready-to-use provider-hosted URL. Paddle requires a merchant-hosted Paddle.js page instead. */
  hostedCheckout: boolean;
  /** Whether the `licenseKeys` namespace is supported. Validating and activating keys needs no client — see the provider subpath. */
  licenseKeys: boolean;
  /** Whether `orders.list` supports the `customerId` filter. */
  listOrdersByCustomer: boolean;
  /** Whether `subscriptions.list` supports the `customerId` filter. */
  listSubscriptionsByCustomer: boolean;
  /** Whether `subscriptions.pause` and `subscriptions.resume` are supported. */
  pause: boolean;
  /** Pause behaviors supported by `subscriptions.pause`. */
  pauseBehaviors: PauseBehavior[];
  /** Whether `customerPortal.createSession` supports `returnUrl`. */
  portalReturnUrl: boolean;
  /** Proration behaviors supported by `subscriptions.changePlan` and `subscriptions.changeQuantity`. */
  prorationBehaviors: ProrationBehavior[];
  /** Whether `subscriptions.revoke` (cancel immediately) is supported. */
  revoke: boolean;
  /** Whether `subscriptions.changeQuantity` is supported. */
  subscriptionQuantity: boolean;
  /** Whether a scheduled cancellation can be reverted via `subscriptions.uncancel`. */
  uncancel: boolean;
  /** Whether `usage.report` accepts more than one event per call. */
  usageBatchReporting: boolean;
  /** Whether `usage.report` is supported. */
  usageReporting: boolean;
}

export interface ListProductsParams extends BaseParams {
  cursor?: string;
  limit?: number;
}

export interface GetProductParams extends BaseParams {
  id: string;
}

export interface CheckoutItem {
  /** The provider's purchasable identifier — see `Price.checkoutRef`. */
  product: string;
  quantity?: number;
}

/** Whether a checkout leaves the product's trial to the provider or skips it. */
export type CheckoutTrial = 'none' | 'product';

export interface CreateCheckoutParams extends BaseParams {
  items: CheckoutItem[];
  /** Where the customer is sent after a completed checkout. */
  successUrl?: string;
  /**
   * Where the customer is sent when they leave the checkout without paying. Requires the
   * `checkoutCancelUrl` capability.
   */
  cancelUrl?: string;
  customerId?: string;
  customerEmail?: string;
  /** Copied onto the resulting order/subscription where the provider supports it. */
  metadata?: Metadata;
  /**
   * The amount to charge for a pay-what-you-want price (`Price.model === 'custom'`), in the
   * currency's minor units — the currency is the product's own. Requires the
   * `checkoutCustomAmount` capability; providers reject or ignore it on any other price model.
   */
  customAmount?: number;
  /**
   * The code of a discount to apply, as the customer would type it — not the provider's discount ID.
   * Requires the `checkoutDiscountCode` capability. Stripe and Paddle look the code up first and
   * throw `validation` when no active discount has it.
   */
  discountCode?: string;
  /**
   * When the checkout link stops working. Requires the `checkoutExpiresAt` capability — the other
   * providers apply a fixed lifetime instead. Stripe accepts 30 minutes to 24 hours from creation and
   * rejects anything outside that window itself.
   */
  expiresAt?: Date;
  /**
   * `'none'` skips the trial of the product, so the customer is charged at once. Requires the
   * `checkoutTrial` capability. `'product'`, the default, leaves the trial to the provider.
   */
  trial?: CheckoutTrial;
}

export interface GetCheckoutParams extends BaseParams {
  id: string;
}

export interface GetCustomerParams extends BaseParams {
  id: string;
}

export interface ListCustomersParams extends BaseParams {
  cursor?: string;
  limit?: number;
  /** Exact-match email filter. */
  email?: string;
}

export interface CreateCustomerParams extends BaseParams {
  email: string;
  /** Required: Lemon Squeezy and Dodo Payments reject a customer without a name. */
  name: string;
  /** Requires the `customerMetadata` capability — the Lemon Squeezy customer has no metadata field. */
  metadata?: Metadata;
}

export interface UpdateCustomerParams extends BaseParams {
  id: string;
  email?: string;
  name?: string;
  /**
   * Replaces the stored metadata, except on Stripe, which merges it key by key. Requires the
   * `customerMetadata` capability.
   */
  metadata?: Metadata;
}

export interface GetSubscriptionParams extends BaseParams {
  id: string;
}

export interface ListSubscriptionsParams extends BaseParams {
  cursor?: string;
  limit?: number;
  customerId?: string;
}

export interface CancelSubscriptionParams extends BaseParams {
  id: string;
  reason?: CancellationReason;
  comment?: string;
}

export interface UncancelSubscriptionParams extends BaseParams {
  id: string;
}

export interface ChangeSubscriptionPlanParams extends BaseParams {
  id: string;
  /** The provider's purchasable identifier — see `Price.checkoutRef`. */
  product: string;
  quantity?: number;
  prorationBehavior?: ProrationBehavior;
}

export interface ChangeSubscriptionQuantityParams extends BaseParams {
  id: string;
  quantity: number;
  prorationBehavior?: ProrationBehavior;
}

export interface EndSubscriptionTrialParams extends BaseParams {
  id: string;
}

export interface PauseSubscriptionParams extends BaseParams {
  id: string;
  /** Defaults to the provider's native behavior — see `RevenueCapabilities.pauseBehaviors`. */
  behavior?: PauseBehavior;
  /** When the subscription resumes automatically; omit to pause indefinitely. */
  resumesAt?: Date;
}

export interface ResumeSubscriptionParams extends BaseParams {
  id: string;
}

export interface RevokeSubscriptionParams extends BaseParams {
  id: string;
}

export interface CreateCustomerPortalSessionParams extends BaseParams {
  customerId: string;
  returnUrl?: string;
}

export interface ListOrdersParams extends BaseParams {
  cursor?: string;
  limit?: number;
  customerId?: string;
}

export interface GetOrderParams extends BaseParams {
  id: string;
}

export interface GetOrderInvoiceUrlParams extends BaseParams {
  id: string;
}

export interface ListLicenseKeysParams extends BaseParams {
  cursor?: string;
  limit?: number;
}

export interface GetLicenseKeyParams extends BaseParams {
  id: string;
}

export interface UpdateLicenseKeyParams extends BaseParams {
  id: string;
  /** Revokes the key while leaving it in place; `false` re-enables it. */
  disabled?: boolean;
  /** `null` removes the limit. */
  activationLimit?: number | null;
  /** `null` removes the expiry. */
  expiresAt?: Date | null;
}

export interface UsageEvent {
  /** The provider's customer identifier. */
  customerId: string;
  /** The meter's event name. Must match the meter configuration exactly — providers match case-sensitively. */
  eventName: string;
  /** Shorthand for a `value` entry in `metadata`, the key meters aggregate on by default. */
  value?: number;
  /** Event properties the meter can filter or aggregate on. */
  metadata?: Metadata;
  /**
   * Deduplicates replays. Polar dedupes permanently, Dodo Payments per event ID, Stripe over a rolling
   * 24 hours. Must be unique per event, because events that share a key are deduplicated to one.
   */
  idempotencyKey?: string;
  /** When the usage occurred. Backdating windows differ sharply per provider — see the usage docs. */
  timestamp?: Date;
}

export interface ReportUsageParams extends BaseParams {
  /**
   * More than one event requires the `usageBatchReporting` capability, and an empty list sends
   * nothing. The SDK never splits a list, so keep it within the provider's limit (1,000 events on
   * Dodo Payments).
   */
  events: UsageEvent[];
}

export interface RevenueProvider {
  /** Custom providers may use any name; `string & {}` keeps autocomplete for the shipped ones. */
  name: ProviderName | (string & {});
  capabilities: RevenueCapabilities;
  listProducts(params: ListProductsParams): Promise<Page<Product>>;
  getProduct(params: GetProductParams): Promise<Product>;
  createCheckout(params: CreateCheckoutParams): Promise<Checkout>;
  getCheckout(params: GetCheckoutParams): Promise<Checkout>;
  getCustomer(params: GetCustomerParams): Promise<Customer>;
  listCustomers(params: ListCustomersParams): Promise<Page<Customer>>;
  createCustomer(params: CreateCustomerParams): Promise<Customer>;
  updateCustomer(params: UpdateCustomerParams): Promise<Customer>;
  getSubscription(params: GetSubscriptionParams): Promise<Subscription>;
  listSubscriptions(params: ListSubscriptionsParams): Promise<Page<Subscription>>;
  cancelSubscription(params: CancelSubscriptionParams): Promise<Subscription>;
  uncancelSubscription(params: UncancelSubscriptionParams): Promise<Subscription>;
  changeSubscriptionPlan(params: ChangeSubscriptionPlanParams): Promise<Subscription>;
  changeSubscriptionQuantity(params: ChangeSubscriptionQuantityParams): Promise<Subscription>;
  endSubscriptionTrial(params: EndSubscriptionTrialParams): Promise<Subscription>;
  pauseSubscription(params: PauseSubscriptionParams): Promise<Subscription>;
  resumeSubscription(params: ResumeSubscriptionParams): Promise<Subscription>;
  revokeSubscription(params: RevokeSubscriptionParams): Promise<Subscription>;
  createCustomerPortalSession(
    params: CreateCustomerPortalSessionParams,
  ): Promise<CustomerPortalSession>;
  reportUsage(params: ReportUsageParams): Promise<void>;
  listOrders(params: ListOrdersParams): Promise<Page<Order>>;
  getOrder(params: GetOrderParams): Promise<Order>;
  /** Throws `not_found` when the provider has no invoice for the order — see the orders docs. */
  getOrderInvoiceUrl(params: GetOrderInvoiceUrlParams): Promise<string>;
  listLicenseKeys(params: ListLicenseKeysParams): Promise<Page<LicenseKey>>;
  getLicenseKey(params: GetLicenseKeyParams): Promise<LicenseKey>;
  updateLicenseKey(params: UpdateLicenseKeyParams): Promise<LicenseKey>;
}
