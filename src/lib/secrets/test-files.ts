// Test files hold fake secrets on purpose (fixtures for masking tests, sample
// keys). A secret found there is reported as "low", not "critical" (ADR 021):
// still shown, because a real key in a test is as exposed as anywhere else.

const TEST_FILE =
  /(^|\/)(__tests__|__mocks__|__fixtures__|fixtures?|tests?|spec|e2e)\/|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$|_test\.py$|(^|\/)conftest\.py$/i;

export function isTestFile(path: string): boolean {
  return TEST_FILE.test(path);
}
