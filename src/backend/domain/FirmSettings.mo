import Map  "mo:core/Map";
import Text "mo:core/Text";
import Time "mo:core/Time";

/// FirmSettings — canister-persisted firm-wide configuration.
///
/// Only Admin role may mutate firm settings (enforced at the main.mo boundary).
/// Nothing is ever deleted — settings are always updated in place.
module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type ApprovalChain = {
    expenseThreshold      : Nat;   // expenses over this amount require Principal sign-off
    requireReceiptAbove   : Nat;   // expenses over this amount require a receipt attachment
    ptoApprovalRole       : Text;  // "manager" | "hr" | "principal"
  };

  public type FirmSettings = {
    firmId                  : Text;
    firmName                : Text;
    industry                : Text;
    timezone                : Text;
    currency                : Text;         // "USD" default
    fiscalYearStart         : Text;         // "01-01" default (MM-DD)
    enabledModules          : [Text];       // list of module IDs that are active
    caraMemoryEnabled       : Bool;
    auditLogRetentionDays   : Nat;          // 365 default
    approvalChain           : ApprovalChain;
    supportEmail            : Text;         // "dataddgroup@gmail.com"
    updatedAt               : Int;          // nanosecond timestamp
    updatedBy               : Text;         // userId of last updater
  };

  public type State = {
    settings : Map.Map<Text, FirmSettings>;
  };

  // ── Defaults ───────────────────────────────────────────────────────────

  let DEFAULT_MODULES : [Text] = [
    "time-tracking",
    "expenses",
    "pto",
    "projects",
    "resource-planning",
    "hr",
    "analytics",
    "cara",
    "team-collab",
    "scenarios",
  ];

  func defaults(firmId : Text, firmName : Text, industry : Text) : FirmSettings {
    {
      firmId;
      firmName;
      industry;
      timezone              = "America/New_York";
      currency              = "USD";
      fiscalYearStart       = "01-01";
      enabledModules        = DEFAULT_MODULES;
      caraMemoryEnabled     = true;
      auditLogRetentionDays = 365;
      approvalChain         = {
        expenseThreshold    = 500;
        requireReceiptAbove = 25;
        ptoApprovalRole     = "manager";
      };
      supportEmail          = "dataddgroup@gmail.com";
      updatedAt             = Time.now();
      updatedBy             = "system";
    }
  };

  // ── State Init ─────────────────────────────────────────────────────────

  public func initState() : State {
    { settings = Map.empty<Text, FirmSettings>() }
  };

  // ── Core API ───────────────────────────────────────────────────────────

  /// Get settings for a firm.  Returns null if the firm has not been initialised yet.
  public func getFirmSettings(state : State, firmId : Text) : ?FirmSettings {
    state.settings.get(firmId)
  };

  /// Initialise settings for a new firm.  Idempotent — safe to call multiple times;
  /// if settings already exist they are returned unchanged.
  public func initFirmSettings(
    state    : State,
    firmId   : Text,
    firmName : Text,
    industry : Text,
  ) : { #ok : FirmSettings; #err : Text } {
    if (firmId == "") return #err("firmId must not be empty");
    switch (state.settings.get(firmId)) {
      case (?existing) { #ok(existing) };  // already initialised — return as-is
      case null {
        let record = defaults(firmId, firmName, industry);
        state.settings.add(firmId, record);
        #ok(record)
      };
    }
  };

  /// Full update of firm settings.  Admin-only — caller MUST check role before calling.
  public func updateFirmSettings(
    state     : State,
    firmId    : Text,
    updatedBy : Text,
    incoming  : {
      firmName              : Text;
      industry              : Text;
      timezone              : Text;
      currency              : Text;
      fiscalYearStart       : Text;
      enabledModules        : [Text];
      caraMemoryEnabled     : Bool;
      auditLogRetentionDays : Nat;
      approvalChain         : ApprovalChain;
    },
  ) : { #ok : FirmSettings; #err : Text } {
    if (firmId == "")    return #err("firmId must not be empty");
    if (updatedBy == "") return #err("updatedBy must not be empty");
    // Validate approval chain role
    let validRoles = ["manager", "hr", "principal"];
    let roleOk = validRoles.find(func(r : Text) : Bool { r == incoming.approvalChain.ptoApprovalRole });
    switch (roleOk) {
      case null { return #err("Invalid ptoApprovalRole: must be 'manager', 'hr', or 'principal'") };
      case _ {};
    };
    let base = switch (state.settings.get(firmId)) {
      case (?s) s;
      case null { defaults(firmId, incoming.firmName, incoming.industry) };
    };
    let updated : FirmSettings = {
      base with
      firmName              = incoming.firmName;
      industry              = incoming.industry;
      timezone              = incoming.timezone;
      currency              = incoming.currency;
      fiscalYearStart       = incoming.fiscalYearStart;
      enabledModules        = incoming.enabledModules;
      caraMemoryEnabled     = incoming.caraMemoryEnabled;
      auditLogRetentionDays = incoming.auditLogRetentionDays;
      approvalChain         = incoming.approvalChain;
      updatedAt             = Time.now();
      updatedBy;
    };
    state.settings.add(firmId, updated);
    #ok(updated)
  };

  /// Get the list of currently-enabled module IDs for a firm.
  /// Returns default module list if no settings record exists.
  public func getEnabledModules(state : State, firmId : Text) : [Text] {
    switch (state.settings.get(firmId)) {
      case (?s) s.enabledModules;
      case null DEFAULT_MODULES;
    }
  };

  /// Toggle a single module on or off.  Admin-only — caller MUST check role before calling.
  public func toggleModule(
    state     : State,
    firmId    : Text,
    moduleId  : Text,
    enabled   : Bool,
    updatedBy : Text,
  ) : { #ok; #err : Text } {
    if (firmId == "")   return #err("firmId must not be empty");
    if (moduleId == "") return #err("moduleId must not be empty");
    let existing = switch (state.settings.get(firmId)) {
      case (?s) s;
      case null { defaults(firmId, "", "") };
    };
    let newModules : [Text] = if (enabled) {
      // Add if not already present
      let alreadyIn = existing.enabledModules.find(func(m : Text) : Bool { m == moduleId });
      switch (alreadyIn) {
        case (?_) existing.enabledModules;
        case null {
          existing.enabledModules.concat([moduleId])
        };
      }
    } else {
      // Remove if present
      existing.enabledModules.filter(func(m : Text) : Bool { m != moduleId })
    };
    let updated : FirmSettings = {
      existing with
      enabledModules = newModules;
      updatedAt      = Time.now();
      updatedBy;
    };
    state.settings.add(firmId, updated);
    #ok
  };

}
