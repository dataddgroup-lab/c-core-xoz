import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module CircuitBreaker {

  // ── Types ──────────────────────────────────────────────────────────────

  public type CircuitState = {
    #Closed;
    #Open;
    #HalfOpen;
  };

  public type CircuitBreakerConfig = {
    name : Text;
    failureThreshold : Nat;
    successThreshold : Nat;
    timeoutNs : Nat64;
  };

  public type CircuitBreakerStatus = {
    name : Text;
    state : CircuitState;
    failureCount : Nat;
    successCount : Nat;
    lastFailureAt : ?Nat64;
    openedAt : ?Nat64;
    totalRequests : Nat64;
    totalFailures : Nat64;
  };

  // Internal mutable circuit record
  type Circuit = {
    config : CircuitBreakerConfig;
    var state : CircuitState;
    var failureCount : Nat;
    var successCount : Nat;
    var lastFailureAt : ?Nat64;
    var openedAt : ?Nat64;
    var totalRequests : Nat64;
    var totalFailures : Nat64;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    circuits : Map.Map<Text, Circuit>;
  };

  public func initState() : State {
    {
      circuits = Map.empty<Text, Circuit>();
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func toStatus(c : Circuit) : CircuitBreakerStatus {
    {
      name = c.config.name;
      state = c.state;
      failureCount = c.failureCount;
      successCount = c.successCount;
      lastFailureAt = c.lastFailureAt;
      openedAt = c.openedAt;
      totalRequests = c.totalRequests;
      totalFailures = c.totalFailures;
    }
  };

  func maybeTransitionHalfOpen(c : Circuit, now : Nat64) {
    switch (c.state) {
      case (#Open) {
        switch (c.openedAt) {
          case (?opened) {
            if (now >= opened + c.config.timeoutNs) {
              c.state := #HalfOpen;
              c.successCount := 0;
            }
          };
          case null {};
        }
      };
      case _ {};
    }
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func registerCircuit(s : State, config : CircuitBreakerConfig) : Types.Result<(), Text> {
    if (s.circuits.containsKey(config.name)) {
      return #err("Circuit already registered: " # config.name)
    };
    let circuit : Circuit = {
      config;
      var state = #Closed;
      var failureCount = 0;
      var successCount = 0;
      var lastFailureAt = null;
      var openedAt = null;
      var totalRequests : Nat64 = 0;
      var totalFailures : Nat64 = 0;
    };
    s.circuits.add(config.name, circuit);
    #ok(())
  };

  public func recordSuccess(s : State, name : Text, now : Nat64) : Types.Result<(), Text> {
    switch (s.circuits.get(name)) {
      case null { #err("Circuit not found: " # name) };
      case (?c) {
        maybeTransitionHalfOpen(c, now);
        c.totalRequests += 1;
        c.successCount += 1;
        switch (c.state) {
          case (#HalfOpen) {
            if (c.successCount >= c.config.successThreshold) {
              c.state := #Closed;
              c.failureCount := 0;
              c.successCount := 0;
            }
          };
          case (#Closed) {
            c.failureCount := 0; // reset on success
          };
          case _ {};
        };
        #ok(())
      };
    }
  };

  public func recordFailure(s : State, name : Text, now : Nat64) : Types.Result<(), Text> {
    switch (s.circuits.get(name)) {
      case null { #err("Circuit not found: " # name) };
      case (?c) {
        maybeTransitionHalfOpen(c, now);
        c.totalRequests += 1;
        c.totalFailures += 1;
        c.failureCount += 1;
        c.lastFailureAt := ?now;
        switch (c.state) {
          case (#Closed) {
            if (c.failureCount >= c.config.failureThreshold) {
              c.state := #Open;
              c.openedAt := ?now;
            }
          };
          case (#HalfOpen) {
            // Any failure in HalfOpen → back to Open
            c.state := #Open;
            c.openedAt := ?now;
            c.successCount := 0;
          };
          case _ {};
        };
        #ok(())
      };
    }
  };

  public func isAvailable(s : State, name : Text, now : Nat64) : Bool {
    switch (s.circuits.get(name)) {
      case null false;
      case (?c) {
        maybeTransitionHalfOpen(c, now);
        switch (c.state) {
          case (#Open) false;
          case _ true;
        }
      };
    }
  };

  public func getStatus(s : State, name : Text) : ?CircuitBreakerStatus {
    switch (s.circuits.get(name)) {
      case null null;
      case (?c) ?toStatus(c);
    }
  };

  public func getAllStatuses(s : State) : [CircuitBreakerStatus] {
    let result = List.empty<CircuitBreakerStatus>();
    s.circuits.forEach(func(_k, c) { result.add(toStatus(c)) });
    result.toArray()
  };

  public func forceOpen(s : State, name : Text, now : Nat64) : Types.Result<(), Text> {
    switch (s.circuits.get(name)) {
      case null { #err("Circuit not found: " # name) };
      case (?c) {
        c.state := #Open;
        c.openedAt := ?now;
        #ok(())
      };
    }
  };

  public func forceClose(s : State, name : Text) : Types.Result<(), Text> {
    switch (s.circuits.get(name)) {
      case null { #err("Circuit not found: " # name) };
      case (?c) {
        c.state := #Closed;
        c.failureCount := 0;
        c.successCount := 0;
        #ok(())
      };
    }
  };

  public func reset(s : State, name : Text) : Types.Result<(), Text> {
    switch (s.circuits.get(name)) {
      case null { #err("Circuit not found: " # name) };
      case (?c) {
        c.state := #Closed;
        c.failureCount := 0;
        c.successCount := 0;
        c.lastFailureAt := null;
        c.openedAt := null;
        c.totalRequests := 0;
        c.totalFailures := 0;
        #ok(())
      };
    }
  };

}
