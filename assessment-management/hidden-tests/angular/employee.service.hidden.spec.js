// Hidden Angular Test Suite for Level 2 Q2 (API-EMPLOYEE-SVC): EmployeeService
module.exports = {
  tests: [
    {
      name: 'EmployeeService instantiates and exposes getEmployee() & updateDepartment()',
      run({ exports, httpClient, assert }) {
        const EmployeeService = exports.EmployeeService;
        assert(typeof EmployeeService === 'function', 'Exported class EmployeeService not found');
        const svc = new EmployeeService(httpClient);
        assert(typeof svc.getEmployee === 'function', 'Method getEmployee(id) is not implemented');
        assert(typeof svc.updateDepartment === 'function', 'Method updateDepartment(id, department) is not implemented');
      }
    },
    {
      name: 'getEmployee(id) sends HTTP GET to /api/v1/employees/{id} and emits Employee',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.EmployeeService(httpClient);
        setMockResponder(() => runtime.of({ id: 'E101', name: 'Alex', department: 'Platform' }));

        const obs = svc.getEmployee('E101');
        assert(obs && typeof obs.subscribe === 'function', 'getEmployee() must return an Observable');

        let result = null;
        obs.subscribe(v => { result = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP call');
        assertEqual(httpCalls[0].method, 'GET', 'getEmployee() must use HTTP GET');
        assertContains(httpCalls[0].url, '/api/v1/employees/E101', 'URL must include employee path /api/v1/employees/E101');
        assert(result && result.id === 'E101', 'Observable must emit Employee object');
      }
    },
    {
      name: 'updateDepartment(id, dept) sends HTTP PUT with X-Department-Key header',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.EmployeeService(httpClient);
        setMockResponder(() => runtime.of({ id: 'E101', name: 'Alex', department: 'Security' }));

        const obs = svc.updateDepartment('E101', 'Security');
        assert(obs && typeof obs.subscribe === 'function', 'updateDepartment() must return an Observable');

        let updated = null;
        obs.subscribe(v => { updated = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP PUT call');
        assertEqual(httpCalls[0].method, 'PUT', 'updateDepartment() must use HTTP PUT');
        assertContains(httpCalls[0].url, '/api/v1/employees/E101/department', 'PUT URL must target /api/v1/employees/{id}/department');

        const hdrs = httpCalls[0].headers || {};
        const keyEntry = Object.entries(hdrs).find(([k]) => k.toLowerCase() === 'x-department-key');
        assert(keyEntry && keyEntry[1] === 'DEPT-SEC-2026', 'Must include header X-Department-Key: DEPT-SEC-2026');
        assert(updated && updated.department === 'Security', 'Observable must emit updated Employee');
      }
    }
  ]
};
