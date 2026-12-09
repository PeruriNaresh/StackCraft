// Hidden Angular Test Suite for Level 2 Q3 (API-PAYMENT-SVC): PaymentService
module.exports = {
  tests: [
    {
      name: 'PaymentService instantiates and exposes processCharge(payload)',
      run({ exports, httpClient, assert }) {
        const PaymentService = exports.PaymentService;
        assert(typeof PaymentService === 'function', 'Exported class PaymentService not found');
        const svc = new PaymentService(httpClient);
        assert(typeof svc.processCharge === 'function', 'Method processCharge(payload) is not implemented');
      }
    },
    {
      name: 'processCharge() sends HTTP POST with amount, currency, and non-empty idempotencyKey',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.PaymentService(httpClient);
        setMockResponder((req) => runtime.of({ txnId: 'TXN-1', status: 'CHARGED', amount: req.body.amount }));

        const obs = svc.processCharge({ amount: 250.5, currency: 'USD' });
        assert(obs && typeof obs.subscribe === 'function', 'processCharge() must return an Observable');

        let resp = null;
        obs.subscribe(v => { resp = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST call');
        assertEqual(httpCalls[0].method, 'POST', 'processCharge() must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/v1/payments/charge', 'URL must target /api/v1/payments/charge');
        const body = httpCalls[0].body || {};
        assertEqual(body.amount, 250.5, 'POST body must preserve amount');
        assertEqual(body.currency, 'USD', 'POST body must preserve currency');
        assert(typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length >= 5, 'POST body must include a generated idempotencyKey string');
        assert(resp && resp.status === 'CHARGED', 'Observable must emit PaymentResponse');
      }
    },
    {
      name: 'Consecutive processCharge() calls generate unique idempotencyKey values',
      run({ exports, httpClient, httpCalls, assert }) {
        const svc = new exports.PaymentService(httpClient);
        svc.processCharge({ amount: 50, currency: 'USD' }).subscribe(() => {});
        svc.processCharge({ amount: 50, currency: 'USD' }).subscribe(() => {});

        assert(httpCalls.length === 2, 'Expected 2 HTTP calls');
        const k1 = httpCalls[0].body && httpCalls[0].body.idempotencyKey;
        const k2 = httpCalls[1].body && httpCalls[1].body.idempotencyKey;
        assert(k1 && k2 && k1 !== k2, `Expected unique idempotencyKey per charge, got "${k1}" and "${k2}"`);
      }
    }
  ]
};
