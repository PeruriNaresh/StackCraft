// Hidden Angular Test Suite for Level 4 Q1 (FEAT-COURSE-ENROLL): EnrollmentComponent + EnrollmentService
module.exports = {
  tests: [
    {
      name: 'EnrollmentComponent initializes Reactive Form and blocks submission when invalid',
      run({ exports, formBuilder, httpClient, httpCalls, assert }) {
        const EnrollmentService = exports.EnrollmentService;
        const EnrollmentComponent = exports.EnrollmentComponent;
        assert(typeof EnrollmentService === 'function', 'EnrollmentService class not found');
        assert(typeof EnrollmentComponent === 'function', 'EnrollmentComponent class not found');

        const svc = new EnrollmentService(httpClient);
        const comp = new EnrollmentComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        assert(comp.enrollForm && comp.enrollForm.invalid, 'Initial empty enrollForm should be invalid');
        comp.onEnroll();
        assert(httpCalls.length === 0, 'onEnroll() must NOT dispatch HTTP POST when enrollForm is invalid');
      }
    },
    {
      name: 'EnrollmentComponent.onEnroll() submits valid form via EnrollmentService and updates UI state',
      run({ exports, formBuilder, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const svc = new exports.EnrollmentService(httpClient);
        const comp = new exports.EnrollmentComponent(formBuilder, svc);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();

        setMockResponder(() => runtime.of({
          enrollmentId: 42,
          status: 'ENROLLED',
          message: 'Enrolled successfully',
          remainingSeats: 29
        }));

        comp.enrollForm.patchValue({ studentId: 'STU-101', courseCode: 'CS-401' });
        assert(comp.enrollForm.valid, 'Populated enrollForm should be valid');
        comp.onEnroll();

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP POST to /api/enrollments');
        assertEqual(httpCalls[0].method, 'POST', 'Must use HTTP POST');
        assertContains(httpCalls[0].url, '/api/enrollments', 'Must POST to /api/enrollments');
        assert(httpCalls[0].body && httpCalls[0].body.studentId === 'STU-101' && httpCalls[0].body.courseCode === 'CS-401', 'POST body must carry studentId & courseCode');
        assert(comp.remainingSeats === 29 || Boolean(comp.message) || comp.isSuccess === true, 'Component must update UI state (message / remainingSeats / isSuccess) inside subscribe()');
      }
    }
  ]
};
