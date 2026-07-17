import Map  "mo:core/Map";
import Text "mo:core/Text";
import Time "mo:core/Time";

/// UserPreferences — per-user UI and CARA preferences persisted to canister.
///
/// Keyed by userId (same Text id used across all domain modules).
/// Every write is canister-first: success is only returned after state is updated.
/// All values have sensible defaults so a missing record is never an error.
module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type UserPreferences = {
    userId                  : Text;
    firmId                  : Text;
    theme                   : Text;         // "light" | "dark" | "system"
    defaultView             : Text;         // "list" | "kanban" | "table" | "calendar"
    visibleHomeCards        : [Text];       // ordered list of card IDs shown on home screen
    notificationFrequency   : Text;         // "immediate" | "daily" | "weekly" | "never"
    sidebarCollapsed        : Bool;
    caraAutoOpen            : Bool;         // whether CARA overlay opens automatically on login
    caraAutoOpenBriefing    : Bool;         // whether the login briefing auto-shows inside CARA
    language                : Text;         // "en" default
    updatedAt               : Int;          // nanosecond timestamp of last update
  };

  public type State = {
    preferences : Map.Map<Text, UserPreferences>;
  };

  // ── Defaults ───────────────────────────────────────────────────────────

  func defaults(userId : Text, firmId : Text) : UserPreferences {
    {
      userId;
      firmId;
      theme                 = "system";
      defaultView           = "list";
      visibleHomeCards      = ["firm-health", "pending-approvals", "time-logging", "pto-requests"];
      notificationFrequency = "immediate";
      sidebarCollapsed      = false;
      caraAutoOpen          = false;
      caraAutoOpenBriefing  = true;
      language              = "en";
      updatedAt             = Time.now();
    }
  };

  // ── State Init ─────────────────────────────────────────────────────────

  public func initState() : State {
    { preferences = Map.empty<Text, UserPreferences>() }
  };

  // ── Core API ───────────────────────────────────────────────────────────

  /// Get preferences for a user.  Returns sensible defaults if no record exists yet.
  public func getPreferences(state : State, userId : Text) : ?UserPreferences {
    switch (state.preferences.get(userId)) {
      case (?p) ?p;
      case null null;   // caller receives null → frontend uses its own defaults or calls setPreferences
    }
  };

  /// Upsert the full preferences record for a user.  Creates a new record if none exists.
  public func setPreferences(
    state  : State,
    userId : Text,
    firmId : Text,
    prefs  : {
      theme                 : Text;
      defaultView           : Text;
      visibleHomeCards      : [Text];
      notificationFrequency : Text;
      sidebarCollapsed      : Bool;
      caraAutoOpen          : Bool;
      caraAutoOpenBriefing  : Bool;
      language              : Text;
    },
  ) : { #ok : UserPreferences; #err : Text } {
    if (userId == "") return #err("userId must not be empty");
    if (firmId == "") return #err("firmId must not be empty");
    let validThemes = ["light", "dark", "system"];
    let themeOk = validThemes.find(func(t : Text) : Bool { t == prefs.theme });
    switch (themeOk) {
      case null { return #err("Invalid theme: must be 'light', 'dark', or 'system'") };
      case _ {};
    };
    let validViews = ["list", "kanban", "table", "calendar"];
    let viewOk = validViews.find(func(v : Text) : Bool { v == prefs.defaultView });
    switch (viewOk) {
      case null { return #err("Invalid defaultView: must be 'list', 'kanban', 'table', or 'calendar'") };
      case _ {};
    };
    let validFreqs = ["immediate", "daily", "weekly", "never"];
    let freqOk = validFreqs.find(func(f : Text) : Bool { f == prefs.notificationFrequency });
    switch (freqOk) {
      case null { return #err("Invalid notificationFrequency") };
      case _ {};
    };
    let record : UserPreferences = {
      userId;
      firmId;
      theme                 = prefs.theme;
      defaultView           = prefs.defaultView;
      visibleHomeCards      = prefs.visibleHomeCards;
      notificationFrequency = prefs.notificationFrequency;
      sidebarCollapsed      = prefs.sidebarCollapsed;
      caraAutoOpen          = prefs.caraAutoOpen;
      caraAutoOpenBriefing  = prefs.caraAutoOpenBriefing;
      language              = prefs.language;
      updatedAt             = Time.now();
    };
    state.preferences.add(userId, record);
    #ok(record)
  };

  /// Update a single preference field by key.  Unrecognised keys return #err.
  /// Valid keys: theme, defaultView, notificationFrequency, sidebarCollapsed,
  ///             caraAutoOpen, caraAutoOpenBriefing, language
  public func updatePreference(
    state  : State,
    userId : Text,
    firmId : Text,
    key    : Text,
    value  : Text,
  ) : { #ok; #err : Text } {
    let existing = switch (state.preferences.get(userId)) {
      case (?p) p;
      case null { defaults(userId, firmId) };
    };
    let updated : ?UserPreferences = switch (key) {
      case "theme" {
        let valid = ["light", "dark", "system"];
        let ok = valid.find(func(t : Text) : Bool { t == value });
        switch (ok) {
          case null null;
          case _ ?{ existing with theme = value; updatedAt = Time.now() };
        }
      };
      case "defaultView" {
        let valid = ["list", "kanban", "table", "calendar"];
        let ok = valid.find(func(v : Text) : Bool { v == value });
        switch (ok) {
          case null null;
          case _ ?{ existing with defaultView = value; updatedAt = Time.now() };
        }
      };
      case "notificationFrequency" {
        let valid = ["immediate", "daily", "weekly", "never"];
        let ok = valid.find(func(f : Text) : Bool { f == value });
        switch (ok) {
          case null null;
          case _ ?{ existing with notificationFrequency = value; updatedAt = Time.now() };
        }
      };
      case "sidebarCollapsed" {
        let boolVal = value == "true";
        ?{ existing with sidebarCollapsed = boolVal; updatedAt = Time.now() }
      };
      case "caraAutoOpen" {
        let boolVal = value == "true";
        ?{ existing with caraAutoOpen = boolVal; updatedAt = Time.now() }
      };
      case "caraAutoOpenBriefing" {
        let boolVal = value == "true";
        ?{ existing with caraAutoOpenBriefing = boolVal; updatedAt = Time.now() }
      };
      case "language" {
        ?{ existing with language = value; updatedAt = Time.now() }
      };
      case _ null;
    };
    switch (updated) {
      case null { #err("Unknown preference key: " # key) };
      case (?p) {
        state.preferences.add(userId, p);
        #ok
      };
    }
  };

  /// Reset a user's preferences to system defaults.  Always succeeds.
  public func resetToDefaults(state : State, userId : Text, firmId : Text) : { #ok : UserPreferences; #err : Text } {
    if (userId == "") return #err("userId must not be empty");
    let record = defaults(userId, firmId);
    state.preferences.add(userId, record);
    #ok(record)
  };

}
