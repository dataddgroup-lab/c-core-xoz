/// CaraTestHarness — canister-callable end-to-end test functions.
///
/// These are NOT a standard unit-test runner. They are public update/query functions
/// that execute full workflow paths through the real canister state.
///
/// All test_ functions are gated by the "test_harness_enabled" feature flag.
/// Disable the flag in production to make every test_ call a no-op.
///
/// Usage:
///   1. Enable the flag:   setFeatureFlag({ name = "test_harness_enabled"; enabled = true; ... })
///   2. Run a test suite:  test_runAllTests()
///   3. Disable the flag:  setFeatureFlag({ name = "test_harness_enabled"; enabled = false; ... })
module {

  /// A single test step result.
  public type TestStep = (Text, Bool, Text); // (stepName, passed, detail)

  /// A single test suite result.
  public type TestSuiteResult = {
    passed : Bool;
    steps  : [TestStep];
  };

  /// Aggregate result from test_runAllTests.
  public type AllTestsResult = {
    totalTests : Nat;
    passed     : Nat;
    failed     : Nat;
    results    : [(Text, Bool, Text)]; // (testName, passed, summary)
  };

}
