// Hidden Angular Test Suite for Level 4 Q4 (FEAT-SUPPORT-TICKET): TicketFormComponent + TicketService
module.exports = {
  tests: [
    {
      name: 'TicketFormComponent exposes submitTicket() and guards invalid form state',
      run({ exports, formBuilder, httpClient, httpCalls, assert }) {
        const svc = new exports.TicketService(httpClient);
        const comp = new exports.TicketFormComponent(formBuilder, svc);
        assert(typeof comp.submitTicket === 'function', 'Method submitTicket() is not implemented on TicketFormComponent');

        comp.form.patchValue({ subject: '', priority: 'HIGH' });
        assert(comp.form.invalid, 'Empty subject should keep form invalid');
        comp.submitTicket();
        assert(httpCalls.length === 0, 'submitTicket() must NOT dispatch HTTP POST when form is invalid');
      }
    },
    {
      name: 'TicketFormComponent.submitTicket() posts valid ticket via TicketService',
      run({ exports, formBuilder, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.TicketService(httpClient);
        const comp = new exports.TicketFormComponent(formBuilder, svc);

        setMockResponder(() => runtime.of({ id: 55, subject: 'VPN Down', priority: 'HIGH', status: 'ESCALATED' }));

        comp.form.patchValue({ subject: 'VPN Down', priority: 'HIGH' });
        assert(comp.form.valid, 'Populated form must be valid');
        comp.submitTicket();

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST to /api/v1/tickets');
        assertEqual(httpCalls[0].method, 'POST', 'Must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/v1/tickets', 'Must POST to /api/v1/tickets');
        assert(httpCalls[0].body && httpCalls[0].body.subject === 'VPN Down' && httpCalls[0].body.priority === 'HIGH', 'POST body must carry subject and priority');
      }
    }
  ]
};
