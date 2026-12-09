// Hidden Angular Test Suite for Level 2 Q4 (API-CUSTOMER-SVC): CustomerService
module.exports = {
  tests: [
    {
      name: 'CustomerService instantiates and exposes searchCustomers() & createCustomer()',
      run({ exports, httpClient, assert }) {
        const CustomerService = exports.CustomerService;
        assert(typeof CustomerService === 'function', 'Exported class CustomerService not found');
        const svc = new CustomerService(httpClient);
        assert(typeof svc.searchCustomers === 'function', 'Method searchCustomers(query) is not implemented');
        assert(typeof svc.createCustomer === 'function', 'Method createCustomer(payload) is not implemented');
      }
    },
    {
      name: 'searchCustomers(query) sends HTTP GET with query parameter via HttpParams',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.CustomerService(httpClient);
        setMockResponder(() => runtime.of([{ id: 'C1', name: 'Alice', email: 'alice@corp.io', tier: 'GOLD' }]));

        const obs = svc.searchCustomers('alice');
        assert(obs && typeof obs.subscribe === 'function', 'searchCustomers() must return an Observable');

        let list = null;
        obs.subscribe(v => { list = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP GET call');
        assertEqual(httpCalls[0].method, 'GET', 'searchCustomers() must use HTTP GET');
        assertContains(httpCalls[0].url, '/api/v1/customers', 'URL must target /api/v1/customers');
        const qs = httpCalls[0].url + '?' + new URLSearchParams(httpCalls[0].params || {}).toString();
        assertContains(qs.toLowerCase(), 'alice', 'Search query "alice" must be sent via HttpParams or query string');
        assert(Array.isArray(list) && list[0].id === 'C1', 'Observable must emit CustomerDTO[]');
      }
    },
    {
      name: 'createCustomer(payload) sends HTTP POST with customer JSON body',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.CustomerService(httpClient);
        const payload = { name: 'Bob', email: 'bob@corp.io', tier: 'SILVER' };
        setMockResponder((req) => runtime.of({ id: 'C-NEW', ...req.body }));

        const obs = svc.createCustomer(payload);
        assert(obs && typeof obs.subscribe === 'function', 'createCustomer() must return an Observable');

        let created = null;
        obs.subscribe(v => { created = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST call');
        assertEqual(httpCalls[0].method, 'POST', 'createCustomer() must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/v1/customers', 'URL must target /api/v1/customers');
        assert(httpCalls[0].body && httpCalls[0].body.email === 'bob@corp.io', 'POST body must contain customer payload');
        assert(created && created.id === 'C-NEW', 'Observable must emit created CustomerDTO');
      }
    }
  ]
};
