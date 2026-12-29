import { describe, expect, it } from 'vitest';
import { dodoPayments } from '../../src/providers/dodo-payments/index.ts';
import { lemonSqueezy } from '../../src/providers/lemon-squeezy/index.ts';
import { paddle } from '../../src/providers/paddle/index.ts';
import { polar } from '../../src/providers/polar/index.ts';
import { stripe } from '../../src/providers/stripe/index.ts';
import type { RevenueProvider } from '../../src/types.ts';
import { createFetchStub, type StubHandler } from '../helpers/fetch-stub.ts';

// Unencoded, `/` adds a path segment, `?` starts the query string and `#` cuts the path off.
const ID = 'a/b?c#d e';
const ENCODED = 'a%2Fb%3Fc%23d%20e';

type Call = (provider: RevenueProvider) => Promise<unknown>;
/** The call, the requests it must send, and the responses it needs to get to the last of them. */
type Case = [name: string, call: Call, requests: string[], responses?: Record<string, unknown>];

const getProduct: Call = (p) => p.getProduct({ id: ID });
const getCheckout: Call = (p) => p.getCheckout({ id: ID });
const getCustomer: Call = (p) => p.getCustomer({ id: ID });
const updateCustomer: Call = (p) => p.updateCustomer({ id: ID, name: 'Ada' });
const getSubscription: Call = (p) => p.getSubscription({ id: ID });
const cancel: Call = (p) => p.cancelSubscription({ id: ID });
const uncancel: Call = (p) => p.uncancelSubscription({ id: ID });
const changePlan: Call = (p) => p.changeSubscriptionPlan({ id: ID, product: ID });
const changeQuantity: Call = (p) => p.changeSubscriptionQuantity({ id: ID, quantity: 2 });
const endTrial: Call = (p) => p.endSubscriptionTrial({ id: ID });
const pause: Call = (p) => p.pauseSubscription({ id: ID });
const resume: Call = (p) => p.resumeSubscription({ id: ID });
const revoke: Call = (p) => p.revokeSubscription({ id: ID });
const createPortalSession: Call = (p) => p.createCustomerPortalSession({ customerId: ID });
const getOrder: Call = (p) => p.getOrder({ id: ID });
const getOrderInvoiceUrl: Call = (p) => p.getOrderInvoiceUrl({ id: ID });
const getLicenseKey: Call = (p) => p.getLicenseKey({ id: ID });
const updateLicenseKey: Call = (p) => p.updateLicenseKey({ id: ID, disabled: true });

/** Unlisted requests answer 404, so a call stops at the first response it has no fixture for. */
function respondWith(responses: Record<string, unknown> = {}): StubHandler {
  return (request) => {
    const json = responses[`${request.method} ${pathOf(request.url)}`];
    return json === undefined ? { status: 404, json: {} } : { json };
  };
}

function pathOf(url: string): string {
  const { pathname, hash } = new URL(url);
  return `${pathname}${hash}`;
}

function describePaths(
  name: string,
  createProvider: (fetchImpl: typeof fetch) => RevenueProvider,
  cases: Case[],
): void {
  describe(name, () => {
    it.each(cases)('%s encodes the ID', async (_name, call, requests, responses) => {
      const stub = createFetchStub(respondWith(responses));
      await expect(call(createProvider(stub.fetch))).rejects.toMatchObject({ code: 'not_found' });
      expect(stub.requests.map((request) => `${request.method} ${pathOf(request.url)}`)).toEqual(
        requests,
      );
    });
  });
}

