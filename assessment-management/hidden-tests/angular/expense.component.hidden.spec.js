// Hidden Angular Test Suite for Level 4 Q3 (FEAT-EXPENSE-APPROVAL): ExpenseComponent + ExpenseService
module.exports = {
  tests: [
    {
      name: 'ExpenseComponent blocks invalid expense claim (amount <= 0 or empty description)',
      run({ exports, formBuilder, httpClient, httpCalls, assert }) {
        const svc = new exports.ExpenseService(httpClient);
        const comp = new exports.ExpenseComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        comp.expenseForm.patchValue({ description: '', amount: 0 });
        assert(comp.expenseForm.invalid, 'Empty description / 0 amount should be invalid');
        comp.onSubmit();
        assert(httpCalls.length === 0, 'onSubmit() must NOT call backend when expenseForm is invalid');
      }
    },
    {
      name: 'ExpenseComponent.onSubmit() posts valid expense claim and populates statusResult',
      run({ exports, formBuilder, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.ExpenseService(httpClient);
        const comp = new exports.ExpenseComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        setMockResponder(() => runtime.of({
          claimId: 109,
          approvalStatus: 'AUTO_APPROVED',
          message: 'Claim automatically approved'
        }));

        comp.expenseForm.patchValue({ description: 'Cloud Certification Exam', amount: 150 });
        assert(comp.expenseForm.valid, 'Valid expense claim should pass form validation');
        comp.onSubmit();

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST to /api/expenses/submit');
        assertEqual(httpCalls[0].method, 'POST', 'Must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/expenses/submit', 'Must POST to /api/expenses/submit');
        assert(httpCalls[0].body && httpCalls[0].body.amount === 150, 'POST body must carry description and amount');
        assert(comp.statusResult && comp.statusResult.approvalStatus === 'AUTO_APPROVED', 'Component must assign statusResult inside subscribe()');
      }
    }
  ]
};
