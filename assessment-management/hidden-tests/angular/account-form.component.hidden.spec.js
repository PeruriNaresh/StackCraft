// Hidden Angular Test Suite for Level 3 Q3 (BUG-DISABLED-FORM-NPE): AccountFormComponent
module.exports = {
  tests: [
    {
      name: 'AccountFormComponent.onSubmit() sends disabled accountType control via getRawValue()',
      run({ exports, formBuilder, runtime, assert, assertEqual }) {
        const AccountFormComponent = exports.AccountFormComponent;
        assert(typeof AccountFormComponent === 'function', 'Exported class AccountFormComponent not found');

        let capturedPayload = null;
        const mockAccountService = {
          createAccount(payload) {
            capturedPayload = payload;
            return runtime.of({ name: payload && payload.name, type: payload && payload.accountType });
          }
        };

        const comp = new AccountFormComponent(mockAccountService);
        comp.accountService = mockAccountService;
        comp.accountForm = formBuilder.group({
          name: ['Enterprise Corp'],
          accountType: [{ value: 'CORPORATE_SAVINGS', disabled: true }]
        });

        comp.onSubmit();

        assert(capturedPayload !== null, 'onSubmit() must invoke accountService.createAccount(payload)');
        assertEqual(capturedPayload.name, 'Enterprise Corp', 'Payload must contain enabled field name');
        assertEqual(
          capturedPayload.accountType,
          'CORPORATE_SAVINGS',
          'Payload must include disabled control accountType (use accountForm.getRawValue(), not accountForm.value)'
        );
      }
    }
  ]
};
