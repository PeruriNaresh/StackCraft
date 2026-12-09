// Hidden Angular Test Suite for Level 4 Q2 (FEAT-CUSTOMER-FEEDBACK): FeedbackComponent + FeedbackService
module.exports = {
  tests: [
    {
      name: 'FeedbackComponent validates comment minLength(10) and blocks invalid submission',
      run({ exports, formBuilder, httpClient, httpCalls, assert }) {
        const svc = new exports.FeedbackService(httpClient);
        const comp = new exports.FeedbackComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        comp.feedbackForm.patchValue({ rating: 5, comment: 'short' });
        assert(comp.feedbackForm.invalid, 'Comment < 10 chars must make feedbackForm invalid');
        comp.onSubmit();
        assert(httpCalls.length === 0, 'onSubmit() must NOT call backend when feedbackForm is invalid');
      }
    },
    {
      name: 'FeedbackComponent.onSubmit() posts valid feedback and updates resultMessage',
      run({ exports, formBuilder, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.FeedbackService(httpClient);
        const comp = new exports.FeedbackComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        setMockResponder(() => runtime.of({
          id: 7,
          positiveSentiment: true,
          message: 'Thank you for your positive feedback!'
        }));

        comp.feedbackForm.patchValue({ rating: 5, comment: 'Excellent enterprise onboarding experience!' });
        assert(comp.feedbackForm.valid, 'Valid feedbackForm should pass validation');
        comp.onSubmit();

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST to /api/feedback');
        assertEqual(httpCalls[0].method, 'POST', 'Must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/feedback', 'Must POST to /api/feedback');
        assert(httpCalls[0].body && httpCalls[0].body.rating === 5, 'POST body must carry rating and comment');
        assert(typeof comp.resultMessage === 'string' && comp.resultMessage.length > 0, 'Component must update resultMessage in subscribe()');
      }
    }
  ]
};
