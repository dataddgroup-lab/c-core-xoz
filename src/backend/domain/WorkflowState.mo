import Map  "mo:core/Map";
import Time "mo:core/Time";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  /// Workflow Intent Object — persisted per-user in canister stable memory.
  /// inputs stored as [(Text, Text)] array so it survives upgrades without
  /// needing HashMap in stable vars.
  public type WorkflowIntentObject = {
    workflowId        : Text;          // e.g. "time_entry", "pto_request", "expense_approval"
    stepId            : Text;          // e.g. "1", "project", "hours", "confirm"
    inputs            : [(Text, Text)];// collected key-value pairs
    expectedInput     : Text;          // what CARA is waiting for next
    stateSnapshot     : Text;          // JSON snapshot of app state when workflow started
    userRole          : Text;          // "admin" | "principal" | "pm" | "staff"
    userId            : Text;          // owner of this WIO
    firmId            : Text;          // firmId context
    nextActions       : [Text];        // valid pill labels for next step
    status            : Text;          // "active" | "paused" | "awaiting_input" | "ready_to_commit" | "complete"
    createdAt         : Int;           // Time.now() at creation
    updatedAt         : Int;           // Time.now() on every update
    currentItemIndex  : Nat;           // for approval walks: index into list of items
    totalItems        : Nat;           // for approval walks: total items to walk
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    storage : Map.Map<Text, WorkflowIntentObject>;  // keyed by userId
  };

  public func initState() : State {
    { storage = Map.empty<Text, WorkflowIntentObject>() }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  /// Merge a new key-value pair into an existing inputs array.
  /// If the key already exists it is replaced; otherwise it is appended.
  func upsertInput(inputs : [(Text, Text)], key : Text, value : Text) : [(Text, Text)] {
    var found = false;
    let updated = inputs.map(func(kv) {
      if (kv.0 == key) {
        found := true;
        (key, value)
      } else {
        kv
      }
    });
    if (found) { updated } else { inputs.concat([(key, value)]) }
  };

  // ── Public Functions ───────────────────────────────────────────────────

  /// 1. Create or overwrite the WIO for a user.
  public func create(
    state         : State,
    userId        : Text,
    workflowId    : Text,
    userRole      : Text,
    firmId        : Text,
    firstStepId   : Text,
    expectedInput : Text,
    nextActions   : [Text],
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    let now = Time.now();
    let wio : WorkflowIntentObject = {
      workflowId;
      stepId           = firstStepId;
      inputs           = [];
      expectedInput;
      stateSnapshot    = "";
      userRole;
      userId;
      firmId;
      nextActions;
      status           = "active";
      createdAt        = now;
      updatedAt        = now;
      currentItemIndex = 0;
      totalItems       = 0;
    };
    state.storage.add(userId, wio);
    #ok(wio)
  };

  /// 2. Get the current WIO for a user.
  public func get(state : State, userId : Text) : ?WorkflowIntentObject {
    state.storage.get(userId)
  };

  /// 3. Update (upsert) a single input key-value pair.
  public func updateInput(
    state  : State,
    userId : Text,
    key    : Text,
    value  : Text,
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?wio) {
        let updated : WorkflowIntentObject = {
          wio with
          inputs    = upsertInput(wio.inputs, key, value);
          updatedAt = Time.now();
        };
        state.storage.add(userId, updated);
        #ok(updated)
      };
    }
  };

  /// 4. Advance to the next step, updating expectedInput and nextActions.
  public func advanceStep(
    state         : State,
    userId        : Text,
    nextStepId    : Text,
    expectedInput : Text,
    nextActions   : [Text],
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?wio) {
        let updated : WorkflowIntentObject = {
          wio with
          stepId        = nextStepId;
          expectedInput;
          nextActions;
          status        = "active";
          updatedAt     = Time.now();
        };
        state.storage.add(userId, updated);
        #ok(updated)
      };
    }
  };

  /// 5. Set status="awaiting_input" and record what confirmation type we expect.
  ///    MUST be called BEFORE the question is appended to chat.
  public func setAwaitingConfirmation(
    state            : State,
    userId           : Text,
    confirmationType : Text,
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?wio) {
        let updated : WorkflowIntentObject = {
          wio with
          status        = "awaiting_input";
          expectedInput = confirmationType;
          updatedAt     = Time.now();
        };
        state.storage.add(userId, updated);
        #ok(updated)
      };
    }
  };

  /// 6. Set status="ready_to_commit" — all inputs collected, diff shown to user.
  public func setReadyToCommit(
    state  : State,
    userId : Text,
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?wio) {
        let updated : WorkflowIntentObject = {
          wio with
          status    = "ready_to_commit";
          updatedAt = Time.now();
        };
        state.storage.add(userId, updated);
        #ok(updated)
      };
    }
  };

  /// 7. Delete the WIO for a user (workflow complete or cancelled).
  public func clear(
    state  : State,
    userId : Text,
  ) : { #ok : Bool; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?_) {
        state.storage.remove(userId);
        #ok(true)
      };
    }
  };

  /// 8. Update currentItemIndex and totalItems for approval-walk workflows.
  public func setItemIndex(
    state  : State,
    userId : Text,
    index  : Nat,
    total  : Nat,
  ) : { #ok : WorkflowIntentObject; #err : Text } {
    switch (state.storage.get(userId)) {
      case null { #err("No active workflow for user: " # userId) };
      case (?wio) {
        let updated : WorkflowIntentObject = {
          wio with
          currentItemIndex = index;
          totalItems       = total;
          updatedAt        = Time.now();
        };
        state.storage.add(userId, updated);
        #ok(updated)
      };
    }
  };

  /// 9. Retrieve a specific input value by key.
  public func getInput(
    state  : State,
    userId : Text,
    key    : Text,
  ) : ?Text {
    switch (state.storage.get(userId)) {
      case null { null };
      case (?wio) {
        switch (wio.inputs.find(func(kv : (Text, Text)) : Bool { kv.0 == key })) {
          case null { null };
          case (?(_, v)) { ?v };
        }
      };
    }
  };

}
