public Account createAccount(AccountDTO dto) {
    // BUG: Calling .toUpperCase() directly on potentially null accountType throws NPE!
    String type = dto.getAccountType().toUpperCase();
    return new Account(dto.getName(), type);
}