import List  "mo:core/List";
import Map   "mo:core/Map";
import Time  "mo:core/Time";
import Set   "mo:core/Set";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type DemoEvent = {
    id              : Text;
    userId          : Text;
    sessionId       : Text;
    firmId          : Text;
    eventType       : Text;    // "page_view" | "action" | "workflow_start" | "workflow_complete" | "error"
    pagePath        : Text;
    action          : Text;
    result          : Text;    // "success" | "error" | "cancelled"
    durationSeconds : Nat;
    timestamp       : Int;
    isDemo          : Bool;
  };

  public type DemoSession = {
    id               : Text;
    userId           : Text;
    firmId           : Text;
    startedAt        : Int;
    lastActiveAt     : Int;
    pageCount        : Nat;
    actionCount      : Nat;
    featuresExplored : [Text];
  };

  public type DemoAnalyticsSummary = {
    totalSessions    : Nat;
    uniqueUsers      : Nat;
    totalEvents      : Nat;
    featuresExplored : [Text];
    topPages         : [(Text, Nat)];
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    events   : List.List<DemoEvent>;
    sessions : Map.Map<Text, DemoSession>;   // keyed by sessionId
    var nextEventId : Nat;
  };

  public func initState() : State {
    {
      events   = List.empty<DemoEvent>();
      sessions = Map.empty<Text, DemoSession>();
      var nextEventId = 1;
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func genEventId(state : State) : Text {
    let id = "demo-evt-" # state.nextEventId.toText();
    state.nextEventId += 1;
    id
  };

  func sessionKey(userId : Text, firmId : Text) : Text {
    firmId # ":" # userId
  };

  // ── Functions ──────────────────────────────────────────────────────────

  public func recordDemoEvent(
    state           : State,
    userId          : Text,
    sessionId       : Text,
    firmId          : Text,
    eventType       : Text,
    pagePath        : Text,
    action          : Text,
    result          : Text,
    durationSeconds : Nat,
  ) : () {
    let id = genEventId(state);
    let event : DemoEvent = {
      id;
      userId;
      sessionId;
      firmId;
      eventType;
      pagePath;
      action;
      result;
      durationSeconds;
      timestamp = Time.now();
      isDemo    = true;
    };
    state.events.add(event);
    // Update or create session
    updateSessionActivity(state, sessionId, pagePath, action);
  };

  public func getOrCreateSession(
    state  : State,
    userId : Text,
    firmId : Text,
  ) : DemoSession {
    let key = sessionKey(userId, firmId);
    switch (state.sessions.get(key)) {
      case (?existing) { existing };
      case null {
        let now = Time.now();
        let newSession : DemoSession = {
          id               = key;
          userId;
          firmId;
          startedAt        = now;
          lastActiveAt     = now;
          pageCount        = 0;
          actionCount      = 0;
          featuresExplored = [];
        };
        state.sessions.add(key, newSession);
        newSession
      };
    }
  };

  public func updateSessionActivity(
    state     : State,
    sessionId : Text,
    pagePath  : Text,
    action    : Text,
  ) : () {
    switch (state.sessions.get(sessionId)) {
      case null {};  // session not found — no-op (may be a direct call with unknown sessionId)
      case (?existing) {
        // Add pagePath to featuresExplored if not already present
        let alreadyHasPage = existing.featuresExplored.find(func(f : Text) : Bool { f == pagePath }) != null;
        let newFeatures : [Text] = if (alreadyHasPage) {
          existing.featuresExplored
        } else {
          let fs = List.fromArray(existing.featuresExplored);
          fs.add(pagePath);
          fs.toArray()
        };
        // Also track non-empty actions as features
        let newFeatures2 : [Text] = if (action != "" and action != "page_view") {
          let alreadyHasAction = newFeatures.find(func(f : Text) : Bool { f == action }) != null;
          if (alreadyHasAction) { newFeatures } else {
            let fs = List.fromArray(newFeatures);
            fs.add(action);
            fs.toArray()
          }
        } else { newFeatures };
        let updated : DemoSession = {
          existing with
          lastActiveAt     = Time.now();
          pageCount        = existing.pageCount + 1;
          actionCount      = if (action != "" and action != "page_view") existing.actionCount + 1 else existing.actionCount;
          featuresExplored = newFeatures2;
        };
        state.sessions.add(sessionId, updated);
      };
    }
  };

  public func listDemoEvents(
    state          : State,
    firmId         : Text,
    startTimestamp : Int,
    endTimestamp   : Int,
  ) : [DemoEvent] {
    state.events.filter(func(e : DemoEvent) : Bool {
      e.firmId == firmId and e.timestamp >= startTimestamp and e.timestamp <= endTimestamp
    }).toArray()
  };

  public func listDemoSessions(
    state  : State,
    firmId : Text,
  ) : [DemoSession] {
    let result = List.empty<DemoSession>();
    for ((_, s) in state.sessions.entries()) {
      if (s.firmId == firmId) { result.add(s) };
    };
    result.toArray()
  };

  public func getDemoEventsByUser(
    state  : State,
    userId : Text,
    firmId : Text,
  ) : [DemoEvent] {
    state.events.filter(func(e : DemoEvent) : Bool {
      e.userId == userId and e.firmId == firmId
    }).toArray()
  };

  /// Wipes all demo events and sessions for a firm. Admin only. Returns archived count.
  public func nukeAllDemoData(
    state          : State,
    firmId         : Text,
    requestingRole : Text,
  ) : { #ok : Nat; #err : Text } {
    let allowed = requestingRole == "admin" or requestingRole == "Admin";
    if (not allowed) {
      return #err("Permission denied: only admin may wipe demo analytics data")
    };
    // Count records before removal
    let eventCount = state.events.filter(func(e : DemoEvent) : Bool { e.firmId == firmId }).size();
    var sessionCount : Nat = 0;
    for ((_, s) in state.sessions.entries()) {
      if (s.firmId == firmId) { sessionCount += 1 };
    };
    // Remove events for this firm
    let keep = state.events.filter(func(e : DemoEvent) : Bool { e.firmId != firmId });
    state.events.clear();
    for (e in keep.values()) { state.events.add(e) };
    // Remove sessions for this firm
    let sessionKeys = List.empty<Text>();
    for ((k, s) in state.sessions.entries()) {
      if (s.firmId == firmId) { sessionKeys.add(k) };
    };
    for (k in sessionKeys.values()) {
      state.sessions.remove(k);
    };
    #ok(eventCount + sessionCount)
  };

  public func getDemoAnalyticsSummary(
    state  : State,
    firmId : Text,
  ) : DemoAnalyticsSummary {
    let firmEvents = state.events.filter(func(e : DemoEvent) : Bool { e.firmId == firmId });
    let firmSessions = listDemoSessions(state, firmId);

    // Unique users via Set
    let userSet = Set.empty<Text>();
    for (s in firmSessions.values()) {
      userSet.add(s.userId);
    };

    // Aggregate features explored across all sessions
    let featureSet = Set.empty<Text>();
    for (s in firmSessions.values()) {
      for (f in s.featuresExplored.values()) {
        featureSet.add(f);
      };
    };

    // Page view counts — Map<pagePath, count>
    let pageMap = Map.empty<Text, Nat>();
    for (e in firmEvents.values()) {
      let current = switch (pageMap.get(e.pagePath)) { case (?c) c; case null 0 };
      pageMap.add(e.pagePath, current + 1);
    };
    // Convert to array (frontend can sort by count as needed)
    let sortedPages = pageMap.toArray();

    {
      totalSessions    = firmSessions.size();
      uniqueUsers      = userSet.size();
      totalEvents      = firmEvents.size();
      featuresExplored = featureSet.toArray();
      topPages         = sortedPages;
    }
  };

}
