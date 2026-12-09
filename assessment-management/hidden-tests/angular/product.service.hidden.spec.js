// Hidden Angular Test Suite for Level 2 Q1 (API-PRODUCT-SVC): ProductService
module.exports = {
  tests: [
    {
      name: 'ProductService instantiates and exposes getProducts() & createProduct()',
      run({ exports, httpClient, assert }) {
        const ProductService = exports.ProductService;
        assert(typeof ProductService === 'function', 'Exported class ProductService not found');
        const svc = new ProductService(httpClient);
        assert(typeof svc.getProducts === 'function', 'Method getProducts(category, page, size) is not implemented');
        assert(typeof svc.createProduct === 'function', 'Method createProduct(product) is not implemented');
      }
    },
    {
      name: 'getProducts(category, page, size) returns Observable and sends GET with HttpParams',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.ProductService(httpClient);
        const mockItems = [{ id: 'p1', name: 'Laptop', price: 1299, category: 'Electronics' }];
        setMockResponder(() => runtime.of(mockItems));

        const obs = svc.getProducts('Electronics', 1, 20);
        assert(obs && typeof obs.subscribe === 'function', 'getProducts() must return an RxJS Observable');

        let emitted = null;
        obs.subscribe(val => { emitted = val; });

        assertEqual(httpCalls.length, 1, 'Expected exactly 1 HTTP call');
        const req = httpCalls[0];
        assertEqual(req.method, 'GET', 'getProducts() must use HTTP GET');
        assertContains(req.url, '/api/v1/products', 'URL must target /api/v1/products');
        const fullUrlAndParams = req.url + '?' + new URLSearchParams(req.params || {}).toString();
        assertContains(fullUrlAndParams, 'category=Electronics', 'Must send category=Electronics query param');
        assertContains(fullUrlAndParams, 'page=1', 'Must send page=1 query param');
        assertContains(fullUrlAndParams, 'size=20', 'Must send size=20 query param');
        assert(Array.isArray(emitted) && emitted.length === 1 && emitted[0].name === 'Laptop', 'Observable must emit backend Product[] payload');
      }
    },
    {
      name: 'createProduct(product) sends HTTP POST with JSON Product body',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.ProductService(httpClient);
        const payload = { name: 'Mechanical Keyboard', price: 149.99, category: 'Peripherals' };
        setMockResponder((req) => runtime.of({ id: 'p-new', ...req.body }));

        const obs = svc.createProduct(payload);
        assert(obs && typeof obs.subscribe === 'function', 'createProduct() must return an RxJS Observable');

        let created = null;
        obs.subscribe(val => { created = val; });

        assertEqual(httpCalls.length, 1, 'Expected exactly 1 HTTP POST call');
        assertEqual(httpCalls[0].method, 'POST', 'createProduct() must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/v1/products', 'POST URL must target /api/v1/products');
        assert(httpCalls[0].body && httpCalls[0].body.name === 'Mechanical Keyboard' && httpCalls[0].body.price === 149.99, 'POST body must contain the Product payload');
        assert(created && created.id === 'p-new', 'Observable must emit created Product response');
      }
    }
  ]
};