describe('request paths', () => {
  describePaths('polar', (fetchImpl) => polar({ accessToken: 'token', fetch: fetchImpl }), [
    ['getProduct', getProduct, [`GET /v1/products/${ENCODED}`]],
    ['getCheckout', getCheckout, [`GET /v1/checkouts/${ENCODED}`]],
    ['getCustomer', getCustomer, [`GET /v1/customers/${ENCODED}`]],
    ['updateCustomer', updateCustomer, [`PATCH /v1/customers/${ENCODED}`]],
    ['getSubscription', getSubscription, [`GET /v1/subscriptions/${ENCODED}`]],
    ['cancelSubscription', cancel, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['uncancelSubscription', uncancel, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['changeSubscriptionPlan', changePlan, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['changeSubscriptionQuantity', changeQuantity, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['endSubscriptionTrial', endTrial, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['pauseSubscription', pause, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['resumeSubscription', resume, [`PATCH /v1/subscriptions/${ENCODED}`]],
    ['revokeSubscription', revoke, [`DELETE /v1/subscriptions/${ENCODED}`]],
    ['getOrder', getOrder, [`GET /v1/orders/${ENCODED}`]],
    ['getOrderInvoiceUrl', getOrderInvoiceUrl, [`GET /v1/orders/${ENCODED}/invoice`]],
    ['getLicenseKey', getLicenseKey, [`GET /v1/license-keys/${ENCODED}`]],
    ['updateLicenseKey', updateLicenseKey, [`PATCH /v1/license-keys/${ENCODED}`]],
  ]);

  describePaths('stripe', (fetchImpl) => stripe({ secretKey: 'sk_test', fetch: fetchImpl }), [
    ['getProduct', getProduct, [`GET /v1/products/${ENCODED}`]],
    [
      'createCheckout',
      (p) => p.createCheckout({ items: [{ product: ID }] }),
      [`GET /v1/prices/${ENCODED}`],
    ],
    ['getCheckout', getCheckout, [`GET /v1/checkout/sessions/${ENCODED}`]],
    ['getCustomer', getCustomer, [`GET /v1/customers/${ENCODED}`]],
    ['updateCustomer', updateCustomer, [`POST /v1/customers/${ENCODED}`]],
    ['getSubscription', getSubscription, [`GET /v1/subscriptions/${ENCODED}`]],
    ['cancelSubscription', cancel, [`POST /v1/subscriptions/${ENCODED}`]],
    ['uncancelSubscription', uncancel, [`POST /v1/subscriptions/${ENCODED}`]],
    [
      'changeSubscriptionPlan',
      changePlan,
      [`GET /v1/subscriptions/${ENCODED}`, `POST /v1/subscriptions/${ENCODED}`],
      { [`GET /v1/subscriptions/${ENCODED}`]: { items: { data: [{ id: 'si_1' }] } } },
    ],
    ['endSubscriptionTrial', endTrial, [`POST /v1/subscriptions/${ENCODED}`]],
    ['pauseSubscription', pause, [`POST /v1/subscriptions/${ENCODED}`]],
    [
      'resumeSubscription',
      resume,
      [`GET /v1/subscriptions/${ENCODED}`, `POST /v1/subscriptions/${ENCODED}/resume`],
      { [`GET /v1/subscriptions/${ENCODED}`]: { status: 'paused' } },
    ],
    ['revokeSubscription', revoke, [`DELETE /v1/subscriptions/${ENCODED}`]],
    ['getOrder', getOrder, [`GET /v1/invoices/${ENCODED}`]],
    ['getOrderInvoiceUrl', getOrderInvoiceUrl, [`GET /v1/invoices/${ENCODED}`]],
  ]);

  describePaths('paddle', (fetchImpl) => paddle({ apiKey: 'key', fetch: fetchImpl }), [
    ['getProduct', getProduct, [`GET /products/${ENCODED}`]],
    ['getCheckout', getCheckout, [`GET /transactions/${ENCODED}`]],
    ['getCustomer', getCustomer, [`GET /customers/${ENCODED}`]],
    ['updateCustomer', updateCustomer, [`PATCH /customers/${ENCODED}`]],
    ['getSubscription', getSubscription, [`GET /subscriptions/${ENCODED}`]],
    ['cancelSubscription', cancel, [`POST /subscriptions/${ENCODED}/cancel`]],
    ['uncancelSubscription', uncancel, [`PATCH /subscriptions/${ENCODED}`]],
    ['changeSubscriptionPlan', changePlan, [`PATCH /subscriptions/${ENCODED}`]],
    ['endSubscriptionTrial', endTrial, [`POST /subscriptions/${ENCODED}/activate`]],
    ['pauseSubscription', pause, [`POST /subscriptions/${ENCODED}/pause`]],
    ['resumeSubscription', resume, [`POST /subscriptions/${ENCODED}/resume`]],
    ['revokeSubscription', revoke, [`POST /subscriptions/${ENCODED}/cancel`]],
    [
      'createCustomerPortalSession',
      createPortalSession,
      [`POST /customers/${ENCODED}/portal-sessions`],
    ],
    ['getOrder', getOrder, [`GET /transactions/${ENCODED}`]],
    ['getOrderInvoiceUrl', getOrderInvoiceUrl, [`GET /transactions/${ENCODED}/invoice`]],
  ]);

  describePaths('dodo-payments', (fetchImpl) => dodoPayments({ apiKey: 'key', fetch: fetchImpl }), [
    ['getProduct', getProduct, [`GET /products/${ENCODED}`]],
    ['getCheckout', getCheckout, [`GET /checkouts/${ENCODED}`]],
    ['getCustomer', getCustomer, [`GET /customers/${ENCODED}`]],
    ['updateCustomer', updateCustomer, [`PATCH /customers/${ENCODED}`]],
    ['getSubscription', getSubscription, [`GET /subscriptions/${ENCODED}`]],
    ['cancelSubscription', cancel, [`PATCH /subscriptions/${ENCODED}`]],
    ['uncancelSubscription', uncancel, [`PATCH /subscriptions/${ENCODED}`]],
    [
      'changeSubscriptionPlan',
      changePlan,
      [`POST /subscriptions/${ENCODED}/change-plan`, `GET /subscriptions/${ENCODED}`],
      { [`POST /subscriptions/${ENCODED}/change-plan`]: {} },
    ],
    ['revokeSubscription', revoke, [`PATCH /subscriptions/${ENCODED}`]],
    [
      'createCustomerPortalSession',
      createPortalSession,
      [`POST /customers/${ENCODED}/customer-portal/session`],
    ],
    ['getOrder', getOrder, [`GET /payments/${ENCODED}`]],
    ['getOrderInvoiceUrl', getOrderInvoiceUrl, [`GET /payments/${ENCODED}`]],
    ['getLicenseKey', getLicenseKey, [`GET /license_keys/${ENCODED}`]],
    ['updateLicenseKey', updateLicenseKey, [`PATCH /license_keys/${ENCODED}`]],
  ]);

  describePaths(
    'lemon-squeezy',
    (fetchImpl) => lemonSqueezy({ apiKey: 'key', storeId: ID, fetch: fetchImpl }),
    [
      [
        'getProduct',
        getProduct,
        [
          `GET /v1/variants/${ENCODED}`,
          `GET /v1/variants/${ENCODED}/price-model`,
          `GET /v1/stores/${ENCODED}`,
        ],
        {
          [`GET /v1/variants/${ENCODED}`]: { data: { type: 'variants', id: ID, attributes: {} } },
          [`GET /v1/variants/${ENCODED}/price-model`]: {
            data: { type: 'prices', id: '1', attributes: {} },
          },
        },
      ],
      ['getCheckout', getCheckout, [`GET /v1/checkouts/${ENCODED}`]],
      ['getCustomer', getCustomer, [`GET /v1/customers/${ENCODED}`]],
      ['updateCustomer', updateCustomer, [`PATCH /v1/customers/${ENCODED}`]],
      ['getSubscription', getSubscription, [`GET /v1/subscriptions/${ENCODED}`]],
      ['cancelSubscription', cancel, [`DELETE /v1/subscriptions/${ENCODED}`]],
      [
        'changeSubscriptionPlan',
        changePlan,
        [`GET /v1/variants/${ENCODED}`, `PATCH /v1/subscriptions/${ENCODED}`],
        {
          [`GET /v1/variants/${ENCODED}`]: {
            data: { type: 'variants', id: ID, attributes: { product_id: 1 } },
          },
        },
      ],
      ['pauseSubscription', pause, [`PATCH /v1/subscriptions/${ENCODED}`]],
      ['resumeSubscription', resume, [`PATCH /v1/subscriptions/${ENCODED}`]],
      ['createCustomerPortalSession', createPortalSession, [`GET /v1/customers/${ENCODED}`]],
      [
        'getOrder',
        getOrder,
        [`GET /v1/orders/${ENCODED}`, `GET /v1/subscription-invoices/${ENCODED}`],
      ],
      ['getLicenseKey', getLicenseKey, [`GET /v1/license-keys/${ENCODED}`]],
      ['updateLicenseKey', updateLicenseKey, [`PATCH /v1/license-keys/${ENCODED}`]],
    ],
  );
});
