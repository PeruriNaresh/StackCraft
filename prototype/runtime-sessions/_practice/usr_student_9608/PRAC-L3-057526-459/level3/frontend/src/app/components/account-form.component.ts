export class AccountFormComponent {
  onSubmit() {
    // BUG: form.value omits disabled fields (sending null accountType)!
    // Must use form.getRawValue() to include disabled controls.
    const payload = this.accountForm.value;
    this.accountService.createAccount(payload).subscribe();
  }
}