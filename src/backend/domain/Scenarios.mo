import Map  "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Time "mo:core/Time";

module {

  /// A scenario models a what-if analysis for a firm.
  /// `changes` and `results` are JSON-encoded Text — the frontend serialises/deserialises.
  public type Scenario = {
    id           : Text;
    firmId       : Text;
    name         : Text;
    description  : Text;
    baselineDate : Text;
    changes      : Text;   // JSON Text
    results      : Text;   // JSON Text
    status       : Text;   // "draft" | "analysed" | "committed"
    riskScore    : Nat;
    createdAt    : Int;
    updatedAt    : Int;
    createdBy    : Text;
    isArchived   : Bool;
  };

  public type State = {
    scenarios : Map.Map<Text, Scenario>;
  };

  public func initState() : State {
    { scenarios = Map.empty<Text, Scenario>() }
  };

  // ── UUID generation ──────────────────────────────────────────────────────
  // Simple deterministic ID: "scen-" + nanosecond timestamp as text.
  func genId() : Text {
    "scen-" # Time.now().toText()
  };

  // ── CRUD ─────────────────────────────────────────────────────────────────

  public func create(
    state        : State,
    firmId       : Text,
    name         : Text,
    description  : Text,
    baselineDate : Text,
    createdBy    : Text,
  ) : { #ok : Scenario; #err : Text } {
    if (name == "") { return #err("Scenario name is required") };
    if (firmId == "") { return #err("firmId is required") };
    let now = Time.now();
    let scenario : Scenario = {
      id           = genId();
      firmId;
      name;
      description;
      baselineDate;
      changes      = "[]";
      results      = "{}";
      status       = "draft";
      riskScore    = 0;
      createdAt    = now;
      updatedAt    = now;
      createdBy;
      isArchived   = false;
    };
    state.scenarios.add(scenario.id, scenario);
    #ok(scenario)
  };

  public func update(
    state     : State,
    id        : Text,
    name      : Text,
    description : Text,
    changes   : Text,
    results   : Text,
    status    : Text,
    riskScore : Nat,
  ) : { #ok : Scenario; #err : Text } {
    switch (state.scenarios.get(id)) {
      case null { #err("Scenario not found: " # id) };
      case (?existing) {
        if (existing.isArchived) { return #err("Cannot update archived scenario: " # id) };
        let updated : Scenario = {
          existing with
          name;
          description;
          changes;
          results;
          status;
          riskScore;
          updatedAt = Time.now();
        };
        state.scenarios.add(id, updated);
        #ok(updated)
      };
    }
  };

  /// Archive a scenario — sets isArchived = true, never removes from state.
  public func archive(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.scenarios.get(id)) {
      case null { #err("Scenario not found: " # id) };
      case (?existing) {
        let archived : Scenario = {
          existing with
          isArchived = true;
          updatedAt  = Time.now();
        };
        state.scenarios.add(id, archived);
        #ok
      };
    }
  };

  public func getById(state : State, id : Text) : ?Scenario {
    state.scenarios.get(id)
  };

  /// Returns all non-archived scenarios for a firm.
  public func listByFirm(state : State, firmId : Text) : [Scenario] {
    let result = List.empty<Scenario>();
    for ((_, s) in state.scenarios.entries()) {
      if (s.firmId == firmId and not s.isArchived) {
        result.add(s)
      };
    };
    result.toArray()
  };

}
