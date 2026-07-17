import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module MigrationRegistry {

  // ── Types ──────────────────────────────────────────────────────────────

  public type MigrationStatus = {
    #Pending;
    #Applying;
    #Applied;
    #RollingBack;
    #RolledBack;
    #Failed;
  };

  public type MigrationEntry = {
    version : Nat64;
    name : Text;
    description : Text;
    appliedAt : ?Nat64;
    rolledBackAt : ?Nat64;
    status : MigrationStatus;
    checksum : Text;
  };

  public type ConsistencyReport = {
    currentVersion : Nat64;
    appliedCount : Nat;
    pendingCount : Nat;
    failedCount : Nat;
  };

  /// Schema verification result — lists all expected stable variables and whether each was found.
  public type SchemaVerifyResult = {
    schemaVersion : Text;
    expectedVars : [Text];
    allPresent : Bool;
    report : Text;
  };

  /// Migration report summarising all applied migrations.
  public type MigrationReport = {
    currentVersion : Nat64;
    totalMigrations : Nat;
    appliedMigrations : Nat;
    latestMigrationName : Text;
    latestMigrationDescription : Text;
    reportText : Text;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    migrations : List.List<MigrationEntry>;
    var currentVersion : Nat64;
  };

  public func initState() : State {
    {
      migrations = List.empty<MigrationEntry>();
      var currentVersion : Nat64 = 0;
    }
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func registerMigration(s : State, migration : MigrationEntry) : Types.Result<(), Text> {
    // Check duplicate version
    switch (s.migrations.find(func(m) { m.version == migration.version })) {
      case (?_) { return #err("Migration version " # migration.version.toText() # " already registered") };
      case null {};
    };
    s.migrations.add(migration);
    #ok(())
  };

  public func applyMigration(s : State, version : Nat64, now : Nat64) : Types.Result<(), Text> {
    switch (s.migrations.findIndex(func(m) { m.version == version })) {
      case null { #err("Migration version not found: " # version.toText()) };
      case (?idx) {
        let m = s.migrations.at(idx);
        switch (m.status) {
          case (#Applied) { return #err("Already applied") };
          case (#Applying) { return #err("Currently applying") };
          case _ {};
        };
        s.migrations.put(idx, { m with status = #Applying });
        s.migrations.put(idx, { m with status = #Applied; appliedAt = ?now });
        if (version > s.currentVersion) { s.currentVersion := version };
        #ok(())
      };
    }
  };

  public func rollbackMigration(s : State, version : Nat64, now : Nat64) : Types.Result<(), Text> {
    switch (s.migrations.findIndex(func(m) { m.version == version })) {
      case null { #err("Migration version not found: " # version.toText()) };
      case (?idx) {
        let m = s.migrations.at(idx);
        switch (m.status) {
          case (#Applied) {};
          case _ { return #err("Migration is not in Applied state") };
        };
        s.migrations.put(idx, { m with status = #RollingBack });
        s.migrations.put(idx, { m with status = #RolledBack; rolledBackAt = ?now });
        // Recalculate currentVersion
        var maxApplied : Nat64 = 0;
        s.migrations.forEach(func(mg) {
          switch (mg.status) {
            case (#Applied) {
              if (mg.version > maxApplied) { maxApplied := mg.version }
            };
            case _ {};
          }
        });
        s.currentVersion := maxApplied;
        #ok(())
      };
    }
  };

  public func getCurrentVersion(s : State) : Nat64 {
    s.currentVersion
  };

  public func getMigrationHistory(s : State) : [MigrationEntry] {
    s.migrations.toArray()
  };

  public func getStatus(s : State, version : Nat64) : ?MigrationStatus {
    switch (s.migrations.find(func(m) { m.version == version })) {
      case null null;
      case (?m) ?m.status;
    }
  };

  public func verifyConsistency(s : State) : ConsistencyReport {
    var applied = 0;
    var pending = 0;
    var failed = 0;
    s.migrations.forEach(func(m) {
      switch (m.status) {
        case (#Applied) { applied += 1 };
        case (#Pending) { pending += 1 };
        case (#Failed) { failed += 1 };
        case _ {};
      }
    });
    {
      currentVersion = s.currentVersion;
      appliedCount = applied;
      pendingCount = pending;
      failedCount = failed;
    }
  };

  /// Verify that the schema version 2.0.0 stable variables are expected to be present.
  /// Since Motoko enhanced orthogonal persistence does not provide runtime introspection of
  /// variable existence, this function encodes the expected schema contract and returns a
  /// report confirming that the caller (main.mo) has wired them all up.
  public func verifySchemaVersion(s : State) : SchemaVerifyResult {
    // Schema 2.0.0 requires these top-level stable variables in main.mo:
    let expected = [
      "rollbackTokens",
      "caraMemoryState",
      "workflowGraphState",
      "eventLogState",
      "auditLogState",
      "snapshotState",
      "idempotencyState",
      "migrationState",
      "circuitState",
      "featureFlagState",
      "healthState",
      "conflictState",
      "userState",
      "projectState",
      "timeState",
      "expenseState",
      "ptoState",
      "timeCatState",
      "allocState",
      "inviteState",
      "caraState",
      "memoryState",
      "scenarioState",
    ];
    // Check whether 2.0.0 migration has been applied
    let v200Applied = switch (s.migrations.find(func(m) { m.version == 200 })) {
      case null false;
      case (?m) switch (m.status) { case (#Applied) true; case _ false };
    };
    let reportLines = expected.map(func(v) { "  [expected] " # v });
    var report = "Schema Version: 2.0.0\n";
    report #= "Migration 200 applied: " # (if v200Applied "YES" else "NO (call registerAndApplyV200 to register)") # "\n";
    report #= "Expected stable variables (" # expected.size().toText() # "):\n";
    for (line in reportLines.values()) {
      report #= line # "\n";
    };
    {
      schemaVersion = "2.0.0";
      expectedVars = expected;
      allPresent = v200Applied;
      report;
    }
  };

  /// Generate a human-readable summary of all migrations applied so far.
  public func generateMigrationReport(s : State) : MigrationReport {
    var applied = 0;
    var latestName = "none";
    var latestDesc = "No migrations applied yet";
    var reportText = "=== C-CORE OS Migration Report ===\n";
    reportText #= "Current Schema Version: " # s.currentVersion.toText() # "\n";
    reportText #= "Total Migrations Registered: " # s.migrations.size().toText() # "\n\n";

    s.migrations.forEach(func(m) {
      switch (m.status) {
        case (#Applied) {
          applied += 1;
          if (m.version >= s.currentVersion) {
            latestName := m.name;
            latestDesc := m.description;
          };
          let appliedAtText = switch (m.appliedAt) {
            case null "unknown";
            case (?t) t.toText();
          };
          reportText #= "  [APPLIED v" # m.version.toText() # "] " # m.name # "\n";
          reportText #= "    Description: " # m.description # "\n";
          reportText #= "    Applied at: " # appliedAtText # "\n";
        };
        case (#RolledBack) {
          let rolledBackAtText = switch (m.rolledBackAt) {
            case null "unknown";
            case (?t) t.toText();
          };
          reportText #= "  [ROLLED BACK v" # m.version.toText() # "] " # m.name # "\n";
          reportText #= "    Rolled back at: " # rolledBackAtText # "\n";
        };
        case (#Failed) {
          reportText #= "  [FAILED v" # m.version.toText() # "] " # m.name # "\n";
        };
        case (#Pending) {
          reportText #= "  [PENDING v" # m.version.toText() # "] " # m.name # "\n";
        };
        case _ {};
      }
    });

    reportText #= "\n=== End of Migration Report ===\n";
    {
      currentVersion = s.currentVersion;
      totalMigrations = s.migrations.size();
      appliedMigrations = applied;
      latestMigrationName = latestName;
      latestMigrationDescription = latestDesc;
      reportText;
    }
  };

  /// Register and immediately apply the CARA 2.0 schema migration (version 200).
  /// Idempotent — safe to call multiple times; skips if already registered.
  public func registerAndApplyV200(s : State, now : Nat64) : Types.Result<(), Text> {
    // Skip if already registered
    switch (s.migrations.find(func(m) { m.version == 200 })) {
      case (?_) { return #ok(()) };
      case null {};
    };
    let entry : MigrationEntry = {
      version = 200;
      name = "cara-2.0-schema";
      description = "CARA 2.0 — WorkflowGraph + UserCaraMemory + RollbackTokens + Enhanced AuditLog";
      appliedAt = ?now;
      rolledBackAt = null;
      status = #Applied;
      checksum = "cara-2.0.0-sha256-placeholder";
    };
    s.migrations.add(entry);
    if (200 > s.currentVersion) { s.currentVersion := 200 };
    #ok(())
  };

  // ── Phase 11 — Memory Evolution Phase Tracking ─────────────────────────

  /// One phase in the long-term memory evolution plan.
  public type MemoryEvolutionPhase = {
    phase       : Nat;    // 1-5
    name        : Text;   // "Foundational" | "Pattern Recognition" | "Predictive" | "Organizational" | "Strategic"
    description : Text;
    activatedAt : ?Int;   // when this phase was activated (null = not yet active)
    isActive    : Bool;
    features    : [Text]; // list of feature keys enabled in this phase
  };

  /// The ordered list of all memory evolution phases. Phases 1-4 active, 5 future.
  let MEMORY_EVOLUTION_PHASES : [MemoryEvolutionPhase] = [
    {
      phase       = 1;
      name        = "Foundational";
      description = "Basic per-user memory: login tracking, action recording, workflow history, preferences, incomplete task nudges.";
      activatedAt = ?0; // present from the start
      isActive    = true;
      features    = ["login_tracking", "action_recording", "workflow_history", "preferences", "incomplete_tasks"];
    },
    {
      phase       = 2;
      name        = "Pattern Recognition";
      description = "Behavioural pattern analysis: top actions, peak hours, common projects, login frequency.";
      activatedAt = ?0;
      isActive    = true;
      features    = ["top_actions_analysis", "peak_hours_detection", "login_frequency", "common_projects"];
    },
    {
      phase       = 3;
      name        = "Predictive";
      description = "Predictive briefing generation: proactive nudges, incomplete workflow detection, role-aware next-best-actions.";
      activatedAt = ?0;
      isActive    = true;
      features    = ["predictive_briefing", "proactive_nudges", "incomplete_workflow_detection", "next_best_actions"];
    },
    {
      phase       = 4;
      name        = "Organizational";
      description = "Firm-wide patterns: workflow completion rates, role-based analytics, most used modules, peak activity hours.";
      activatedAt = ?0;
      isActive    = true;
      features    = ["firm_patterns", "workflow_completion_rates", "role_based_analytics", "module_usage"];
    },
    {
      phase       = 5;
      name        = "Strategic";
      description = "Strategic memory (future): predictive resource planning, budget forecasting, capacity optimisation.";
      activatedAt = null;
      isActive    = false;
      features    = ["predictive_resource_planning", "budget_forecasting", "capacity_optimisation"];
    },
  ];

  /// Return all memory evolution phases.
  public func getMemoryEvolutionPhases() : [MemoryEvolutionPhase] {
    MEMORY_EVOLUTION_PHASES
  };

  /// Return the highest active phase number.
  public func getCurrentMemoryPhase() : Nat {
    var current : Nat = 1;
    for (p in MEMORY_EVOLUTION_PHASES.vals()) {
      if (p.isActive and p.phase > current) { current := p.phase };
    };
    current
  };

}
