// Hidden Angular Test Suite for Level 3 Q1 (BUG-CORS-DATE): BookingComponent
module.exports = {
  tests: [
    {
      name: 'BookingComponent.formatDateForBackend(Date) returns strict yyyy-MM-dd format (no ISO timestamp)',
      run({ exports, assert, assertEqual }) {
        const BookingComponent = exports.BookingComponent;
        assert(typeof BookingComponent === 'function', 'Exported class BookingComponent not found');
        const comp = new BookingComponent();
        assert(typeof comp.formatDateForBackend === 'function', 'Method formatDateForBackend(date) not found');

        const d1 = new Date('2026-05-14T18:45:00.000Z');
        const out1 = comp.formatDateForBackend(d1);
        assertEqual(out1, '2026-05-14', 'formatDateForBackend must strip time component and return yyyy-MM-dd');

        const d2 = new Date('2026-12-01T00:05:00.000Z');
        const out2 = comp.formatDateForBackend(d2);
        assert(/^\d{4}-\d{2}-\d{2}$/.test(out2), `Expected yyyy-MM-dd pattern, got "${out2}"`);
      }
    }
  ]
};
