import Map  "mo:core/Map";
import List "mo:core/List";
import Time "mo:core/Time";
import Text "mo:core/Text";
import Int  "mo:core/Int";
import Nat  "mo:core/Nat";

/// UserMemory — persistent per-user memory store for Cara AI intelligence.
///
/// Keyed by userId (Text) — same userId used throughout the app.
/// Stores login history, incomplete tasks, recent actions, behavioural patterns,
/// workflow intent objects, and preferences.
/// All state persists via enhanced orthogonal persistence.
/// schemaVersion is incremented on any structural change for upgrade-safe migrations.
module {

  // ── Types ────────────────────────────────────────────────────────────────

  /// Active workflow intent — the in-flight multi-step workflow Cara is walking.
  public type WorkflowIntentObject = {
    workflowId          : Text;
    stepIndex           : Nat;
    requiredInputs      : [Text];
    collectedInputs     : [(Text, Text)]; // (fieldName, value)
    missingInputs       : [Text];
    permissions         : [Text];
    stateSnapshot       : Text;           // JSON-encoded snapshot of relevant data before action
    nextExpectedAction  : Text;
    createdAt           : Int;
    lastUpdatedAt       : Int;
    parentWorkflowId    : ?Text;          // for nested workflows — resume parent when sub-workflow completes
  };

  /// Extended per-user Cara memory — superset of UserMemoryRecord for Phase 2.
  public type UserCaraMemory = {
    userId                : Text;
    firmId                : Text;
    activeWorkflowIntent  : ?WorkflowIntentObject;
    workflowHistory       : [WorkflowIntentObject];  // last 50 completed/abandoned
    lastKnownState        : Text;                     // JSON-encoded last state snapshot
    incompleteWorkflows   : [WorkflowIntentObject];   // abandoned mid-flow
    lastViewedReports     : [Text];
    lastUsedFilters       : [(Text, Text)];
    lastUsedActionPills   : [Text];
    preferences           : [(Text, Text)];           // generic key-value prefs
    loginHistory          : [Int];                    // last 10 login timestamps
    actionPatterns        : [(Text, Nat)];            // action -> count
    schemaVersion         : Nat;                      // upgrade-safe migration version
  };

  public type IncompleteTask = {
    taskType    : Text;   // "time_entry" | "expense" | "pto" | "project_setup" | "resource_assign"
    description : Text;   // human-readable: "You were entering time for Project Alpha"
    routeHint   : Text;   // "/time-entry" | "/expenses" etc — where to resume
    startedAt   : Int;    // timestamp nanos
    contextData : Text;   // JSON string with partial form data
  };

  public type ActionEvent = {
    actionType  : Text;   // "time_entry_submitted" | "expense_submitted" | "pto_submitted" | ...
    timestamp   : Int;    // nanos
    dayOfWeek   : Nat;    // 0=Sun 1=Mon...6=Sat
    hourOfDay   : Nat;    // 0-23
  };

  public type UserPattern = {
    usualTimeEntryDay         : ?Nat;  // day of week user most often submits time (0-6)
    usualTimeEntryHour        : ?Nat;  // hour they usually submit time
    avgDaysBetweenTimeEntries : ?Nat;  // average gap in days between submissions
    lastTimeEntry             : ?Int;  // timestamp of last time entry submission
    lastExpenseSubmit         : ?Int;  // timestamp of last expense submission
    lastLogin                 : ?Int;  // timestamp of last login
    loginCount                : Nat;
    totalTimeEntriesSubmitted : Nat;
    totalExpensesSubmitted    : Nat;
  };

  public type UserPreferences = {
    caraAIEnabled  : Bool;
    voiceEnabled   : Bool;
    dismissedHints : [Text];
  };

  public type UserMemoryRecord = {
    userId                  : Text;
    lastLoginAt             : ?Int;
    currentSessionStartedAt : Int;
    incompleteTasks         : [IncompleteTask];
    recentActions           : [ActionEvent];
    patterns                : UserPattern;
    preferences             : UserPreferences;
    firmId                  : Text;
    role                    : Text;
  };

  /// Briefing summary returned to the frontend for Cara's post-login message.
  public type BriefingData = {
    isFirstLogin     : Bool;
    hoursSinceLastLogin : ?Nat;
    incompleteTasks  : [IncompleteTask];
    patterns         : UserPattern;
    preferences      : UserPreferences;
  };

  /// Phase 4 Organizational Memory — firm-wide workflow and activity patterns.
  public type FirmPattern = {
    firmId                  : Text;
    topWorkflowsByRole      : [(Text, [Text])];  // role -> [top workflow IDs]
    averageApprovalTime     : Nat;               // seconds
    mostUsedModules         : [Text];
    peakActivityHour        : Nat;
    workflowCompletionRate  : Nat;               // 0-100 percentage
    lastUpdated             : Int;
  };

  /// Internal activity record used to compute firm patterns.
  public type FirmActivityEntry = {
    firmId      : Text;
    workflowId  : Text;
    role        : Text;
    completedAt : Int;
  };

  /// Core memory state — matches the previously deployed schema for upgrade safety.
  public type State = {
    records : Map.Map<Text, UserMemoryRecord>;
  };

  /// Extended Cara memory state — added as a separate top-level variable in main.mo
  /// so it can grow without breaking the existing memoryState stable shape.
  public type CaraState = {
    caraMemory   : Map.Map<Text, UserCaraMemory>;
    firmPatterns : Map.Map<Text, FirmPattern>;
    firmActivities : List.List<FirmActivityEntry>;
  };

  // ── Constants ────────────────────────────────────────────────────────────

  let MAX_INCOMPLETE_TASKS : Nat = 5;
  let MAX_RECENT_ACTIONS   : Nat = 30;
  let NANOS_PER_SECOND     : Int = 1_000_000_000;
  let NANOS_PER_DAY        : Int = 86_400_000_000_000;

  // ── State Init ───────────────────────────────────────────────────────────

  public func initState() : State {
    { records = Map.empty<Text, UserMemoryRecord>() }
  };

  public func initCaraState() : CaraState {
    {
      caraMemory     = Map.empty<Text, UserCaraMemory>();
      firmPatterns   = Map.empty<Text, FirmPattern>();
      firmActivities = List.empty<FirmActivityEntry>();
    }
  };

  // ── Default record ───────────────────────────────────────────────────────

  func defaultRecord(userId : Text, firmId : Text, role : Text, now : Int) : UserMemoryRecord {
    {
      userId;
      lastLoginAt             = null;
      currentSessionStartedAt = now;
      incompleteTasks         = [];
      recentActions           = [];
      patterns                = {
        usualTimeEntryDay         = null;
        usualTimeEntryHour        = null;
        avgDaysBetweenTimeEntries = null;
        lastTimeEntry             = null;
        lastExpenseSubmit         = null;
        lastLogin                 = null;
        loginCount                = 0;
        totalTimeEntriesSubmitted = 0;
        totalExpensesSubmitted    = 0;
      };
      preferences = {
        caraAIEnabled  = false;
        voiceEnabled   = false;
        dismissedHints = [];
      };
      firmId;
      role;
    }
  };

  // ── Timestamp Helpers ────────────────────────────────────────────────────

  /// Compute day-of-week (0=Sun..6=Sat) from nanosecond timestamp.
  /// Uses Unix epoch (1970-01-01 = Thursday = 4).
  func dayOfWeekFromNanos(nanos : Int) : Nat {
    let daysSinceEpoch = Int.abs(nanos / NANOS_PER_DAY);
    // Unix epoch (Jan 1, 1970) was a Thursday (4)
    (daysSinceEpoch + 4) % 7
  };

  /// Compute hour-of-day (0-23) from nanosecond timestamp.
  func hourOfDayFromNanos(nanos : Int) : Nat {
    let secondsInDay = Int.abs(nanos / NANOS_PER_SECOND) % 86400;
    secondsInDay / 3600
  };

  // ── Pattern Computation ──────────────────────────────────────────────────

  /// Compute modal value (most common) across a small Nat array.
  /// Returns null if the array is empty.
  func modalNat(values : [Nat]) : ?Nat {
    if (values.size() == 0) return null;
    // Count occurrences using a simple scan (values are 0-23 or 0-6)
    var bestVal  : Nat = 0;
    var bestCnt  : Nat = 0;
    var i        : Nat = 0;
    while (i < values.size()) {
      let v = values[i];
      var cnt : Nat = 0;
      var j   : Nat = 0;
      while (j < values.size()) {
        if (values[j] == v) cnt += 1;
        j += 1;
      };
      if (cnt > bestCnt) {
        bestCnt := cnt;
        bestVal := v;
      };
      i += 1;
    };
    ?bestVal
  };

  /// Recompute time-entry patterns from the rolling action window.
  func recomputeTimeEntryPatterns(actions : [ActionEvent], current : UserPattern) : UserPattern {
    // Collect the last 10 time_entry_submitted events
    let teActions = List.empty<ActionEvent>();
    for (a in actions.vals()) {
      if (a.actionType == "time_entry_submitted") teActions.add(a)
    };

    let teArr = teActions.toArray();
    let cnt = teArr.size();

    if (cnt == 0) return current;

    // Modal day and hour from last 10
    let window = if (cnt > 10) {
      teArr.size() - 10
    } else {
      0
    };
    let days  = List.empty<Nat>();
    let hours = List.empty<Nat>();
    var k = window;
    while (k < teArr.size()) {
      days.add(teArr[k].dayOfWeek);
      hours.add(teArr[k].hourOfDay);
      k += 1;
    };

    let usualDay  = modalNat(days.toArray());
    let usualHour = modalNat(hours.toArray());

    // Average gap in days from last 5 entries
    let avgGap : ?Nat = if (cnt < 2) {
      null
    } else {
      let gapWindow = if (cnt > 5) cnt - 5 else 0;
      var totalGap : Nat = 0;
      var gapCount : Nat = 0;
      var gi = gapWindow;
      while (gi < teArr.size() - 1) {
        let diff = Int.abs(teArr[gi + 1].timestamp - teArr[gi].timestamp);
        let days_ = diff / Int.abs(NANOS_PER_DAY);
        totalGap += days_;
        gapCount += 1;
        gi += 1;
      };
      if (gapCount > 0) ?(totalGap / gapCount) else null
    };

    { current with
      usualTimeEntryDay         = usualDay;
      usualTimeEntryHour        = usualHour;
      avgDaysBetweenTimeEntries = avgGap;
    }
  };

  // ── Core API ─────────────────────────────────────────────────────────────

  /// Called on every login. Updates lastLoginAt (saves old), sets
  /// currentSessionStartedAt, increments loginCount, updates firmId/role.
  public func recordLogin(state : State, userId : Text, firmId : Text, role : Text) : async () {
    let now = Time.now();
    let existing = state.records.get(userId);
    let rec = switch (existing) {
      case null { defaultRecord(userId, firmId, role, now) };
      case (?r) { r };
    };
    let oldLastLogin = rec.patterns.lastLogin;
    let newPatterns = { rec.patterns with
      lastLogin  = oldLastLogin;
      loginCount = rec.patterns.loginCount + 1;
    };
    let updated : UserMemoryRecord = {
      rec with
      lastLoginAt             = oldLastLogin;
      currentSessionStartedAt = now;
      firmId;
      role;
      patterns = { newPatterns with lastLogin = ?now };
    };
    state.records.add(userId, updated);
  };

  /// Get the full memory record for a user.
  public func getMemory(state : State, userId : Text) : async ?UserMemoryRecord {
    state.records.get(userId)
  };

  /// Record that a user started a task (for incomplete task tracking).
  /// Drops the oldest task when the max (5) is reached.
  public func startTask(
    state       : State,
    userId      : Text,
    taskType    : Text,
    description : Text,
    routeHint   : Text,
    contextData : Text,
  ) : async () {
    let now = Time.now();
    let existing = state.records.get(userId);
    let rec = switch (existing) {
      case null { defaultRecord(userId, "", "", now) };
      case (?r) { r };
    };
    let newTask : IncompleteTask = {
      taskType;
      description;
      routeHint;
      startedAt   = now;
      contextData;
    };
    // Remove any existing task of the same type first (idempotent restart)
    let filtered = rec.incompleteTasks.filter(func(t : IncompleteTask) : Bool {
      t.taskType != taskType
    });
    // Append new task; if over limit drop the oldest (front)
    let buf = List.fromArray<IncompleteTask>(filtered);
    buf.add(newTask);
    let sz = buf.size();
    let trimmed = if (sz > MAX_INCOMPLETE_TASKS) {
      buf.sliceToArray(sz - MAX_INCOMPLETE_TASKS, sz)
    } else {
      buf.toArray()
    };
    state.records.add(userId, { rec with incompleteTasks = trimmed });
  };

  /// Record that a user completed a task (removes it from incompleteTasks).
  public func completeTask(state : State, userId : Text, taskType : Text) : async () {
    switch (state.records.get(userId)) {
      case null {};
      case (?rec) {
        let remaining = rec.incompleteTasks.filter(func(t : IncompleteTask) : Bool {
          t.taskType != taskType
        });
        state.records.add(userId, { rec with incompleteTasks = remaining });
      };
    }
  };

  /// Record an action event and update patterns accordingly.
  public func recordAction(state : State, userId : Text, actionType : Text, timestamp : Int) : async () {
    let now = if (timestamp == 0) Time.now() else timestamp;
    let existing = state.records.get(userId);
    let rec = switch (existing) {
      case null { defaultRecord(userId, "", "", now) };
      case (?r) { r };
    };
    let event : ActionEvent = {
      actionType;
      timestamp = now;
      dayOfWeek = dayOfWeekFromNanos(now);
      hourOfDay = hourOfDayFromNanos(now);
    };
    // Append event to rolling window; drop oldest if over limit
    let buf = List.fromArray<ActionEvent>(rec.recentActions);
    buf.add(event);
    let sz = buf.size();
    let trimmedActions = if (sz > MAX_RECENT_ACTIONS) {
      buf.sliceToArray(sz - MAX_RECENT_ACTIONS, sz)
    } else {
      buf.toArray()
    };

    // Update patterns based on action type
    var patterns = rec.patterns;
    if (actionType == "time_entry_submitted") {
      patterns := { patterns with
        lastTimeEntry             = ?now;
        totalTimeEntriesSubmitted = patterns.totalTimeEntriesSubmitted + 1;
      };
      patterns := recomputeTimeEntryPatterns(trimmedActions, patterns);
    } else if (actionType == "expense_submitted") {
      patterns := { patterns with
        lastExpenseSubmit      = ?now;
        totalExpensesSubmitted = patterns.totalExpensesSubmitted + 1;
      };
    };

    state.records.add(userId, {
      rec with
      recentActions = trimmedActions;
      patterns;
    });
  };

  /// Update user preferences (Cara AI mode, voice, etc.).
  public func updatePreferences(
    state         : State,
    userId        : Text,
    caraAIEnabled : Bool,
    voiceEnabled  : Bool,
  ) : async () {
    let now = Time.now();
    let existing = state.records.get(userId);
    let rec = switch (existing) {
      case null { defaultRecord(userId, "", "", now) };
      case (?r) { r };
    };
    state.records.add(userId, {
      rec with
      preferences = { rec.preferences with
        caraAIEnabled;
        voiceEnabled;
      };
    });
  };

  /// Dismiss a hint so it won't show again for this user.
  public func dismissHint(state : State, userId : Text, hintId : Text) : async () {
    let now = Time.now();
    let existing = state.records.get(userId);
    let rec = switch (existing) {
      case null { defaultRecord(userId, "", "", now) };
      case (?r) { r };
    };
    // Only add if not already dismissed
    let already = rec.preferences.dismissedHints.find(func(h : Text) : Bool { h == hintId });
    switch (already) {
      case (?_) {}; // already dismissed, no-op
      case null {
        let updated = List.fromArray(rec.preferences.dismissedHints);
        updated.add(hintId);
        state.records.add(userId, {
          rec with
          preferences = { rec.preferences with
            dismissedHints = updated.toArray();
          };
        });
      };
    }
  };

  /// Get a briefing-ready summary for Cara's post-login message.
  /// Returns what's changed since last login, incomplete tasks, and pattern nudges.
  public func getBriefingData(state : State, userId : Text, _firmId : Text) : async BriefingData {
    let now = Time.now();
    switch (state.records.get(userId)) {
      case null {
        // First ever login — no record yet
        {
          isFirstLogin        = true;
          hoursSinceLastLogin = null;
          incompleteTasks     = [];
          patterns            = {
            usualTimeEntryDay         = null;
            usualTimeEntryHour        = null;
            avgDaysBetweenTimeEntries = null;
            lastTimeEntry             = null;
            lastExpenseSubmit         = null;
            lastLogin                 = null;
            loginCount                = 0;
            totalTimeEntriesSubmitted = 0;
            totalExpensesSubmitted    = 0;
          };
          preferences = {
            caraAIEnabled  = false;
            voiceEnabled   = false;
            dismissedHints = [];
          };
        }
      };
      case (?rec) {
        let hoursSince : ?Nat = switch (rec.lastLoginAt) {
          case null { null };
          case (?last) {
            let diffNanos = now - last;
            if (diffNanos < 0) null
            else {
              let diffHours = Int.abs(diffNanos) / Int.abs(NANOS_PER_SECOND * 3600);
              ?diffHours
            }
          };
        };
        {
          isFirstLogin        = rec.patterns.loginCount <= 1;
          hoursSinceLastLogin = hoursSince;
          incompleteTasks     = rec.incompleteTasks;
          patterns            = rec.patterns;
          preferences         = rec.preferences;
        }
      };
    }
  };

  // ── Cara Memory Helpers ───────────────────────────────────────────────────

  let CARA_MEMORY_SCHEMA_VERSION : Nat = 1;
  let MAX_WORKFLOW_HISTORY       : Nat = 50;
  let MAX_ACTION_PILLS           : Nat = 20;

  func defaultCaraMemory(userId : Text, firmId : Text) : UserCaraMemory {
    {
      userId;
      firmId;
      activeWorkflowIntent = null;
      workflowHistory      = [];
      lastKnownState       = "{}";
      incompleteWorkflows  = [];
      lastViewedReports    = [];
      lastUsedFilters      = [];
      lastUsedActionPills  = [];
      preferences          = [];
      loginHistory         = [];
      actionPatterns       = [];
      schemaVersion        = CARA_MEMORY_SCHEMA_VERSION;
    }
  };

  func getOrCreateCaraMemory(caraState : CaraState, userId : Text, firmId : Text) : UserCaraMemory {
    switch (caraState.caraMemory.get(userId)) {
      case (?m) m;
      case null { defaultCaraMemory(userId, firmId) };
    }
  };

  // ── Workflow Intent API ───────────────────────────────────────────────────

  /// Set or replace the active workflow intent for a user.
  public func setActiveWorkflowIntent(caraState : CaraState, userId : Text, intent : WorkflowIntentObject) : async () {
    let mem = getOrCreateCaraMemory(caraState, userId, "");
    caraState.caraMemory.add(userId, { mem with activeWorkflowIntent = ?intent });
  };

  /// Get the current active workflow intent for a user (null if none in flight).
  public func getActiveWorkflowIntent(caraState : CaraState, userId : Text) : async ?WorkflowIntentObject {
    switch (caraState.caraMemory.get(userId)) {
      case (?m) m.activeWorkflowIntent;
      case null null;
    }
  };

  /// Clear the active workflow intent (after successful commit or cancel).
  public func clearActiveWorkflowIntent(caraState : CaraState, userId : Text) : async () {
    switch (caraState.caraMemory.get(userId)) {
      case null {};
      case (?mem) {
        let nowTs = Time.now();
        let newHistory = switch (mem.activeWorkflowIntent) {
          case null mem.workflowHistory;
          case (?intent) {
            let buf = List.fromArray<WorkflowIntentObject>(mem.workflowHistory);
            buf.add({ intent with lastUpdatedAt = nowTs });
            let sz = buf.size();
            if (sz > MAX_WORKFLOW_HISTORY) {
              buf.sliceToArray(sz - MAX_WORKFLOW_HISTORY, sz)
            } else {
              buf.toArray()
            }
          };
        };
        caraState.caraMemory.add(userId, {
          mem with
          activeWorkflowIntent = null;
          workflowHistory      = newHistory;
        });
      };
    }
  };

  /// Advance the workflow by one step, recording the collected input.
  public func completeWorkflowStep(
    caraState : CaraState,
    userId    : Text,
    stepIndex : Nat,
    input     : (Text, Text),
  ) : async ?WorkflowIntentObject {
    let nowTs = Time.now();
    switch (caraState.caraMemory.get(userId)) {
      case null null;
      case (?mem) {
        switch (mem.activeWorkflowIntent) {
          case null null;
          case (?intent) {
            if (intent.stepIndex != stepIndex) return ?intent;
            let newCollected = List.fromArray(intent.collectedInputs);
            newCollected.add(input);
            let collectedKeys = newCollected.map(func((k, _)) { k });
            let newMissing = List.fromArray(intent.requiredInputs).filter(func(req : Text) : Bool {
              collectedKeys.find(func(k : Text) : Bool { k == req }) == null
            }).toArray();
            let updated : WorkflowIntentObject = {
              intent with
              stepIndex       = stepIndex + 1;
              collectedInputs = newCollected.toArray();
              missingInputs   = newMissing;
              lastUpdatedAt   = nowTs;
            };
            caraState.caraMemory.add(userId, { mem with activeWorkflowIntent = ?updated });
            ?updated
          };
        }
      };
    }
  };

  /// Move active workflow to incompleteWorkflows (abandon without commit).
  public func abandonWorkflow(caraState : CaraState, userId : Text) : async () {
    let nowTs = Time.now();
    switch (caraState.caraMemory.get(userId)) {
      case null {};
      case (?mem) {
        let newIncomplete = switch (mem.activeWorkflowIntent) {
          case null mem.incompleteWorkflows;
          case (?intent) {
            let buf = List.fromArray<WorkflowIntentObject>(mem.incompleteWorkflows);
            buf.add({ intent with lastUpdatedAt = nowTs });
            buf.toArray()
          };
        };
        caraState.caraMemory.add(userId, {
          mem with
          activeWorkflowIntent = null;
          incompleteWorkflows  = newIncomplete;
        });
      };
    }
  };

  /// Record the last used action pill for pattern analysis.
  public func recordLastUsedPill(caraState : CaraState, userId : Text, pillId : Text) : async () {
    let mem = getOrCreateCaraMemory(caraState, userId, "");
    let buf = List.fromArray(mem.lastUsedActionPills);
    let deduped = List.fromArray(
      buf.filter(func(p : Text) : Bool { p != pillId }).toArray()
    );
    deduped.add(pillId);
    let sz = deduped.size();
    let trimmed = if (sz > MAX_ACTION_PILLS) {
      deduped.sliceToArray(sz - MAX_ACTION_PILLS, sz)
    } else {
      deduped.toArray()
    };
    caraState.caraMemory.add(userId, { mem with lastUsedActionPills = trimmed });
  };

  /// Get the full extended Cara memory for a user.
  public func getUserCaraMemory(caraState : CaraState, userId : Text) : async ?UserCaraMemory {
    caraState.caraMemory.get(userId)
  };

  // ── Phase 10A — Pattern Analysis ─────────────────────────────────────────

  /// Analyse a user's behavioural patterns from their stored memory.
  /// Returns top actions by count, peak activity hours, commonly used projects,
  /// incomplete workflow count, days since last login, and login frequency label.
  public func analyzeUserPatterns(
    state     : State,
    caraState : CaraState,
    userId    : Text,
  ) : async {
    topActions             : [(Text, Nat)];
    peakHours              : [Nat];
    commonProjects         : [Text];
    incompleteWorkflowCount : Nat;
    daysSinceLastLogin     : ?Nat;
    loginFrequency         : Text;
  } {
    let now = Time.now();
    // Pull action patterns from CaraMemory (most granular)
    let actionCounts : [(Text, Nat)] = switch (caraState.caraMemory.get(userId)) {
      case null [];
      case (?m) {
        // Sort by count descending and take top 10
        let arr = m.actionPatterns;
        let sorted = arr.sort(func((_, a : Nat), (_, b : Nat)) {
          if (a > b) #less else if (a < b) #greater else #equal
        });
        if (sorted.size() > 10) sorted.sliceToArray(0, 10) else sorted
      };
    };

    // Peak hours from recentActions in base memory
    let peakHours : [Nat] = switch (state.records.get(userId)) {
      case null [];
      case (?rec) {
        // Tally action counts per hour
        let hourTally = Map.empty<Nat, Nat>();
        for (a in rec.recentActions.vals()) {
          let prev = switch (hourTally.get(a.hourOfDay)) { case null 0; case (?n) n };
          hourTally.add(a.hourOfDay, prev + 1);
        };
        // Collect hours with above-average activity
        let total = rec.recentActions.size();
        if (total == 0) {
          []
        } else {
          let avgPerHour = total / 24 + 1;
          let peaks = List.empty<Nat>();
          for ((h, cnt) in hourTally.entries()) {
            if (cnt >= avgPerHour) peaks.add(h);
          };
          peaks.sort().toArray()
        }
      };
    };

    // Common projects: extract from actionPatterns keys that look like project IDs
    // Convention: action keys of form "time_entry:PROJECT_ID" encode the project
    let commonProjects : [Text] = switch (caraState.caraMemory.get(userId)) {
      case null [];
      case (?m) {
        let buf = List.empty<Text>();
        for ((action, _) in m.actionPatterns.vals()) {
          if (action.startsWith(#text "time_entry:")) {
            let parts = action.split(#char ':').toArray();
            if (parts.size() >= 2) buf.add(parts[1]);
          };
        };
        if (buf.size() > 5) buf.sliceToArray(0, 5) else buf.toArray()
      };
    };

    // Incomplete workflow count
    let incompleteCount : Nat = switch (caraState.caraMemory.get(userId)) {
      case null 0;
      case (?m) m.incompleteWorkflows.size();
    };

    // Days since last login and login frequency
    let (daysSince, frequency) : (?Nat, Text) = switch (state.records.get(userId)) {
      case null (null, "infrequent");
      case (?rec) {
        let ds : ?Nat = switch (rec.patterns.lastLogin) {
          case null null;
          case (?last) {
            let diffNanos = now - last;
            if (diffNanos < 0) null
            else ?(Int.abs(diffNanos) / Int.abs(NANOS_PER_DAY))
          };
        };
        let freq = if (rec.patterns.loginCount == 0) {
          "infrequent"
        } else {
          switch (ds) {
            case null "infrequent";
            case (?d) {
              if (d <= 1) "daily"
              else if (d <= 4) "few_times_week"
              else if (d <= 8) "weekly"
              else "infrequent"
            };
          }
        };
        (ds, freq)
      };
    };

    {
      topActions             = actionCounts;
      peakHours;
      commonProjects;
      incompleteWorkflowCount = incompleteCount;
      daysSinceLastLogin     = daysSince;
      loginFrequency         = frequency;
    }
  };

  // ── Phase 10B — Predictive Briefing Generation ────────────────────────────

  /// Generate a role-aware predictive briefing for a user.
  /// Surfaces urgent items, proactive recommendations, incomplete workflows,
  /// next best actions, optional firm health summary (Principal/Admin only),
  /// and a plain-language last-login summary.
  public func generatePredictiveBriefing(
    state     : State,
    caraState : CaraState,
    userId    : Text,
    firmId    : Text,
    role      : Text,
  ) : async {
    urgentItems          : [Text];
    recommendations      : [Text];
    incompleteWorkflows  : [Text];
    nextBestActions      : [Text];
    firmHealthSummary    : ?Text;
    lastLoginSummary     : Text;
  } {
    let now = Time.now();

    // Urgent items: incomplete tasks that are overdue or flagged
    let urgent = List.empty<Text>();
    switch (state.records.get(userId)) {
      case null {};
      case (?rec) {
        for (t in rec.incompleteTasks.vals()) {
          urgent.add("You have an incomplete " # t.taskType # ": " # t.description);
        };
        // Nudge if no time entry recently (more than 2 days)
        switch (rec.patterns.lastTimeEntry) {
          case null { urgent.add("No time entries recorded recently. Remember to log your hours.") };
          case (?last) {
            let daysDiff = Int.abs(now - last) / Int.abs(NANOS_PER_DAY);
            if (daysDiff > 2) {
              urgent.add("You haven't logged time in " # daysDiff.toText() # " days.");
            };
          };
        };
      };
    };

    // Incomplete workflows from Cara memory
    let incompleteWfNames = List.empty<Text>();
    switch (caraState.caraMemory.get(userId)) {
      case null {};
      case (?m) {
        for (wf in m.incompleteWorkflows.vals()) {
          incompleteWfNames.add(wf.workflowId);
        };
      };
    };

    // Recommendations based on patterns
    let recs = List.empty<Text>();
    switch (state.records.get(userId)) {
      case null {};
      case (?rec) {
        if (rec.patterns.totalTimeEntriesSubmitted == 0) {
          recs.add("Get started by logging your first time entry.");
        };
        switch (rec.patterns.usualTimeEntryDay) {
          case (?d) {
            let dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            if (d < dayNames.size()) {
              recs.add("You usually log time on " # dayNames[d] # " — don't forget this week.");
            };
          };
          case null {};
        };
      };
    };

    // Next best actions per role
    let nextActions = List.empty<Text>();
    if (role == "staff" or role == "employee") {
      nextActions.add("log_time");
      nextActions.add("submit_expense");
      nextActions.add("request_pto");
    } else if (role == "pm" or role == "manager") {
      nextActions.add("review_approvals");
      nextActions.add("check_project_health");
      nextActions.add("assign_resources");
    } else if (role == "principal" or role == "admin") {
      nextActions.add("firm_health_briefing");
      nextActions.add("review_portfolio");
      nextActions.add("scenario_analysis");
    } else {
      nextActions.add("log_time");
      nextActions.add("view_projects");
    };

    // Firm health summary (Principal/Admin only)
    let firmHealthSummary : ?Text = if (role == "principal" or role == "admin") {
      ?("Firm " # firmId # " — organizational memory active. Check the dashboard for live KPIs.")
    } else {
      null
    };

    // Last login summary
    let lastLoginSummary : Text = switch (state.records.get(userId)) {
      case null "Welcome! This is your first time here.";
      case (?rec) {
        switch (rec.patterns.lastLogin) {
          case null "Welcome back!";
          case (?last) {
            let daysDiff = Int.abs(now - last) / Int.abs(NANOS_PER_DAY);
            if (daysDiff == 0) "You last logged in earlier today."
            else if (daysDiff == 1) "You last logged in yesterday."
            else "You last logged in " # daysDiff.toText() # " days ago.";
          };
        }
      };
    };

    {
      urgentItems         = urgent.toArray();
      recommendations     = recs.toArray();
      incompleteWorkflows = incompleteWfNames.toArray();
      nextBestActions     = nextActions.toArray();
      firmHealthSummary;
      lastLoginSummary;
    }
  };

  // ── Phase 10C — Organizational Memory ────────────────────────────────────

  let MAX_FIRM_ACTIVITIES : Nat = 1000;

  /// Record a completed workflow activity for firm-level pattern tracking.
  public func recordFirmActivity(
    caraState   : CaraState,
    firmId      : Text,
    workflowId  : Text,
    role        : Text,
    completedAt : Int,
  ) : async () {
    let entry : FirmActivityEntry = { firmId; workflowId; role; completedAt };
    caraState.firmActivities.add(entry);
    // Trim to max
    let sz = caraState.firmActivities.size();
    if (sz > MAX_FIRM_ACTIVITIES) {
      caraState.firmActivities.truncate(MAX_FIRM_ACTIVITIES);
    };
  };

  /// Get the stored firm pattern for a firm (null if not yet computed).
  public func getFirmPatterns(caraState : CaraState, firmId : Text) : async ?FirmPattern {
    caraState.firmPatterns.get(firmId)
  };

  /// Recompute and store the FirmPattern for a firm from the raw activity log.
  public func updateFirmWorkflowCompletionRate(caraState : CaraState, firmId : Text) : async () {
    let now = Time.now();
    // Filter activities for this firm
    let firmActs = caraState.firmActivities.filter(func(a : FirmActivityEntry) : Bool {
      a.firmId == firmId
    });
    let total = firmActs.size();
    if (total == 0) return;

    // Tally workflows per role
    let roleWorkflows = Map.empty<Text, Map.Map<Text, Nat>>();
    // Peak hour tally
    let hourTally = Map.empty<Nat, Nat>();
    // Module usage tally (derive module from workflowId prefix: "time_entry" -> "TimeTracking" etc.)
    let moduleTally = Map.empty<Text, Nat>();

    firmActs.forEach(func(a : FirmActivityEntry) {
      // Role -> workflow count
      let wfMap = switch (roleWorkflows.get(a.role)) {
        case null {
          let m = Map.empty<Text, Nat>();
          roleWorkflows.add(a.role, m);
          m
        };
        case (?m) m;
      };
      let prev = switch (wfMap.get(a.workflowId)) { case null 0; case (?n) n };
      wfMap.add(a.workflowId, prev + 1);

      // Peak hour
      let hour = hourOfDayFromNanos(a.completedAt);
      let prevH = switch (hourTally.get(hour)) { case null 0; case (?n) n };
      hourTally.add(hour, prevH + 1);

      // Module from workflowId prefix
      let moduleName = if (a.workflowId.startsWith(#text "time")) "TimeTracking"
        else if (a.workflowId.startsWith(#text "pto")) "PTO"
        else if (a.workflowId.startsWith(#text "expense")) "Expenses"
        else if (a.workflowId.startsWith(#text "project")) "Projects"
        else if (a.workflowId.startsWith(#text "resource")) "ResourcePlanning"
        else if (a.workflowId.startsWith(#text "scenario")) "Scenarios"
        else "Other";
      let prevM = switch (moduleTally.get(moduleName)) { case null 0; case (?n) n };
      moduleTally.add(moduleName, prevM + 1);
    });

    // Build topWorkflowsByRole list
    let topByRole = List.empty<(Text, [Text])>();
    for ((role_, wfMap) in roleWorkflows.entries()) {
      let sorted = wfMap.toArray().sort(func((_, a : Nat), (_, b : Nat)) {
        if (a > b) #less else if (a < b) #greater else #equal
      });
      let top5 = sorted.map(func((wfId, _)) { wfId });
      let top5Arr = if (top5.size() > 5) top5.sliceToArray(0, 5) else top5;
      topByRole.add((role_, top5Arr));
    };

    // Most used modules (top 5)
    let sortedModules = moduleTally.toArray().sort(func((_, a : Nat), (_, b : Nat)) {
      if (a > b) #less else if (a < b) #greater else #equal
    });
    let topModules = sortedModules.map(func((m, _)) { m });
    let topModulesArr = if (topModules.size() > 5) topModules.sliceToArray(0, 5) else topModules;

    // Peak activity hour
    var peakHour : Nat = 9; // default to 9am
    var peakCount : Nat = 0;
    for ((h, cnt) in hourTally.entries()) {
      if (cnt > peakCount) { peakCount := cnt; peakHour := h };
    };

    // Completion rate: all activities counted as completed (100%) in this phase
    // Future phases will track started vs. completed separately
    let completionRate : Nat = if (total > 0) 100 else 0;

    let pattern : FirmPattern = {
      firmId;
      topWorkflowsByRole     = topByRole.toArray();
      averageApprovalTime    = 0; // computed separately when approval data is available
      mostUsedModules        = topModulesArr;
      peakActivityHour       = peakHour;
      workflowCompletionRate = completionRate;
      lastUpdated            = now;
    };
    caraState.firmPatterns.add(firmId, pattern);
  };

}
