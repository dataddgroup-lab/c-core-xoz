import Map  "mo:core/Map";
import List "mo:core/List";
import Time "mo:core/Time";
import Text "mo:core/Text";
import Nat  "mo:core/Nat";
import Int  "mo:core/Int";

/// FirmPlaybook — captures firm-specific SOP knowledge so CARA can surface
/// the right guidance for each workflow automatically.
///
/// Each PlaybookEntry documents how *this* firm approaches a specific workflow
/// (e.g. "time_entry", "pto_request", "expense_submit", "approval_walk").
/// CARA reads these before presenting any workflow to a user.
///
/// Nothing is ever deleted — entries are archived (#archived status).
module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type EntryStatus = { #active; #archived };

  /// A single firm-specific SOP entry for one workflow.
  public type PlaybookEntry = {
    id            : Text;
    firmId        : Text;
    workflowId    : Text;      // e.g. "time_entry" | "pto_request" | "expense_submit" | "approval_walk"
    workflowName  : Text;      // human-readable: "Time Entry", "PTO Request", …
    template      : Text;      // "When [workflowName], we always [action]"
    action        : Text;      // the firm-specific action/rule captured
    createdBy     : Text;      // userId
    createdByName : Text;
    createdAt     : Int;       // nanosecond timestamp
    updatedAt     : Int;
    version       : Nat;       // increments on each edit
    status        : EntryStatus;
    riskFlags     : [Text];    // optional warnings CARA should surface
    approverRole  : ?Text;     // optional: which role approves this workflow
  };

  /// Immutable version record stored whenever an entry is updated.
  public type PlaybookHistory = {
    entryId   : Text;
    version   : Nat;
    action    : Text;      // description of what changed
    changedBy : Text;
    changedAt : Int;
  };

  /// Per (firmId, workflowId) SOP prompt-tracking state.
  public type SopCapturePromptState = {
    firmId          : Text;
    workflowId      : Text;
    lastPromptedAt  : ?Int;  // null = never prompted
    lastCapturedAt  : ?Int;  // null = never captured
    capturedCount   : Nat;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    entries     : Map.Map<Text, PlaybookEntry>;          // key: entryId
    history     : Map.Map<Text, List.List<PlaybookHistory>>; // key: entryId
    promptState : Map.Map<Text, SopCapturePromptState>;  // key: firmId#workflowId
  };

  public func initState() : State {
    {
      entries     = Map.empty<Text, PlaybookEntry>();
      history     = Map.empty<Text, List.List<PlaybookHistory>>();
      promptState = Map.empty<Text, SopCapturePromptState>();
    }
  };

  // ── Constants ──────────────────────────────────────────────────────────

  let SEVEN_DAYS_NS : Int = 604_800_000_000_000;

  // ── Helpers ────────────────────────────────────────────────────────────

  func promptKey(firmId : Text, workflowId : Text) : Text {
    firmId # "#" # workflowId
  };

  func generateId(prefix : Text, now : Int) : Text {
    prefix # "-" # now.toText()
  };

  // ── Public Functions ───────────────────────────────────────────────────

  /// Create a new PlaybookEntry for a firm + workflow.
  /// Returns the created entry or an error message.
  public func createEntry(
    state         : State,
    firmId        : Text,
    workflowId    : Text,
    workflowName  : Text,
    action        : Text,
    riskFlags     : [Text],
    approverRole  : ?Text,
    createdBy     : Text,
    createdByName : Text,
  ) : { #ok : PlaybookEntry; #err : Text } {
    if (firmId.size() == 0)      { return #err("firmId is required") };
    if (workflowId.size() == 0)  { return #err("workflowId is required") };
    if (workflowName.size() == 0){ return #err("workflowName is required") };
    if (action.size() == 0)      { return #err("action is required") };
    if (createdBy.size() == 0)   { return #err("createdBy is required") };

    let now = Time.now();
    let id  = generateId("pb-" # firmId # "-" # workflowId, now);

    let entry : PlaybookEntry = {
      id;
      firmId;
      workflowId;
      workflowName;
      template     = "When " # workflowName # ", we always " # action;
      action;
      createdBy;
      createdByName;
      createdAt    = now;
      updatedAt    = now;
      version      = 1;
      status       = #active;
      riskFlags;
      approverRole;
    };

    state.entries.add(id, entry);

    // Record creation in history
    let hist : PlaybookHistory = {
      entryId   = id;
      version   = 1;
      action    = "Created";
      changedBy = createdBy;
      changedAt = now;
    };
    let histList = List.empty<PlaybookHistory>();
    histList.add(hist);
    state.history.add(id, histList);

    // Mark SOP as captured for this (firmId, workflowId)
    let key = promptKey(firmId, workflowId);
    let existing = switch (state.promptState.get(key)) {
      case (?ps) ps;
      case null {
        {
          firmId;
          workflowId;
          lastPromptedAt = null;
          lastCapturedAt = null;
          capturedCount  = 0;
        }
      };
    };
    state.promptState.add(key, {
      existing with
      lastCapturedAt = ?now;
      capturedCount  = existing.capturedCount + 1;
    });

    #ok(entry)
  };

  /// Return all active PlaybookEntries for a firm.
  public func getEntriesForFirm(state : State, firmId : Text) : [PlaybookEntry] {
    let result = List.empty<PlaybookEntry>();
    for ((_, entry) in state.entries.entries()) {
      if (entry.firmId == firmId and entry.status == #active) {
        result.add(entry);
      };
    };
    result.toArray()
  };

  /// Return the most recent active PlaybookEntry for a (firmId, workflowId) pair.
  /// Returns null if no active entry exists.
  public func getEntryForWorkflow(
    state      : State,
    firmId     : Text,
    workflowId : Text,
  ) : ?PlaybookEntry {
    var best : ?PlaybookEntry = null;
    for ((_, entry) in state.entries.entries()) {
      if (entry.firmId == firmId and entry.workflowId == workflowId and entry.status == #active) {
        best := switch (best) {
          case null { ?entry };
          case (?b) {
            if (entry.updatedAt > b.updatedAt) ?entry else ?b
          };
        };
      };
    };
    best
  };

  /// Update an existing entry, incrementing its version and recording history.
  /// Creates a history record describing the change.
  public func updateEntry(
    state        : State,
    entryId      : Text,
    newAction    : Text,
    riskFlags    : [Text],
    approverRole : ?Text,
    updatedBy    : Text,
  ) : { #ok : PlaybookEntry; #err : Text } {
    switch (state.entries.get(entryId)) {
      case null { #err("PlaybookEntry not found: " # entryId) };
      case (?existing) {
        if (existing.status == #archived) {
          return #err("Cannot update an archived PlaybookEntry")
        };
        if (newAction.size() == 0) {
          return #err("action is required")
        };

        let now = Time.now();
        let newVersion = existing.version + 1;
        let updated : PlaybookEntry = {
          existing with
          action       = newAction;
          template     = "When " # existing.workflowName # ", we always " # newAction;
          riskFlags;
          approverRole;
          updatedAt    = now;
          version      = newVersion;
        };
        state.entries.add(entryId, updated);

        // Append history record
        let hist : PlaybookHistory = {
          entryId  = entryId;
          version  = newVersion;
          action   = "Updated to v" # newVersion.toText();
          changedBy = updatedBy;
          changedAt = now;
        };
        let histList = switch (state.history.get(entryId)) {
          case (?hl) hl;
          case null {
            let hl = List.empty<PlaybookHistory>();
            state.history.add(entryId, hl);
            hl
          };
        };
        histList.add(hist);

        // Mark last captured timestamp
        let key = promptKey(existing.firmId, existing.workflowId);
        switch (state.promptState.get(key)) {
          case null {};
          case (?ps) {
            state.promptState.add(key, { ps with lastCapturedAt = ?now });
          };
        };

        #ok(updated)
      };
    }
  };

  /// Archive an entry — sets status = #archived. Records are never deleted.
  public func archiveEntry(
    state      : State,
    entryId    : Text,
    archivedBy : Text,
  ) : { #ok; #err : Text } {
    switch (state.entries.get(entryId)) {
      case null { #err("PlaybookEntry not found: " # entryId) };
      case (?existing) {
        let now = Time.now();
        state.entries.add(entryId, { existing with status = #archived; updatedAt = now });

        // Record in history
        let hist : PlaybookHistory = {
          entryId   = entryId;
          version   = existing.version;
          action    = "Archived";
          changedBy = archivedBy;
          changedAt = now;
        };
        switch (state.history.get(entryId)) {
          case null {
            let hl = List.empty<PlaybookHistory>();
            hl.add(hist);
            state.history.add(entryId, hl);
          };
          case (?hl) { hl.add(hist) };
        };

        #ok
      };
    }
  };

  /// Return the full change history for an entry, oldest-first.
  public func getHistory(state : State, entryId : Text) : [PlaybookHistory] {
    switch (state.history.get(entryId)) {
      case null  { [] };
      case (?hl) { hl.toArray() };
    }
  };

  /// Returns true if CARA should prompt the user to capture an SOP for this
  /// (firmId, workflowId).  Triggers when:
  ///   1. No active PlaybookEntry exists for this workflow, AND
  ///   2. (a) the user has never been prompted, OR
  ///      (b) the last prompt was > 7 days ago.
  public func shouldPromptForSOP(
    state      : State,
    firmId     : Text,
    workflowId : Text,
  ) : Bool {
    // If an active entry already exists, no need to prompt
    switch (getEntryForWorkflow(state, firmId, workflowId)) {
      case (?_) { return false };
      case null {};
    };

    let key = promptKey(firmId, workflowId);
    switch (state.promptState.get(key)) {
      case null      { true };  // never prompted → yes
      case (?ps) {
        switch (ps.lastPromptedAt) {
          case null { true };   // never prompted → yes
          case (?last) {
            let elapsed = Time.now() - last;
            elapsed > SEVEN_DAYS_NS
          };
        }
      };
    }
  };

  /// Record that the user was shown an SOP capture prompt.
  /// Call this immediately after surfacing the prompt to the user.
  public func markSOPPrompted(
    state      : State,
    firmId     : Text,
    workflowId : Text,
  ) : () {
    let key = promptKey(firmId, workflowId);
    let now = Time.now();
    let existing = switch (state.promptState.get(key)) {
      case (?ps) ps;
      case null {
        {
          firmId;
          workflowId;
          lastPromptedAt = null;
          lastCapturedAt = null;
          capturedCount  = 0;
        }
      };
    };
    state.promptState.add(key, { existing with lastPromptedAt = ?now });
  };

}
