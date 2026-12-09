// Hidden Angular Test Suite for Level 3 Q2 (BUG-PATH-VS-PARAM): UserProfileService
module.exports = {
  tests: [
    {
      name: 'UserProfileService.getUserProfile(userId) sends GET with path variable /api/users/{userId}',
      run({ exports, httpClient, httpCalls, setMockResponder, runtime, assert, assertEqual, assertContains }) {
        const UserProfileService = exports.UserProfileService;
        assert(typeof UserProfileService === 'function', 'Exported class UserProfileService not found');
        const svc = new UserProfileService(httpClient);
        // Support classes that did not declare constructor(private http: HttpClient) explicitly
        if (!svc.http) svc.http = httpClient;
        assert(typeof svc.getUserProfile === 'function', 'Method getUserProfile(userId) not found');

        setMockResponder(() => runtime.of({ userId: 'usr-101', status: 'ACTIVE' }));
        const obs = svc.getUserProfile('usr-101');
        assert(obs && typeof obs.subscribe === 'function', 'getUserProfile() must return an Observable');

        let res = null;
        obs.subscribe(v => { res = v; });

        assertEqual(httpCalls.length, 1, 'Expected 1 HTTP GET request');
        assertEqual(httpCalls[0].method, 'GET', 'Must use HTTP GET');
        assert(!httpCalls[0].url.includes('?userId='), `URL must NOT use query parameter ?userId= (got ${httpCalls[0].url})`);
        assertContains(httpCalls[0].url, '/api/users/usr-101', 'URL must pass userId as path variable /api/users/usr-101');
        assert(res && res.userId === 'usr-101', 'Observable must emit user profile');
      }
    }
  ]
};
