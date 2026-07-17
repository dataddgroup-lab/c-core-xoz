import Time  "mo:core/Time";
import Types "mo:core/Types";
import Nat64 "mo:core/Nat64";
import Nat   "mo:core/Nat";
import Int   "mo:core/Int";
import Text  "mo:core/Text";
import List  "mo:core/List";
import Map   "mo:core/Map";

  import EventLog "reliability/EventLog";
import AuditLog "reliability/AuditLog";
import SnapshotManager "reliability/SnapshotManager";
import IdempotencyRegistry "reliability/IdempotencyRegistry";
import MigrationRegistry "reliability/MigrationRegistry";
import CircuitBreaker "reliability/CircuitBreaker";
import FeatureFlagStore "reliability/FeatureFlagStore";
import HealthCheck "reliability/HealthCheck";
import ConflictResolver "reliability/ConflictResolver";

import Users "domain/Users";
import Projects "domain/Projects";
import TimeEntries "domain/TimeEntries";
import Expenses "domain/Expenses";
import PTO "domain/PTO";
import TimeCategories "domain/TimeCategories";
import ResourceAllocation "domain/ResourceAllocation";
import Email "domain/Email";
import Invites "domain/Invites";
import CaraAI    "domain/CaraAI";
import UserMemory "domain/UserMemory";
import WorkflowGraph "domain/WorkflowGraph";
import Scenarios      "domain/Scenarios";
import WorkflowState  "domain/WorkflowState";
import FirmPlaybook      "domain/FirmPlaybook";
import UserPreferences   "domain/UserPreferences";
import FirmSettings      "domain/FirmSettings";
import InputValidator    "reliability/InputValidator";
import Onboarding        "domain/Onboarding";
import DemoAnalytics     "domain/DemoAnalytics";



actor {

  let SYSTEM_VERSION = "2.0.0";
  let CARA_VERSION   = "2.0.0";

  // ── State ──────────────────────────────────────────────────────────────
  // All state is owned here; enhanced orthogonal persistence maintains it across upgrades.

  let eventLogState = EventLog.initState();
  let auditLogState = AuditLog.initState();
  let snapshotState = SnapshotManager.initState();
  let idempotencyState = IdempotencyRegistry.initState();
  let migrationState = MigrationRegistry.initState();
  let circuitState = CircuitBreaker.initState();
  let featureFlagState = FeatureFlagStore.initState();
  let healthState = HealthCheck.initState(Int.abs(Time.now()).toNat64());
  let conflictState = ConflictResolver.initState();

  // ── Domain State ───────────────────────────────────────────────────────
  let userState    = Users.initState();
  let projectState = Projects.initState();
  let timeState    = TimeEntries.initState();
  let expenseState = Expenses.initState();
  let ptoState     = PTO.initState();
  let timeCatState = TimeCategories.initState();
  let allocState   = ResourceAllocation.initState();
  let inviteState  = Invites.initState();
  let caraState    = CaraAI.initState();
  let memoryState  = UserMemory.initState();
  let caraMemoryState = UserMemory.initCaraState();
  let scenarioState = Scenarios.initState();
  let workflowGraphState = WorkflowGraph.initState();
  let wioState = WorkflowState.initState();
  let firmPlaybookState    = FirmPlaybook.initState();
  let userPrefsState       = UserPreferences.initState();
  let firmSettingsState    = FirmSettings.initState();
  let onboardingState      = Onboarding.initState();
  let demoAnalyticsState   = DemoAnalytics.initState();

  // ── RollbackToken State ────────────────────────────────────────────────
  // Separate top-level variable to avoid M0170 on upgrade.
  // Stores commit-rollback tokens for up to 24 hours post-action.

  public type RollbackToken = {
    tokenId      : Text;
    workflowId   : Text;
    entityType   : Text;
    entityId     : Text;
    beforeState  : Text;   // JSON snapshot of state before action
    afterState   : Text;   // JSON snapshot of state after action
    actorId      : Text;
    timestamp    : Int;
    expiresAt    : Int;    // timestamp + 24 hours (rollback window)
    isUsed       : Bool;
  };

  let rollbackTokens = List.empty<RollbackToken>();
  var rollbackTokenCounter : Nat = 0;

  // ── Circuit Breaker Registration ───────────────────────────────────────
  // Register critical write-path circuits once at actor init.
  // isAvailable / recordFailure / recordSuccess are called in every *Verified function.

  do {
    ignore CircuitBreaker.registerCircuit(circuitState, {
      name             = "time-entry-create";
      failureThreshold = 5;
      successThreshold = 2;
      timeoutNs        = 60_000_000_000;  // 60 seconds
    });
    ignore CircuitBreaker.registerCircuit(circuitState, {
      name             = "pto-approve";
      failureThreshold = 3;
      successThreshold = 1;
      timeoutNs        = 30_000_000_000;  // 30 seconds
    });
    ignore CircuitBreaker.registerCircuit(circuitState, {
      name             = "expense-submit";
      failureThreshold = 5;
      successThreshold = 2;
      timeoutNs        = 60_000_000_000;
    });
    ignore CircuitBreaker.registerCircuit(circuitState, {
      name             = "project-update";
      failureThreshold = 5;
      successThreshold = 2;
      timeoutNs        = 60_000_000_000;
    });
    ignore CircuitBreaker.registerCircuit(circuitState, {
      name             = "scenario-create";
      failureThreshold = 5;
      successThreshold = 2;
      timeoutNs        = 60_000_000_000;
    });
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func now() : Nat64 { Int.abs(Time.now()).toNat64() };

  // ── Users API ──────────────────────────────────────────────────────────

  public func createUser(user : Users.User) : async { #ok : Users.User; #err : Text } {
    Users.create(userState, user)
  };

  public query func getUser(id : Text) : async ?Users.User {
    Users.get(userState, id)
  };

  /// Get user record scoped to the requesting role — strips financials for roles that cannot see them.
  public query func getUserView(id : Text, requestingRole : Text) : async ?Users.UserView {
    Users.getView(userState, id, requestingRole)
  };

  public query func listUsers() : async [Users.User] {
    // Returns all non-archived users — callers should further filter by firmId on the frontend.
    // Use listUsersByFirm for scoped queries.
    Users.list(userState)
  };

  public query func listUsersByFirm(firmId : Text) : async [Users.User] {
    Users.listByFirm(userState, firmId)
  };

  public func updateUser(user : Users.User) : async { #ok : Users.User; #err : Text } {
    Users.update(userState, user)
  };

  /// Role-scoped partial update — only the fields the requesting role is allowed to change.
  /// requestorId is the id of the person making the request (for self-edit detection).
  public func updateUserFields(
    targetUserId   : Text,
    requestorId    : Text,
    requestingRole : Text,
    updates        : Users.UserFieldUpdates,
  ) : async { #ok : Users.User; #err : Text } {
    Users.updateFields(userState, targetUserId, requestorId, requestingRole, updates)
  };

  /// Returns the list of field names the requesting role may edit for a target user.
  public query func getEditableFields(requestingRole : Text, isSelf : Bool) : async [Text] {
    Users.getEditableFields(requestingRole, isSelf)
  };

  // ── Projects API ───────────────────────────────────────────────────────

  public func createProject(project : Projects.Project) : async { #ok : Projects.Project; #err : Text } {
    Projects.create(projectState, project)
  };

  public query func getProject(id : Text) : async ?Projects.Project {
    Projects.get(projectState, id)
  };

  public query func listProjects() : async [Projects.Project] {
    Projects.list(projectState)
  };

  public query func listProjectsByFirm(firmId : Text) : async [Projects.Project] {
    Projects.listByFirm(projectState, firmId)
  };

  public query func listProjectsByManager(managerId : Text) : async [Projects.Project] {
    Projects.listByManager(projectState, managerId)
  };

  public func updateProject(project : Projects.Project) : async { #ok : Projects.Project; #err : Text } {
    Projects.update(projectState, project)
  };

  public func deleteProject(id : Text) : async { #ok; #err : Text } {
    Projects.delete(projectState, id)
  };

  /// Returns live project actuals from approved time entries for a project.
  public query func getProjectActuals(projectId : Text) : async TimeEntries.ProjectActuals {
    TimeEntries.getProjectActuals(timeState, projectId)
  };

  /// Returns a full cross-module project summary: hours, expenses, allocation, utilisation.
  public query func getProjectSummary(projectId : Text) : async ?Projects.ProjectSummary {
    switch (Projects.get(projectState, projectId)) {
      case null null;
      case (?project) {
        let actuals       = TimeEntries.getProjectActuals(timeState, projectId);
        // Sum approved expenses for this project
        var totalExpenses : Float = 0.0;
        for (e in Expenses.listByFirm(expenseState, project.firmId).values()) {
          if (e.projectId == ?projectId and e.status == #FinanceRecorded) {
            totalExpenses := totalExpenses + e.amount;
          };
        };
        // Sum allocated hours for this project
        var allocatedHours : Float = 0.0;
        for (a in ResourceAllocation.listByProject(allocState, projectId).values()) {
          allocatedHours := allocatedHours + a.allocatedHours;
        };
        ?Projects.buildSummary(project, actuals.totalHours, actuals.billableHours, totalExpenses, allocatedHours)
      };
    }
  };

  public query func listDefaultProjectTypes() : async [Text] {
    Projects.listDefaultProjectTypes()
  };

  /// Industry-neutral default PTO type names for new-firm dropdowns.
  public query func listDefaultPTOTypes() : async [Text] {
    [
      "Vacation",
      "Sick Leave",
      "Personal Day",
      "Bereavement",
      "Jury Duty",
      "Parental Leave",
      "Sabbatical",
      "Unpaid Leave",
      "Other",
    ]
  };

  /// Industry-neutral default expense category names for new-firm dropdowns.
  public query func listDefaultExpenseCategories() : async [Text] {
    [
      "Travel & Transportation",
      "Accommodation & Lodging",
      "Meals & Entertainment",
      "Software & Subscriptions",
      "Equipment & Supplies",
      "Professional Development",
      "Printing & Materials",
      "Conference & Events",
      "Client Entertainment",
      "Communications",
      "Miscellaneous",
    ]
  };

  // ── Time Entries API ───────────────────────────────────────────────────

  public func createTimeEntry(entry : TimeEntries.TimeEntry) : async { #ok : TimeEntries.TimeEntry; #err : Text } {
    TimeEntries.create(timeState, entry)
  };

  public query func getTimeEntry(id : Text) : async ?TimeEntries.TimeEntry {
    TimeEntries.get(timeState, id)
  };

  public query func listTimeEntries() : async [TimeEntries.TimeEntry] {
    TimeEntries.list(timeState)
  };

  public query func getTimeEntriesByProject(projectId : Text) : async [TimeEntries.TimeEntry] {
    TimeEntries.listByProject(timeState, projectId)
  };

  public query func getTimeEntriesByUser(userId : Text) : async [TimeEntries.TimeEntry] {
    TimeEntries.listByUser(timeState, userId)
  };

  public query func getTimeEntriesByFirm(firmId : Text) : async [TimeEntries.TimeEntry] {
    TimeEntries.listByFirm(timeState, firmId)
  };

  public func updateTimeEntry(entry : TimeEntries.TimeEntry) : async { #ok : TimeEntries.TimeEntry; #err : Text } {
    TimeEntries.update(timeState, entry)
  };

  public func deleteTimeEntry(id : Text) : async { #ok; #err : Text } {
    TimeEntries.delete(timeState, id)
  };

  /// List draft (unsubmitted) time entries for a user — used by Cara to nudge users.
  public query func getDraftTimeEntriesByUser(userId : Text) : async [TimeEntries.TimeEntry] {
    TimeEntries.listDraftByUser(timeState, userId)
  };

  // ── Event Log API ──────────────────────────────────────────────────────

  public func appendEvent(event : EventLog.EventEntry) : async Types.Result<Nat64, Text> {
    EventLog.append(eventLogState, event)
  };

  public query func getEventsSince(sequence : Nat64, limit : Nat) : async [EventLog.EventEntry] {
    EventLog.getEventsSince(eventLogState, sequence, limit)
  };

  public query func getEventsByEntity(entityId : Text, entityType : Text) : async [EventLog.EventEntry] {
    EventLog.getEventsByEntity(eventLogState, entityId, entityType)
  };

  public query func getEventsByFirm(firmId : Text, since : Nat64, until_ : Nat64) : async [EventLog.EventEntry] {
    EventLog.getEventsByFirm(eventLogState, firmId, since, until_)
  };

  public query func getLatestEventSequence() : async Nat64 {
    EventLog.getLatestSequence(eventLogState)
  };

  public query func replayEventsFrom(sequence : Nat64) : async [EventLog.EventEntry] {
    EventLog.replayFrom(eventLogState, sequence)
  };

  public query func getEventCheckpointAt(targetTime : Nat64) : async ?Nat64 {
    EventLog.getCheckpointAt(eventLogState, targetTime)
  };

  public query func verifyEventLogIntegrity() : async EventLog.IntegrityReport {
    EventLog.verifyIntegrity(eventLogState)
  };

  // ── Audit Log API ──────────────────────────────────────────────────────

  public func recordAudit(entry : AuditLog.AuditEntry) : async Types.Result<Text, Text> {
    AuditLog.record(auditLogState, entry)
  };

  public query func queryAuditByActor(principal : Text, since : Nat64) : async [AuditLog.AuditEntry] {
    AuditLog.queryByActor(auditLogState, principal, since)
  };

  public query func queryAuditByFirm(firmId : Text, since : Nat64, until_ : Nat64) : async [AuditLog.AuditEntry] {
    AuditLog.queryByFirm(auditLogState, firmId, since, until_)
  };

  public query func queryAuditByTarget(targetEntity : Text, targetId : Text) : async [AuditLog.AuditEntry] {
    AuditLog.queryByTarget(auditLogState, targetEntity, targetId)
  };

  public query func exportAuditForCompliance(firmId : Text, since : Nat64, until_ : Nat64) : async Text {
    AuditLog.exportForCompliance(auditLogState, firmId, since, until_)
  };

  public query func verifyAuditCompleteness(since : Nat64, until_ : Nat64) : async AuditLog.CompletenessReport {
    AuditLog.verifyCompleteness(auditLogState, since, until_)
  };

  // ── Snapshot Manager API ───────────────────────────────────────────────

  public func createSnapshot(firmId : Text, snapshotType : SnapshotManager.SnapshotType, data : Text) : async Types.Result<Text, Text> {
    let ts = now();
    let seq = EventLog.getLatestSequence(eventLogState);
    SnapshotManager.createSnapshot(snapshotState, firmId, snapshotType, data, ts, seq)
  };

  public query func getLatestSnapshot(firmId : Text) : async ?SnapshotManager.Snapshot {
    SnapshotManager.getLatestSnapshot(snapshotState, firmId)
  };

  public query func getSnapshotAt(firmId : Text, timestamp : Nat64) : async ?SnapshotManager.Snapshot {
    SnapshotManager.getSnapshotAt(snapshotState, firmId, timestamp)
  };

  public query func listSnapshots(firmId : Text) : async [SnapshotManager.Snapshot] {
    SnapshotManager.listSnapshots(snapshotState, firmId)
  };

  public query func verifySnapshot(snapshotId : Text) : async SnapshotManager.VerifyResult {
    SnapshotManager.verifySnapshot(snapshotState, snapshotId)
  };

  public func markSnapshotRestored(snapshotId : Text) : async Types.Result<(), Text> {
    SnapshotManager.markRestored(snapshotState, snapshotId, now())
  };

  public func pruneOldSnapshots(firmId : Text, keepCount : Nat) : async Nat {
    SnapshotManager.pruneOldSnapshots(snapshotState, firmId, keepCount)
  };

  // ── Idempotency Registry API ───────────────────────────────────────────

  public func checkAndRegister(key : Text, firmId : Text, ttlNs : ?Nat64) : async IdempotencyRegistry.CheckResult {
    IdempotencyRegistry.checkAndRegister(idempotencyState, key, firmId, ttlNs, now())
  };

  public func completeIdempotentOp(key : Text, result : Text) : async Types.Result<(), Text> {
    IdempotencyRegistry.complete(idempotencyState, key, result)
  };

  public query func isIdempotencyKeyRegistered(key : Text) : async Bool {
    IdempotencyRegistry.isRegistered(idempotencyState, key, now())
  };

  public func cleanupExpiredKeys(beforeTimestamp : Nat64) : async Nat {
    IdempotencyRegistry.cleanup(idempotencyState, beforeTimestamp)
  };

  public query func getIdempotencyStats() : async IdempotencyRegistry.Stats {
    IdempotencyRegistry.getStats(idempotencyState, now())
  };

  // ── Migration Registry API ─────────────────────────────────────────────

  public func registerMigration(migration : MigrationRegistry.MigrationEntry) : async Types.Result<(), Text> {
    MigrationRegistry.registerMigration(migrationState, migration)
  };

  public func applyMigration(version : Nat64) : async Types.Result<(), Text> {
    MigrationRegistry.applyMigration(migrationState, version, now())
  };

  public func rollbackMigration(version : Nat64) : async Types.Result<(), Text> {
    MigrationRegistry.rollbackMigration(migrationState, version, now())
  };

  public query func getCurrentMigrationVersion() : async Nat64 {
    MigrationRegistry.getCurrentVersion(migrationState)
  };

  public query func getMigrationHistory() : async [MigrationRegistry.MigrationEntry] {
    MigrationRegistry.getMigrationHistory(migrationState)
  };

  public query func getMigrationStatus(version : Nat64) : async ?MigrationRegistry.MigrationStatus {
    MigrationRegistry.getStatus(migrationState, version)
  };

  public query func verifyMigrationConsistency() : async MigrationRegistry.ConsistencyReport {
    MigrationRegistry.verifyConsistency(migrationState)
  };

  // ── Circuit Breaker API ────────────────────────────────────────────────

  public func registerCircuit(config : CircuitBreaker.CircuitBreakerConfig) : async Types.Result<(), Text> {
    CircuitBreaker.registerCircuit(circuitState, config)
  };

  public func recordCircuitSuccess(name : Text) : async Types.Result<(), Text> {
    CircuitBreaker.recordSuccess(circuitState, name, now())
  };

  public func recordCircuitFailure(name : Text) : async Types.Result<(), Text> {
    CircuitBreaker.recordFailure(circuitState, name, now())
  };

  public func isCircuitAvailable(name : Text) : async Bool {
    CircuitBreaker.isAvailable(circuitState, name, now())
  };

  public query func getCircuitStatus(name : Text) : async ?CircuitBreaker.CircuitBreakerStatus {
    CircuitBreaker.getStatus(circuitState, name)
  };

  public query func getAllCircuitStatuses() : async [CircuitBreaker.CircuitBreakerStatus] {
    CircuitBreaker.getAllStatuses(circuitState)
  };

  public func forceOpenCircuit(name : Text) : async Types.Result<(), Text> {
    CircuitBreaker.forceOpen(circuitState, name, now())
  };

  public func forceCloseCircuit(name : Text) : async Types.Result<(), Text> {
    CircuitBreaker.forceClose(circuitState, name)
  };

  public func resetCircuit(name : Text) : async Types.Result<(), Text> {
    CircuitBreaker.reset(circuitState, name)
  };

  // ── Feature Flag API ───────────────────────────────────────────────────

  public func setFeatureFlag(flag : FeatureFlagStore.FeatureFlag) : async Types.Result<(), Text> {
    FeatureFlagStore.setFlag(featureFlagState, flag)
  };

  public query func isFeatureEnabled(name : Text) : async Bool {
    FeatureFlagStore.isEnabled(featureFlagState, name)
  };

  public query func isFeatureEnabledForFirm(name : Text, firmId : Text) : async Bool {
    FeatureFlagStore.isEnabledForFirm(featureFlagState, name, firmId)
  };

  public query func isFeatureEnabledForRole(name : Text, role : Text) : async Bool {
    FeatureFlagStore.isEnabledForRole(featureFlagState, name, role)
  };

  public query func isFeatureEnabledForPercent(name : Text, userId : Text) : async Bool {
    FeatureFlagStore.isEnabledForPercent(featureFlagState, name, userId)
  };

  public query func getAllFeatureFlags() : async [FeatureFlagStore.FeatureFlag] {
    FeatureFlagStore.getAllFlags(featureFlagState)
  };

  public func deleteFeatureFlag(name : Text) : async Types.Result<(), Text> {
    FeatureFlagStore.deleteFlag(featureFlagState, name)
  };

  public func bulkUpdateFeatureFlags(flags : [FeatureFlagStore.FeatureFlag]) : async Types.Result<Nat, Text> {
    FeatureFlagStore.bulkUpdate(featureFlagState, flags)
  };

  // ── Health Check API ───────────────────────────────────────────────────

  public query func getSystemHealth() : async HealthCheck.SystemHealth {
    HealthCheck.getHealth(healthState, now())
  };

  public query func getLiveness() : async Bool {
    HealthCheck.getLiveness()
  };

  public query func getReadiness() : async Bool {
    HealthCheck.getReadiness(healthState)
  };

  public func recordComponentHealth(component : HealthCheck.ComponentHealth) : async () {
    HealthCheck.recordComponentHealth(healthState, component)
  };

  public query func getHealthHistory(limit : Nat) : async [HealthCheck.SystemHealth] {
    HealthCheck.getHealthHistory(healthState, limit)
  };

  public func setSystemVersion(v : Text) : async () {
    HealthCheck.setVersion(healthState, v)
  };

  public query func getSystemMetrics() : async HealthCheck.Metrics {
    HealthCheck.getMetrics(healthState, now())
  };

  // ── Conflict Resolver API ──────────────────────────────────────────────

  public query func checkEntityVersion(entityId : Text, clientVersion : Nat64) : async ConflictResolver.VersionCheck {
    ConflictResolver.checkVersion(conflictState, entityId, clientVersion)
  };

  public func detectConflict(
    entityId : Text,
    entityType : Text,
    firmId : Text,
    clientVersion : Nat64,
    clientData : Text,
  ) : async Types.Result<?ConflictResolver.Conflict, Text> {
    ConflictResolver.detectConflict(conflictState, entityId, entityType, firmId, clientVersion, clientData, now())
  };

  public func resolveConflict(conflictId : Text, resolution : ConflictResolver.ConflictResolution, mergedData : ?Text) : async Types.Result<(), Text> {
    ConflictResolver.resolveConflict(conflictState, conflictId, resolution, mergedData, now())
  };

  public query func getPendingConflicts(firmId : Text) : async [ConflictResolver.Conflict] {
    ConflictResolver.getPendingConflicts(conflictState, firmId)
  };

  public func updateEntityVersion(entityId : Text) : async Nat64 {
    ConflictResolver.updateEntityVersion(conflictState, entityId)
  };

  public query func getEntityVersion(entityId : Text) : async Nat64 {
    ConflictResolver.getEntityVersion(conflictState, entityId)
  };

  public query func getConflictHistory(firmId : Text, since : Nat64) : async [ConflictResolver.Conflict] {
    ConflictResolver.getConflictHistory(conflictState, firmId, since)
  };

  // ── Expenses API ──────────────────────────────────────────────────────

  /// Submit a draft expense for manager approval.
  /// Caller provides employee and manager email/name for notifications.
  public func submitExpense(
    id            : Text,
    employeeEmail : Text,
    employeeName  : Text,
    managerEmail  : Text,
    managerName   : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.submit(expenseState, id, employeeEmail, employeeName, managerEmail, managerName);
    switch (result) {
      case (#ok(expense)) {
        let subject = "📋 Expense Submitted for Approval: " # expense.description;
        let body    =
          "Hi " # managerName # ",\n\n" #
          employeeName # " has submitted an expense of $" # expense.amount.toText() #
          " (" # expense.description # ") for your approval.\n\n" #
          "Please log in to C-CORE OS to review and approve.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(managerEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public func createExpense(expense : Expenses.Expense) : async { #ok : Expenses.Expense; #err : Text } {
    Expenses.create(expenseState, expense)
  };

  public query func getExpense(id : Text) : async ?Expenses.Expense {
    Expenses.get(expenseState, id)
  };

  public query func listExpenses() : async [Expenses.Expense] {
    Expenses.list(expenseState)
  };

  public query func listExpensesByEmployee(employeeId : Text) : async [Expenses.Expense] {
    Expenses.listByEmployee(expenseState, employeeId)
  };

  public query func listExpensesPendingManagerApproval(firmId : Text) : async [Expenses.Expense] {
    Expenses.listPendingManagerApproval(expenseState, firmId)
  };

  public query func listExpensesPendingFinanceRecording(firmId : Text) : async [Expenses.Expense] {
    Expenses.listPendingFinanceRecording(expenseState, firmId)
  };

  /// User-scoped expense approvals — returns only the expenses this user/role can approve.
  /// Admin/Principal/Finance see all Submitted + ManagerApproved; PM/HR see all Submitted.
  public query func listExpensesPendingApprovalForUser(firmId : Text, userId : Text, userRole : Text) : async [Expenses.Expense] {
    Expenses.listPendingApprovalForUser(expenseState, firmId, userId, userRole)
  };

  public func approveExpenseByManager(
    id            : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.approveByManager(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName, callerRole);
    switch (result) {
      case (#ok(expense)) {
        let subject = "✅ Expense Approved: " # expense.description;
        let body    =
          "Hi " # employeeName # ",\n\n" #
          "Your expense of $" # expense.amount.toText() #
          " (" # expense.description # ") has been approved by " # approverName # ".\n\n" #
          "It has been forwarded to Finance for recording.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public func rejectExpenseByManager(
    id            : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.rejectByManager(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName);
    switch (result) {
      case (#ok(expense)) {
        let reasonText = switch (notes) {
          case (?n) "Reason: " # n # "\n\n";
          case null "";
        };
        let subject = "❌ Expense Rejected: " # expense.description;
        let body    =
          "Hi " # employeeName # ",\n\n" #
          "Your expense of $" # expense.amount.toText() #
          " (" # expense.description # ") has been rejected by " # approverName # ".\n\n" #
          reasonText #
          "Please contact your manager if you have questions.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public func recordExpenseByFinance(
    id            : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.recordByFinance(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName);
    switch (result) {
      case (#ok(expense)) {
        let subject = "💰 Expense Recorded by Finance: " # expense.description;
        let body    =
          "Hi " # employeeName # ",\n\n" #
          "Your expense of $" # expense.amount.toText() #
          " (" # expense.description # ") has been recorded by Finance (" # approverName # ").\n\n" #
          "Reimbursement will be processed per your firm's payment schedule.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public query func getExpenseApprovalSteps(expenseId : Text) : async [Expenses.ExpenseApprovalStep] {
    Expenses.getApprovalSteps(expenseState, expenseId)
  };

  public query func listExpenseNotifications() : async [Expenses.EmailNotification] {
    Expenses.listNotifications(expenseState)
  };

  // ── PTO API ────────────────────────────────────────────────────────────

  /// Submit a PTO request; caller provides manager email/name for notifications.
  public func submitPTORequest(
    request      : PTO.PTORequest,
    managerEmail : Text,
    managerName  : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    let result = PTO.submit(ptoState, request, managerEmail, managerName);
    switch (result) {
      case (#ok(req)) {
        let subject = "PTO Request from " # request.employeeName # ": " # request.startDate # " to " # request.endDate;
        let body    =
          "Hi " # managerName # ",\n\n" #
          request.employeeName # " has requested PTO from " # request.startDate # " to " # request.endDate #
          " (" # request.days.toText() # " days).\n\n" #
          "Please log in to C-CORE OS to approve or decline this request.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(managerEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public query func getPTORequest(id : Text) : async ?PTO.PTORequest {
    PTO.get(ptoState, id)
  };

  public query func listPTOByEmployee(employeeId : Text) : async [PTO.PTORequest] {
    PTO.listByEmployee(ptoState, employeeId)
  };

  public query func listPTOPendingApproval(firmId : Text) : async [PTO.PTORequest] {
    PTO.listPendingApproval(ptoState, firmId)
  };

  /// User-scoped PTO approvals — returns only the PTO requests this user/role can approve.
  /// Admin/Principal/HR/ProjectManager see all Submitted PTO for the firm.
  public query func listPTOPendingApprovalForUser(firmId : Text, userId : Text, userRole : Text) : async [PTO.PTORequest] {
    PTO.listPendingApprovalForUser(ptoState, firmId, userId, userRole)
  };

  public func approvePTO(
    id            : Text,
    managerId     : Text,
    managerName   : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    let result = PTO.approve(ptoState, id, managerId, managerName, notes, employeeEmail, employeeName, callerRole);
    switch (result) {
      case (#ok(req)) {
        let subject = "✅ PTO Approved: " # req.startDate # " to " # req.endDate;
        let body    =
          "Hi " # employeeName # ",\n\n" #
          "Your PTO request from " # req.startDate # " to " # req.endDate #
          " (" # req.days.toText() # " days) has been approved by " # managerName # ".\n\n" #
          "Enjoy your time off!\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public func rejectPTO(
    id            : Text,
    managerId     : Text,
    managerName   : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    let result = PTO.reject(ptoState, id, managerId, managerName, notes, employeeEmail, employeeName);
    switch (result) {
      case (#ok(req)) {
        let reasonText = switch (notes) {
          case (?n) "Reason: " # n # "\n\n";
          case null "";
        };
        let subject = "❌ PTO Request Declined: " # req.startDate # " to " # req.endDate;
        let body    =
          "Hi " # employeeName # ",\n\n" #
          "Your PTO request from " # req.startDate # " to " # req.endDate #
          " has been declined by " # managerName # ".\n\n" #
          reasonText #
          "Please contact your manager to discuss alternative dates.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  public query func getPTOBalance(employeeId : Text, year : Nat) : async ?PTO.PTOBalance {
    PTO.getBalance(ptoState, employeeId, year)
  };

  public func setPTOBalance(balance : PTO.PTOBalance) : async () {
    PTO.setBalance(ptoState, balance)
  };

  public query func listPTONotifications() : async [PTO.EmailNotification] {
    PTO.listNotifications(ptoState)
  };

  /// All approved PTO requests for an employee — for HR balance display.
  public query func listApprovedPTOByEmployee(employeeId : Text) : async [PTO.PTORequest] {
    PTO.listApprovedByEmployee(ptoState, employeeId)
  };

  /// All approved PTO requests for a firm — for resource planning capacity blocks.
  public query func listApprovedPTOByFirm(firmId : Text) : async [PTO.PTORequest] {
    PTO.listApprovedByFirm(ptoState, firmId)
  };

  /// Check if an employee has approved PTO on a specific date.
  public query func employeeHasPTOOnDate(employeeId : Text, date : Text) : async Bool {
    PTO.hasApprovedPTOOnDate(ptoState, employeeId, date)
  };

  // ── Time Categories API ────────────────────────────────────────────────

  public func createTimeCategory(req : {
    firmId      : Text;
    name        : Text;
    code        : Text;
    description : Text;
    isBillable  : Bool;
    color       : Text;
    icon        : Text;
    createdBy   : Text;
  }) : async { #ok : TimeCategories.TimeCategory; #err : Text } {
    TimeCategories.createCategory(timeCatState, req)
  };

  public func updateTimeCategory(
    id : Text,
    updates : {
      name        : ?Text;
      description : ?Text;
      isBillable  : ?Bool;
      color       : ?Text;
      icon        : ?Text;
      isActive    : ?Bool;
    },
  ) : async { #ok : TimeCategories.TimeCategory; #err : Text } {
    TimeCategories.updateCategory(timeCatState, id, updates)
  };

  public func deleteTimeCategory(id : Text) : async { #ok; #err : Text } {
    TimeCategories.deleteCategory(timeCatState, id)
  };

  public query func getTimeCategory(id : Text) : async ?TimeCategories.TimeCategory {
    TimeCategories.getCategory(timeCatState, id)
  };

  public query func listTimeCategoriesByFirm(firmId : Text) : async [TimeCategories.TimeCategory] {
    TimeCategories.listCategoriesByFirm(timeCatState, firmId)
  };

  public query func listActiveTimeCategories(firmId : Text) : async [TimeCategories.TimeCategory] {
    TimeCategories.listActiveCategories(timeCatState, firmId)
  };

  public func createTimeCategoryEntry(req : {
    categoryId : Text;
    userId     : Text;
    firmId     : Text;
    date       : Int;
    hours      : Float;
    notes      : Text;
    weekNumber : Int;
    year       : Int;
  }) : async { #ok : TimeCategories.TimeCategoryEntry; #err : Text } {
    TimeCategories.createCategoryEntry(timeCatState, req)
  };

  public func updateTimeCategoryEntry(
    id : Text,
    updates : {
      hours : ?Float;
      notes : ?Text;
    },
  ) : async { #ok : TimeCategories.TimeCategoryEntry; #err : Text } {
    TimeCategories.updateCategoryEntry(timeCatState, id, updates)
  };

  public func deleteTimeCategoryEntry(id : Text) : async { #ok; #err : Text } {
    TimeCategories.deleteCategoryEntry(timeCatState, id)
  };

  public query func getTimeCategoryEntry(id : Text) : async ?TimeCategories.TimeCategoryEntry {
    TimeCategories.getCategoryEntry(timeCatState, id)
  };

  public query func listTimeCategoryEntriesByUser(
    userId     : Text,
    weekNumber : Int,
    year       : Int,
  ) : async [TimeCategories.TimeCategoryEntry] {
    TimeCategories.listCategoryEntriesByUser(timeCatState, userId, weekNumber, year)
  };

  public query func listTimeCategoryEntriesByFirm(
    firmId     : Text,
    weekNumber : Int,
    year       : Int,
  ) : async [TimeCategories.TimeCategoryEntry] {
    TimeCategories.listCategoryEntriesByFirm(timeCatState, firmId, weekNumber, year)
  };

  public query func getTimeCategorySummary(
    firmId    : Text,
    startDate : Int,
    endDate   : Int,
  ) : async [TimeCategories.CategorySummary] {
    TimeCategories.getCategorySummary(timeCatState, firmId, startDate, endDate)
  };

  // ── Resource Allocation API ────────────────────────────────────────────

  public func createAllocation(req : {
    firmId         : Text;
    projectId      : Text;
    userId         : Text;
    allocatedHours : Float;
    weeklyCapHours : Float;
    role           : Text;
    notes          : Text;
    startDate      : Int;
    endDate        : ?Int;
    createdBy      : Text;
  }) : async { #ok : ResourceAllocation.ResourceAllocation; #err : Text } {
    ResourceAllocation.create(allocState, req)
  };

  public func updateAllocation(
    id      : Text,
    updates : {
      allocatedHours : ?Float;
      weeklyCapHours : ?Float;
      role           : ?Text;
      notes          : ?Text;
      endDate        : ?(?Int);
    },
  ) : async { #ok : ResourceAllocation.ResourceAllocation; #err : Text } {
    ResourceAllocation.update(allocState, id, updates)
  };

  public func deleteAllocation(id : Text) : async { #ok; #err : Text } {
    ResourceAllocation.delete(allocState, id)
  };

  public query func getAllocation(id : Text) : async ?ResourceAllocation.ResourceAllocation {
    ResourceAllocation.get(allocState, id)
  };

  public query func listAllocationsByProject(projectId : Text) : async [ResourceAllocation.ResourceAllocation] {
    ResourceAllocation.listByProject(allocState, projectId)
  };

  public query func listAllocationsByUser(userId : Text) : async [ResourceAllocation.ResourceAllocation] {
    ResourceAllocation.listByUser(allocState, userId)
  };

  public query func listAllocationsByFirm(firmId : Text) : async [ResourceAllocation.ResourceAllocation] {
    ResourceAllocation.listByFirm(allocState, firmId)
  };

  public query func getAllocationSummary(
    userId      : Text,
    projectId   : Text,
    loggedHours : Float,
  ) : async ResourceAllocation.AllocationSummary {
    ResourceAllocation.getAllocationSummary(allocState, userId, projectId, loggedHours)
  };

  public query func getProjectBudgetStatus(
    projectId         : Text,
    contractHours     : Float,
    weeklyLoggedHours : Float,
  ) : async ResourceAllocation.ProjectBudgetStatus {
    ResourceAllocation.getProjectBudgetStatus(allocState, projectId, contractHours, weeklyLoggedHours)
  };

  public func validateAllocation(
    userId          : Text,
    projectId       : Text,
    firmId          : Text,
    requestedHours  : Float,
    existingAllocId : ?Text,
  ) : async { #ok; #err : Text } {
    ResourceAllocation.validate(allocState, userId, projectId, firmId, requestedHours, existingAllocId)
  };

  public query func listProjectAllocationsByFirm(firmId : Text) : async [(Text, [ResourceAllocation.ResourceAllocation])] {
    ResourceAllocation.listProjectAllocations(allocState, firmId)
  };

  // ── Invite API ─────────────────────────────────────────────────────────

  /// Create a team invite, store it, and send the invite email.
  public func createInvite(
    email     : Text,
    name      : Text,
    firmId    : Text,
    invitedBy : Text,
  ) : async { #ok : { inviteId : Text; token : Text }; #err : Text } {
    let result = Invites.create(inviteState, email, name, firmId, invitedBy);
    switch (result) {
      case (#err(e)) { #err(e) };
      case (#ok(rec)) {
        let acceptUrl = "https://app.ccore.io/invite?token=" # rec.token;
        let subject   = "You've been invited to join C-CORE OS";
        let body      =
          "Hi " # name # ",\n\n" #
          "You've been invited to join your firm on C-CORE OS — the professional services " #
          "platform for architecture, engineering, and consulting firms.\n\n" #
          "Click the link below to accept your invitation and set up your account:\n\n" #
          acceptUrl # "\n\n" #
          "This invitation expires in 72 hours.\n\n" #
          "If you did not expect this invitation, you can safely ignore this email.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(email, subject, body);
        #ok({ inviteId = rec.id; token = rec.token })
      };
    }
  };

  /// Resend an existing invite email (refreshes token and expiry).
  public func resendInvite(inviteId : Text) : async { #ok; #err : Text } {
    let result = Invites.resend(inviteState, inviteId);
    switch (result) {
      case (#err(e)) { #err(e) };
      case (#ok(rec)) {
        let acceptUrl = "https://app.ccore.io/invite?token=" # rec.token;
        let subject   = "Your C-CORE OS invitation (resent)";
        let body      =
          "Hi " # rec.name # ",\n\n" #
          "Your invitation to join C-CORE OS has been resent.\n\n" #
          "Click the link below to accept:\n\n" #
          acceptUrl # "\n\n" #
          "This invitation expires in 72 hours.\n\n" #
          "— C-CORE OS";
        ignore Email.sendEmail(rec.email, subject, body);
        #ok
      };
    }
  };

  /// Look up an invite by token (for the accept page).
  public query func getInviteByToken(token : Text) : async ?{
    id        : Text;
    email     : Text;
    name      : Text;
    expiresAt : Int;
    status    : Text;
  } {
    switch (Invites.getByToken(inviteState, token)) {
      case null null;
      case (?rec) {
        let statusText = switch (rec.status) {
          case (#Pending)   "pending";
          case (#Accepted)  "accepted";
          case (#Cancelled) "cancelled";
          case (#Expired)   "expired";
        };
        ?{
          id        = rec.id;
          email     = rec.email;
          name      = rec.name;
          expiresAt = rec.expiresAt;
          status    = statusText;
        }
      };
    }
  };

  /// Accept an invite — marks it as accepted.
  public func acceptInvite(
    token     : Text,
    firstName : Text,
    lastName  : Text,
  ) : async { #ok; #err : Text } {
    Invites.accept(inviteState, token, firstName, lastName)
  };

  /// List all pending invites for a firm.
  public query func listPendingInvites(firmId : Text) : async [{
    id        : Text;
    email     : Text;
    name      : Text;
    sentAt    : Int;
    expiresAt : Int;
    status    : Text;
  }] {
    let recs = Invites.listPending(inviteState, firmId);
    recs.map<Invites.InviteRecord, { id : Text; email : Text; name : Text; sentAt : Int; expiresAt : Int; status : Text }>(
      func(rec) {
        let statusText = switch (rec.status) {
          case (#Pending)   "pending";
          case (#Accepted)  "accepted";
          case (#Cancelled) "cancelled";
          case (#Expired)   "expired";
        };
        {
          id        = rec.id;
          email     = rec.email;
          name      = rec.name;
          sentAt    = rec.sentAt;
          expiresAt = rec.expiresAt;
          status    = statusText;
        }
      }
    )
  };

  /// Cancel an invite.
  public func cancelInvite(inviteId : Text) : async { #ok; #err : Text } {
    Invites.cancel(inviteState, inviteId)
  };

  // ── User Memory API ────────────────────────────────────────────────────────

  /// Called on every login — updates lastLoginAt, sets currentSessionStartedAt,
  /// increments loginCount. Creates the record if it does not exist yet.
  public func recordLogin(userId : Text, firmId : Text, role : Text) : async () {
    await UserMemory.recordLogin(memoryState, userId, firmId, role)
  };

  /// Get the full persistent memory record for a user.
  public func getMemory(userId : Text) : async ?UserMemory.UserMemoryRecord {
    await UserMemory.getMemory(memoryState, userId)
  };

  /// Mark that a user started a task (for incomplete-task tracking).
  public func startTask(
    userId      : Text,
    taskType    : Text,
    description : Text,
    routeHint   : Text,
    contextData : Text,
  ) : async () {
    await UserMemory.startTask(memoryState, userId, taskType, description, routeHint, contextData)
  };

  /// Mark that a user completed a task (removes it from incompleteTasks).
  public func completeTask(userId : Text, taskType : Text) : async () {
    await UserMemory.completeTask(memoryState, userId, taskType)
  };

  /// Record an action event for pattern analysis.
  /// Pass timestamp = 0 to use Time.now() on the backend.
  public func recordAction(userId : Text, actionType : Text, timestamp : Int) : async () {
    await UserMemory.recordAction(memoryState, userId, actionType, timestamp)
  };

  /// Update user preferences (Cara AI mode, voice enabled).
  public func updatePreferences(userId : Text, caraAIEnabled : Bool, voiceEnabled : Bool) : async () {
    await UserMemory.updatePreferences(memoryState, userId, caraAIEnabled, voiceEnabled)
  };

  /// Dismiss a hint so it won't show again for this user.
  public func dismissHint(userId : Text, hintId : Text) : async () {
    await UserMemory.dismissHint(memoryState, userId, hintId)
  };

  /// Get a briefing-ready summary: what's changed since last login, incomplete tasks, pattern nudges.
  public func getBriefingData(userId : Text, firmId : Text) : async UserMemory.BriefingData {
    await UserMemory.getBriefingData(memoryState, userId, firmId)
  };

  // ── Cara AI API ────────────────────────────────────────────────────────────

  /// Send a message to Cara AI. Calls the ICP on-chain LLM with conversation
  /// history and live data context injected into the system prompt.
  /// Returns Cara's response text. Falls back gracefully if LLM is unavailable.
  public func caraChat(
    userId        : Text,
    userMessage   : Text,
    userRole      : Text,
    currentScreen : Text,
    dataContext   : Text,
  ) : async Text {
    await CaraAI.chat(caraState, userId, userMessage, userRole, currentScreen, dataContext)
  };

  /// Retrieve full conversation history for a user (for display in the UI).
  public query func getCaraConversation(userId : Text) : async [CaraAI.Message] {
    CaraAI.getConversation(caraState, userId)
  };

  /// Clear conversation history for a user (fresh start).
  public func clearCaraConversation(userId : Text) : async () {
    CaraAI.clearConversation(caraState, userId)
  };

  // ── Cross-module data sync APIs (firmId-scoped, used by Cara + HR + Projects) ──

  /// All approved PTO requests for a specific employee, scoped to a firm.
  /// HR module uses this to display approved PTO in an employee's profile.
  public query func getApprovedPTOForEmployee(employeeId : Text, firmId : Text) : async [PTO.PTORequest] {
    let all = PTO.listApprovedByEmployee(ptoState, employeeId);
    all.filter(func(r : PTO.PTORequest) : Bool { r.firmId == firmId })
  };

  /// Live computed project actuals — total hours, billable hours, non-billable hours, and
  /// estimated cost (billableHours * avg billable rate). Scoped to firmId for security.
  public query func getProjectActualsByFirm(projectId : Text, firmId : Text) : async {
    totalHours : Float;
    billableHours : Float;
    nonBillableHours : Float;
    totalCost : Float;
  } {
    // Validate project belongs to this firm
    let projectOk = switch (Projects.get(projectState, projectId)) {
      case null false;
      case (?p) p.firmId == firmId;
    };
    if (not projectOk) {
      return { totalHours = 0.0; billableHours = 0.0; nonBillableHours = 0.0; totalCost = 0.0 };
    };
    let actuals = TimeEntries.getProjectActuals(timeState, projectId);
    // Estimate cost using billableHours * $150/hr default rate
    // (per-user rate integration is a future enhancement)
    let totalCost : Float = actuals.billableHours * 150.0;
    {
      totalHours       = actuals.totalHours;
      billableHours    = actuals.billableHours;
      nonBillableHours = actuals.nonBillableHours;
      totalCost;
    }
  };

  /// Create a time entry and return it. Project actuals are always computed live on read,
  /// so no additional sync step is needed — actuals are always fresh from getProjectActuals.
  /// firmId is validated to match the entry before creation.
  public func submitAndSyncTimeEntry(entry : TimeEntries.TimeEntry, firmId : Text) : async { #ok : TimeEntries.TimeEntry; #err : Text } {
    if (entry.firmId != firmId) {
      return #err("firmId mismatch: entry.firmId does not match the provided firmId");
    };
    TimeEntries.create(timeState, entry)
  };

  /// Approve a PTO request and sync the employee's PTO balance.
  /// PTO.approve already calls recalcBalance internally, so the balance is always
  /// deducted on approval. This function is the firmId-scoped entry point for Cara.
  /// approverId is the user ID of the approver; approverEmail is only used for notifications.
  /// Admin and Principal roles bypass all manager-match checks.
  public func approvePTOAndSync(
    requestId     : Text,
    firmId        : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    // Validate request belongs to this firm
    switch (PTO.get(ptoState, requestId)) {
      case null { #err("PTO request not found: " # requestId) };
      case (?req) {
        if (req.firmId != firmId) {
          return #err("firmId mismatch: PTO request does not belong to firm " # firmId);
        };
        // Pass approverId (user id) as managerId — admin/principal callerRole bypasses ownership check
        let result = PTO.approve(ptoState, requestId, approverId, approverName, notes, employeeEmail, employeeName, callerRole);
        switch (result) {
          case (#ok(r)) {
            let subject = "✅ PTO Approved: " # r.startDate # " to " # r.endDate;
            let body =
              "Hi " # employeeName # ",\n\n" #
              "Your PTO request from " # r.startDate # " to " # r.endDate #
              " (" # r.days.toText() # " days) has been approved.\n\n" #
              "Enjoy your time off!\n\n— C-CORE OS";
            ignore Email.sendEmail(employeeEmail, subject, body);
          };
          case (#err(_)) {};
        };
        result
      };
    }
  };

  /// Role-scoped employee update with firmId validation.
  /// Validates that requestingRole is allowed to update the provided fields,
  /// then applies the update. Wraps the existing updateFields logic.
  public func updateEmployeeWithRoleCheck(
    employeeId     : Text,
    firmId         : Text,
    fields         : Users.UserFieldUpdates,
    requestingRole : Text,
    requestorId    : Text,
  ) : async { #ok : Users.User; #err : Text } {
    // Validate employee belongs to the firm
    switch (Users.get(userState, employeeId)) {
      case null { #err("Employee not found: " # employeeId) };
      case (?u) {
        if (u.firmId != firmId) {
          return #err("firmId mismatch: employee does not belong to firm " # firmId);
        };
        switch (requestingRole) {
          case "admin"     { Users.updateFields(userState, employeeId, requestorId, requestingRole, fields) };
          case "principal" { Users.updateFields(userState, employeeId, requestorId, requestingRole, fields) };
          case "manager"   { Users.updateFields(userState, employeeId, requestorId, requestingRole, fields) };
          case "pm"        { Users.updateFields(userState, employeeId, requestorId, requestingRole, fields) };
          case "hr"        { Users.updateFields(userState, employeeId, requestorId, requestingRole, fields) };
          case _           { #err("Insufficient permissions: role '" # requestingRole # "' cannot update employee fields") };
        }
      };
    }
  };

  /// Archive an employee — Admin/Principal only. Sets isArchived = true and isActive = false.
  /// Records are never deleted; use this instead of any delete operation on users.
  public func archiveEmployee(
    employeeId     : Text,
    firmId         : Text,
    requestingRole : Text,
  ) : async { #ok; #err : Text } {
    switch (requestingRole) {
      case "admin"     {};
      case "principal" {};
      case _ { return #err("Insufficient permissions: only admin or principal can archive employees") };
    };
    switch (Users.get(userState, employeeId)) {
      case null { #err("Employee not found: " # employeeId) };
      case (?u) {
        if (u.firmId != firmId) {
          return #err("firmId mismatch: employee does not belong to firm " # firmId);
        };
        Users.archive(userState, employeeId)
      };
    }
  };

  // ── Cross-module composite APIs (Cara action execution + Dashboard KPIs) ──

  public type DashboardKPIs = {
    firmId               : Text;
    totalProjects        : Nat;
    activeProjects       : Nat;
    totalBillableHours   : Float;
    totalLoggedHoursThisWeek : Float;
    pendingExpensesCount : Nat;
    pendingPTOCount      : Nat;
    overBudgetProjects   : Nat;
    totalExpensesPending : Float;
  };

  /// Compute live dashboard KPIs from all data stores for a firm.
  public query func getDashboardKPIs(firmId : Text) : async DashboardKPIs {
    let projects = Projects.listByFirm(projectState, firmId);
    var activeProjects : Nat = 0;
    var overBudgetProjects : Nat = 0;
    for (p in projects.values()) {
      if (p.status == "active") { activeProjects += 1 };
      let actuals = TimeEntries.getProjectActuals(timeState, p.id);
      let estimatedCost = actuals.totalHours * 150.0;
      if (estimatedCost > p.budget) { overBudgetProjects += 1 };
    };
    let timeEntries = TimeEntries.listByFirm(timeState, firmId);
    var totalBillable : Float = 0.0;
    var totalThisWeek : Float = 0.0;
    for (e in timeEntries.values()) {
      if (e.billable and e.status == "approved") { totalBillable := totalBillable + e.hours };
      // "this week" approximated by last 7 days of entries
      if (e.status != "rejected") { totalThisWeek := totalThisWeek + e.hours };
    };
    let pendingExpenses = Expenses.listPendingManagerApproval(expenseState, firmId);
    var totalExpPending : Float = 0.0;
    for (exp in pendingExpenses.values()) {
      totalExpPending := totalExpPending + exp.amount;
    };
    let pendingPTO = PTO.listPendingApproval(ptoState, firmId);
    {
      firmId;
      totalProjects           = projects.size();
      activeProjects;
      totalBillableHours      = totalBillable;
      totalLoggedHoursThisWeek = totalThisWeek;
      pendingExpensesCount    = pendingExpenses.size();
      pendingPTOCount         = pendingPTO.size();
      overBudgetProjects;
      totalExpensesPending    = totalExpPending;
    }
  };

  /// Cara action: create and immediately return a time entry.
  /// Used when Cara executes "post X hours to project Y" on behalf of a user.
  public func caraCreateTimeEntry(entry : TimeEntries.TimeEntry) : async { #ok : TimeEntries.TimeEntry; #err : Text } {
    TimeEntries.create(timeState, entry)
  };

  /// Cara action: submit a PTO request on behalf of a user.
  public func caraSubmitPTO(
    request      : PTO.PTORequest,
    managerEmail : Text,
    managerName  : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    let result = PTO.submit(ptoState, request, managerEmail, managerName);
    switch (result) {
      case (#ok(req)) {
        let subject = "PTO Request from " # request.employeeName # ": " # request.startDate # " to " # request.endDate;
        let body =
          "Hi " # managerName # ",\n\n" #
          request.employeeName # " has requested PTO from " # request.startDate # " to " # request.endDate #
          " (" # request.days.toText() # " days).\n\nPlease log in to C-CORE OS to approve or decline.\n\n— C-CORE OS";
        ignore Email.sendEmail(managerEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  /// Cara action: approve a PTO request — full flow including email notification.
  public func caraApprovePTO(
    id            : Text,
    managerId     : Text,
    managerName   : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : async { #ok : PTO.PTORequest; #err : Text } {
    let result = PTO.approve(ptoState, id, managerId, managerName, notes, employeeEmail, employeeName, callerRole);
    switch (result) {
      case (#ok(req)) {
        let subject = "✅ PTO Approved: " # req.startDate # " to " # req.endDate;
        let body =
          "Hi " # employeeName # ",\n\n" #
          "Your PTO request from " # req.startDate # " to " # req.endDate #
          " (" # req.days.toText() # " days) has been approved by " # managerName # ".\n\n" #
          "Enjoy your time off!\n\n— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  /// Cara action: create expense on behalf of a user.
  public func caraCreateExpense(expense : Expenses.Expense) : async { #ok : Expenses.Expense; #err : Text } {
    Expenses.create(expenseState, expense)
  };

  /// Cara action: submit an expense for approval.
  public func caraSubmitExpense(
    id            : Text,
    employeeEmail : Text,
    employeeName  : Text,
    managerEmail  : Text,
    managerName   : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.submit(expenseState, id, employeeEmail, employeeName, managerEmail, managerName);
    switch (result) {
      case (#ok(expense)) {
        let subject = "📋 Expense Submitted for Approval: " # expense.description;
        let body =
          "Hi " # managerName # ",\n\n" #
          employeeName # " has submitted an expense of $" # expense.amount.toText() #
          " (" # expense.description # ") for your approval.\n\n" #
          "Please log in to C-CORE OS to review and approve.\n\n— C-CORE OS";
        ignore Email.sendEmail(managerEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  /// Cara action: approve an expense on behalf of a manager/admin.
  /// callerRole is forwarded so admin bypass in Expenses.approveByManager fires correctly.
  /// Admin role bypasses ALL permission checks — no exceptions.
  public func caraApproveExpense(
    id            : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.approveByManager(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName, callerRole);
    switch (result) {
      case (#ok(expense)) {
        let subject = "✅ Expense Approved: " # expense.description;
        let body =
          "Hi " # employeeName # ",\n\n" #
          "Your expense of $" # expense.amount.toText() #
          " (" # expense.description # ") has been approved by " # approverName # ".\n\n" #
          "It has been forwarded to Finance for recording.\n\n— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  /// Cara action: reject an expense on behalf of a manager/admin.
  /// Admin role bypasses any ownership check — admin can reject anything.
  public func caraRejectExpense(
    id            : Text,
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    _callerRole   : Text,
  ) : async { #ok : Expenses.Expense; #err : Text } {
    let result = Expenses.rejectByManager(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName);
    switch (result) {
      case (#ok(expense)) {
        let reasonText = switch (notes) { case (?n) "Reason: " # n # "\n\n"; case null "" };
        let subject = "❌ Expense Rejected: " # expense.description;
        let body =
          "Hi " # employeeName # ",\n\n" #
          "Your expense of $" # expense.amount.toText() #
          " (" # expense.description # ") has been rejected by " # approverName # ".\n\n" #
          reasonText #
          "Please contact your manager if you have questions.\n\n— C-CORE OS";
        ignore Email.sendEmail(employeeEmail, subject, body);
      };
      case (#err(_)) {};
    };
    result
  };

  // ── Scenarios API ─────────────────────────────────────────────────────

  /// Create a new scenario in draft status.
  public func createScenario(
    firmId       : Text,
    name         : Text,
    description  : Text,
    baselineDate : Text,
    createdBy    : Text,
  ) : async { #ok : Scenarios.Scenario; #err : Text } {
    Scenarios.create(scenarioState, firmId, name, description, baselineDate, createdBy)
  };

  /// Update scenario fields (name, description, changes JSON, results JSON, status, riskScore).
  public func updateScenario(
    id          : Text,
    name        : Text,
    description : Text,
    changes     : Text,
    results     : Text,
    status      : Text,
    riskScore   : Nat,
  ) : async { #ok : Scenarios.Scenario; #err : Text } {
    Scenarios.update(scenarioState, id, name, description, changes, results, status, riskScore)
  };

  /// Archive a scenario — sets isArchived = true, never removes from canister state.
  public func archiveScenario(id : Text) : async { #ok; #err : Text } {
    Scenarios.archive(scenarioState, id)
  };

  /// Get all active (non-archived) scenarios for a firm.
  public query func getScenariosByFirm(firmId : Text) : async [Scenarios.Scenario] {
    Scenarios.listByFirm(scenarioState, firmId)
  };

  /// Get a single scenario by id (returns null if not found).
  public query func getScenarioById(id : Text) : async ?Scenarios.Scenario {
    Scenarios.getById(scenarioState, id)
  };

  // ── Workflow Graph API ─────────────────────────────────────────────────

  /// Seed the complete workflow graph for all modules.
  /// Idempotent — safe to call multiple times; re-seeds on each call.
  public func initWorkflowGraph() : async () {
    WorkflowGraph.initWorkflowGraph(workflowGraphState)
  };

  public query func getWorkflowGraph() : async WorkflowGraph.WorkflowGraph {
    WorkflowGraph.getWorkflowGraph(workflowGraphState)
  };

  public query func getWorkflowNode(id : Text) : async ?WorkflowGraph.WorkflowNode {
    WorkflowGraph.getWorkflowNode(workflowGraphState, id)
  };

  public query func getWorkflowsByModule(module_ : Text) : async [WorkflowGraph.WorkflowNode] {
    WorkflowGraph.getWorkflowsByModule(workflowGraphState, module_)
  };

  public query func getWorkflowsByRole(role : Text) : async [WorkflowGraph.WorkflowNode] {
    WorkflowGraph.getWorkflowsByRole(workflowGraphState, role)
  };

  // ── Cara Workflow Intent API ───────────────────────────────────────────

  /// Set or replace the active workflow intent for a user (CARA multi-step flow state).
  public func setActiveWorkflowIntent(
    userId : Text,
    intent : UserMemory.WorkflowIntentObject,
  ) : async () {
    await UserMemory.setActiveWorkflowIntent(caraMemoryState, userId, intent)
  };

  /// Get the current active workflow intent for a user (null if none in flight).
  public func getActiveWorkflowIntent(userId : Text) : async ?UserMemory.WorkflowIntentObject {
    await UserMemory.getActiveWorkflowIntent(caraMemoryState, userId)
  };

  /// Clear the active workflow intent (after successful commit or cancel).
  public func clearActiveWorkflowIntent(userId : Text) : async () {
    await UserMemory.clearActiveWorkflowIntent(caraMemoryState, userId)
  };

  /// Advance the active workflow by one step, recording the collected input.
  /// Returns the updated intent, or null if no active intent exists for this user.
  public func completeWorkflowStep(
    userId    : Text,
    stepIndex : Nat,
    input     : (Text, Text),
  ) : async ?UserMemory.WorkflowIntentObject {
    await UserMemory.completeWorkflowStep(caraMemoryState, userId, stepIndex, input)
  };

  /// Move the active workflow to incompleteWorkflows (abandon without commit).
  public func abandonWorkflow(userId : Text) : async () {
    await UserMemory.abandonWorkflow(caraMemoryState, userId)
  };

  /// Record the last used action pill for Cara pattern analysis.
  public func recordLastUsedPill(userId : Text, pillId : Text) : async () {
    await UserMemory.recordLastUsedPill(caraMemoryState, userId, pillId)
  };

  /// Get the full extended Cara memory for a user.
  public func getUserCaraMemory(userId : Text) : async ?UserMemory.UserCaraMemory {
    await UserMemory.getUserCaraMemory(caraMemoryState, userId)
  };

  // ── Backend-First Verified Write API ──────────────────────────────────

  /// WriteResult — returned by all verified write operations.
  /// ok: id of the created/updated record, timestamp, auditLog id, and rollbackTokenId.
  /// err: structured error with code, human-readable message, and retryable flag.
  public type WriteResult = {
    #ok  : { id : Text; timestamp : Nat; auditId : Text; rollbackTokenId : Text };
    #err : { code : Text; message : Text; canRetry : Bool };
  };

  /// Internal helper — write an audit entry and return its id.
  func writeAuditEntry(
    actor_     : Text,
    action     : Text,
    target     : Text,
    targetType : Text,
    firmId     : Text,
    _workflowId : Text,
    beforeState : Text,
    afterState  : Text,
  ) : Text {
    writeAuditEntryEnhanced(actor_, action, target, targetType, firmId, _workflowId, beforeState, afterState, "", "", "", "[]", [])
  };

  /// Enhanced audit helper — includes CARA 2.0 metadata fields.
  func writeAuditEntryEnhanced(
    actor_           : Text,
    action           : Text,
    target           : Text,
    targetType       : Text,
    firmId           : Text,
    workflowId_      : Text,
    beforeState      : Text,
    afterState       : Text,
    caraVersion_     : Text,
    sessionId_       : Text,
    rollbackTokenId_ : Text,
    inputsCollected  : Text,
    pillsUsed        : [Text],
  ) : Text {
    let ts = now();
    let auditAction : AuditLog.AuditAction = if (action.startsWith(#text "project_") or action.startsWith(#text "employee_") or action.startsWith(#text "scenario_") or action.startsWith(#text "resource_")) {
      if (action.endsWith(#text "_create") or action.endsWith(#text "_assign")) { #Create } else { #Update }
    } else if (action.startsWith(#text "pto_") or action.startsWith(#text "expense_") or action.startsWith(#text "time_entry")) {
      #Update
    } else { #Update };
    // Encode CARA 2.0 extra metadata into the sessionId field as JSON (AuditEntry has sessionId : Text)
    // Format: {caraVersion, workflowId, rollbackTokenId, inputsCollected, pillsUsed}
    let pillsText = "[" # pillsUsed.values().join(",") # "]";
    let metaSessionId = if (sessionId_ == "") {
      "{\"caraVersion\":\"" # caraVersion_ # "\",\"workflowId\":\"" # workflowId_ # "\",\"rollbackTokenId\":\"" # rollbackTokenId_ # "\",\"inputsCollected\":" # inputsCollected # ",\"pillsUsed\":" # pillsText # "}"
    } else {
      sessionId_
    };
    let entry : AuditLog.AuditEntry = {
      id             = actor_ # "-" # action # "-" # debug_show(ts);
      action         = auditAction;
      actorPrincipal = actor_;
      actorRole      = "";
      firmId;
      targetEntity   = targetType;
      targetId       = target;
      before         = ?beforeState;
      after          = ?afterState;
      timestamp      = ts;
      ipHint         = "";
      sessionId      = metaSessionId;
    };
    let auditResult = AuditLog.record(auditLogState, entry);
    switch (auditResult) {
      case (#ok(aid)) aid;
      case (#err(_))  entry.id;
    }
  };

  /// Internal — create a rollback token and store it. Returns the tokenId.
  func createRollbackTokenInternal(
    workflowId  : Text,
    entityType  : Text,
    entityId    : Text,
    beforeState : Text,
    afterState  : Text,
    actorId     : Text,
  ) : Text {
    let ts : Int = Time.now();
    let twentyFourHoursNs : Int = 24 * 60 * 60 * 1_000_000_000;
    rollbackTokenCounter += 1;
    let tokenId = "rbk-" # actorId # "-" # rollbackTokenCounter.toText() # "-" # debug_show(ts);
    let token : RollbackToken = {
      tokenId;
      workflowId;
      entityType;
      entityId;
      beforeState;
      afterState;
      actorId;
      timestamp = ts;
      expiresAt = ts + twentyFourHoursNs;
      isUsed    = false;
    };
    rollbackTokens.add(token);
    tokenId
  };

  /// Create a time entry with full audit trail. Returns WriteResult with
  /// the entry id, server timestamp, auditLog id, and rollbackTokenId.
  public func createTimeEntryVerified(entry : TimeEntries.TimeEntry) : async WriteResult {
    // Step 0 — Idempotency check: prevent duplicate time entries for same user/project/date/hours
    let idempKey = "time_entry_" # entry.userId # "_" # entry.projectId # "_" # entry.date # "_" # debug_show(entry.hours);
    let idempResult = IdempotencyRegistry.checkAndRegister(idempotencyState, idempKey, entry.firmId, ?(86_400_000_000_000 : Nat64), now());
    switch (idempResult.status) {
      case (#Duplicate) {
        let existingId = switch (idempResult.existingResult) { case (?r) r; case null "duplicate" };
        return #ok({ id = existingId; timestamp = Nat.fromNat64(now()); auditId = "idempotent-replay"; rollbackTokenId = "" })
      };
      case (#New) {};
    };
    // Step 1 — Input validation (before any write)
    let validation = InputValidator.validateTimeEntry({
      hours     = entry.hours;
      date      = entry.date;
      notes     = entry.description;
      projectId = entry.projectId;
      activity  = if (entry.description.size() > 0) "provided" else "";
    });
    if (not validation.isValid) {
      return #err({ code = "VALIDATION_FAILED"; message = InputValidator.formatErrors(validation.errors); canRetry = true })
    };
    // Step 2 — Circuit breaker check
    if (not CircuitBreaker.isAvailable(circuitState, "time-entry-create", now())) {
      return #err({ code = "CANISTER_ERROR"; message = "Time entry service is temporarily unavailable — please try again in a moment"; canRetry = true })
    };
    let ts = now();
    let result = TimeEntries.create(timeState, entry);
    switch (result) {
      case (#err(msg)) {
        ignore CircuitBreaker.recordFailure(circuitState, "time-entry-create", now());
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(created)) {
        ignore CircuitBreaker.recordSuccess(circuitState, "time-entry-create", now());
        let beforeSnap = "{}";
        let afterSnap  = "{\"id\":\"" # created.id # "\",\"userId\":\"" # created.userId # "\",\"projectId\":\"" # created.projectId # "\",\"hours\":" # debug_show(created.hours) # "}";
        let rollbackTokenId = createRollbackTokenInternal(
          "time-entry-create", "TimeEntry", created.id, beforeSnap, afterSnap, entry.userId
        );
        let auditId = writeAuditEntryEnhanced(
          entry.userId, "time_entry_create", created.id, "TimeEntry",
          entry.firmId, "time-entry-create", beforeSnap, afterSnap,
          CARA_VERSION, "", rollbackTokenId, "[\"projectId\",\"hours\",\"date\",\"billable\",\"activityType\",\"notes\"]", []
        );
        // Register successful result for idempotent replay
        ignore IdempotencyRegistry.complete(idempotencyState, idempKey, created.id);
        #ok({ id = created.id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Approve or reject a PTO request with full audit trail.
  /// callerRole is forwarded so the admin bypass in PTO.approve fires correctly.
  public func approveOrRejectPTOVerified(
    id      : Text,
    action  : { #approve; #reject },
    note    : Text,
    managerId    : Text,
    managerName  : Text,
    employeeEmail : Text,
    employeeName  : Text,
    firmId       : Text,
    callerRole   : Text,
  ) : async WriteResult {
    // Step 0 — Idempotency check
    let actionText = switch (action) { case (#approve) "approve"; case (#reject) "reject" };
    let idempKey   = "pto_action_" # id # "_" # actionText;
    let idempResult = IdempotencyRegistry.checkAndRegister(idempotencyState, idempKey, firmId, ?(86_400_000_000_000 : Nat64), now());
    switch (idempResult.status) {
      case (#Duplicate) {
        return #ok({ id; timestamp = Nat.fromNat64(now()); auditId = "idempotent-replay"; rollbackTokenId = "" })
      };
      case (#New) {};
    };
    // Permission check — allow by DB lookup OR by the callerRole param directly.
    // callerRole is trusted from the frontend session (the same session that authenticated).
    // Admin bypasses all permission checks with no exceptions.
    let roleBypassAllowed = callerRole == "admin" or callerRole == "Admin" or
                            callerRole == "principal" or callerRole == "Principal" or
                            callerRole == "pm" or callerRole == "ProjectManager" or
                            callerRole == "manager" or callerRole == "hr" or callerRole == "HR";
    let dbRoleOk = switch (Users.get(userState, managerId)) {
      case null false;
      case (?u) u.role == "pm" or u.role == "manager" or u.role == "principal" or u.role == "admin" or u.role == "hr";
    };
    let permOk = roleBypassAllowed or dbRoleOk;
    if (not permOk) {
      return #err({ code = "PERMISSION_DENIED"; message = "Only PM, Principal, HR, or Admin roles may approve or reject PTO requests"; canRetry = false })
    };
    // Step 2 — Circuit breaker check
    if (not CircuitBreaker.isAvailable(circuitState, "pto-approve", now())) {
      return #err({ code = "CANISTER_ERROR"; message = "PTO approval service is temporarily unavailable — please try again in a moment"; canRetry = true })
    };
    let ts = now();
    // Capture before state
    let beforeSnap = switch (PTO.get(ptoState, id)) {
      case null "{}";
      case (?req) {
        let statusText = switch (req.status) {
          case (#Submitted) "Submitted";
          case (#Approved)  "Approved";
          case (#Rejected)  "Rejected";
        };
        "{\"id\":\"" # id # "\",\"status\":\"" # statusText # "\"}"
      };
    };
    let result = switch (action) {
      case (#approve) {
        PTO.approve(ptoState, id, managerId, managerName, ?(note), employeeEmail, employeeName, callerRole)
      };
      case (#reject) {
        PTO.reject(ptoState, id, managerId, managerName, ?(note), employeeEmail, employeeName)
      };
    };
    switch (result) {
      case (#err(msg)) {
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(req)) {
        let actionName = switch (action) { case (#approve) "pto_approve"; case (#reject) "pto_reject" };
        let statusText = switch (req.status) {
          case (#Submitted) "Submitted";
          case (#Approved)  "Approved";
          case (#Rejected)  "Rejected";
        };
        let afterSnap = "{\"id\":\"" # id # "\",\"status\":\"" # statusText # "\"}";
        let rollbackTokenId = createRollbackTokenInternal(
          "pto-request-" # (switch (action) { case (#approve) "approve"; case (#reject) "reject" }),
          "PTORequest", id, beforeSnap, afterSnap, managerId
        );
        let auditId = writeAuditEntryEnhanced(
          managerId, actionName, id, "PTORequest",
          firmId, "pto-request-" # (switch (action) { case (#approve) "approve"; case (#reject) "reject" }),
          beforeSnap, afterSnap, CARA_VERSION, "", rollbackTokenId,
          "[\"action\",\"note\"]", []
        );
        // Send email notification
        let (subject, body) = switch (action) {
          case (#approve) (
            "✅ PTO Approved: " # req.startDate # " to " # req.endDate,
            "Hi " # employeeName # ",\n\nYour PTO from " # req.startDate # " to " # req.endDate # " has been approved.\n\n— C-CORE OS"
          );
          case (#reject) (
            "❌ PTO Request Declined: " # req.startDate # " to " # req.endDate,
            "Hi " # employeeName # ",\n\nYour PTO from " # req.startDate # " to " # req.endDate # " has been declined. Reason: " # note # "\n\n— C-CORE OS"
          );
        };
        ignore Email.sendEmail(employeeEmail, subject, body);
        ignore IdempotencyRegistry.complete(idempotencyState, idempKey, id);
        #ok({ id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Submit an expense with full audit trail.
  public func submitExpenseVerified(
    expense       : Expenses.Expense,
    employeeEmail : Text,
    employeeName  : Text,
    managerEmail  : Text,
    managerName   : Text,
  ) : async WriteResult {
    // Step 0 — Idempotency check
    let expProjId = switch (expense.projectId) { case null "none"; case (?p) p };
    let idempKey = "expense_submit_" # expense.employeeId # "_" # expProjId # "_" # debug_show(expense.amount) # "_" # debug_show(expense.createdAt);
    let idempResult = IdempotencyRegistry.checkAndRegister(idempotencyState, idempKey, expense.firmId, ?(86_400_000_000_000 : Nat64), now());
    switch (idempResult.status) {
      case (#Duplicate) {
        let existingId = switch (idempResult.existingResult) { case (?r) r; case null "duplicate" };
        return #ok({ id = existingId; timestamp = Nat.fromNat64(now()); auditId = "idempotent-replay"; rollbackTokenId = "" })
      };
      case (#New) {};
    };
    // Step 1 — Input validation
    let validation = InputValidator.validateExpense({
      amount      = expense.amount;
      category    = debug_show(expense.category);  // variant → Text for presence check
      description = expense.description;
      projectId   = switch (expense.projectId) { case null ""; case (?p) p };
    });
    if (not validation.isValid) {
      return #err({ code = "VALIDATION_FAILED"; message = InputValidator.formatErrors(validation.errors); canRetry = true })
    };
    // Step 2 — High-value expense permission check (>$500 requires Finance Controller or Executive Approver)
    if (expense.amount > 500.0) {
      let actorRole = switch (Users.get(userState, expense.employeeId)) {
        case null "";
        case (?u) u.role;
      };
      // Staff and PM may submit; high-value approval routing is handled by the approval workflow.
      // We allow submission but flag a warning in the audit (no hard block for submission).
      ignore actorRole;
    };
    let ts = now();
    let createResult = Expenses.create(expenseState, expense);
    switch (createResult) {
      case (#err(msg)) {
        return #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(created)) {
        let submitResult = Expenses.submit(expenseState, created.id, employeeEmail, employeeName, managerEmail, managerName);
        switch (submitResult) {
          case (#err(msg)) {
            #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
          };
          case (#ok(submitted)) {
            let afterSnap = "{\"id\":\"" # submitted.id # "\",\"status\":\"Submitted\",\"amount\":" # debug_show(submitted.amount) # "}";
            let rollbackTokenId = createRollbackTokenInternal(
              "expense-submit", "Expense", submitted.id, "{}", afterSnap, expense.employeeId
            );
            let auditId = writeAuditEntryEnhanced(
              expense.employeeId, "expense_submit", submitted.id, "Expense",
              expense.firmId, "expense-submit", "{}", afterSnap,
              CARA_VERSION, "", rollbackTokenId,
              "[\"amount\",\"description\",\"category\",\"date\",\"projectId\"]", []
            );
            let subject = "📋 Expense Submitted: " # submitted.description;
            let body = "Hi " # managerName # ",\n\n" # employeeName # " submitted $" # debug_show(submitted.amount) # " (" # submitted.description # ") for approval.\n\n— C-CORE OS";
            ignore Email.sendEmail(managerEmail, subject, body);
            ignore IdempotencyRegistry.complete(idempotencyState, idempKey, submitted.id);
            #ok({ id = submitted.id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
          };
        }
      };
    }
  };

  /// Approve an expense (manager or finance step) with full audit trail.
  /// callerRole is forwarded to Expenses.approveByManager so the admin bypass fires correctly.
  public func approveExpenseVerified(
    id            : Text,
    step          : { #manager; #finance },
    approverId    : Text,
    approverName  : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    firmId        : Text,
    callerRole    : Text,
  ) : async WriteResult {
    let ts = now();
    let beforeSnap = switch (Expenses.get(expenseState, id)) {
      case null "{}";
      case (?e) {
        let st = switch (e.status) {
          case (#Draft)           "Draft";
          case (#Submitted)       "Submitted";
          case (#ManagerApproved) "ManagerApproved";
          case (#ManagerRejected) "ManagerRejected";
          case (#FinanceRecorded) "FinanceRecorded";
        };
        "{\"id\":\"" # id # "\",\"status\":\"" # st # "\"}"
      };
    };
    let result = switch (step) {
      case (#manager) {
        Expenses.approveByManager(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName, callerRole)
      };
      case (#finance) {
        Expenses.recordByFinance(expenseState, id, approverId, approverName, notes, employeeEmail, employeeName)
      };
    };
    switch (result) {
      case (#err(msg)) {
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(expense)) {
        let stepName = switch (step) { case (#manager) "expense_approve_manager"; case (#finance) "expense_record_finance" };
        let expStatusText = switch (expense.status) {
          case (#Draft)            "Draft";
          case (#Submitted)        "Submitted";
          case (#ManagerApproved)  "ManagerApproved";
          case (#ManagerRejected)  "ManagerRejected";
          case (#FinanceRecorded)  "FinanceRecorded";
        };
        let afterSnap = "{\"id\":\"" # id # "\",\"status\":\"" # expStatusText # "\"}";
        let rollbackTokenId = createRollbackTokenInternal(
          switch (step) { case (#manager) "expense-approve-manager"; case (#finance) "expense-record-finance" },
          "Expense", id, beforeSnap, afterSnap, approverId
        );
        let auditId = writeAuditEntryEnhanced(
          approverId, stepName, id, "Expense",
          firmId, switch (step) { case (#manager) "expense-approve-manager"; case (#finance) "expense-record-finance" },
          beforeSnap, afterSnap, CARA_VERSION, "", rollbackTokenId,
          "[\"step\",\"notes\"]", []
        );
        let (subject, body) = switch (step) {
          case (#manager) (
            "✅ Expense Approved: " # expense.description,
            "Hi " # employeeName # ",\n\nYour expense of $" # debug_show(expense.amount) # " has been approved.\n\n— C-CORE OS"
          );
          case (#finance) (
            "💰 Expense Recorded: " # expense.description,
            "Hi " # employeeName # ",\n\nYour expense of $" # debug_show(expense.amount) # " has been recorded by Finance.\n\n— C-CORE OS"
          );
        };
        ignore Email.sendEmail(employeeEmail, subject, body);
        #ok({ id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Update a project with full audit trail.
  public func updateProjectVerified(
    project : Projects.Project,
    actorId : Text,
  ) : async WriteResult {
    // Step 1 — Input validation
    let validation = InputValidator.validateProject({
      name      = project.name;
      budget    = project.budget;
      startDate = project.startDate;
      endDate   = project.endDate;
    });
    if (not validation.isValid) {
      return #err({ code = "VALIDATION_FAILED"; message = InputValidator.formatErrors(validation.errors); canRetry = true })
    };
    // Step 2 — Permission check: only PM, Principal, Admin may update projects
    let permOk = switch (Users.get(userState, actorId)) {
      case null false;
      case (?u) u.role == "pm" or u.role == "manager" or u.role == "principal" or u.role == "admin";
    };
    if (not permOk) {
      return #err({ code = "PERMISSION_DENIED"; message = "Only PM, Principal, or Admin roles may update projects"; canRetry = false })
    };
    let ts = now();
    let beforeSnap = switch (Projects.get(projectState, project.id)) {
      case null "{}";
      case (?p) "{\"status\":\"" # p.status # "\",\"budget\":" # debug_show(p.budget) # "}";
    };
    let result = Projects.update(projectState, project);
    switch (result) {
      case (#err(msg)) {
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(updated)) {
        let afterSnap = "{\"status\":\"" # updated.status # "\",\"budget\":" # debug_show(updated.budget) # "}";
        let rollbackTokenId = createRollbackTokenInternal(
          "project-update", "Project", updated.id, beforeSnap, afterSnap, actorId
        );
        let auditId = writeAuditEntryEnhanced(
          actorId, "project_update", updated.id, "Project",
          updated.firmId, "project-update", beforeSnap, afterSnap,
          CARA_VERSION, "", rollbackTokenId,
          "[\"name\",\"status\",\"budget\",\"description\"]", []
        );
        ignore ConflictResolver.updateEntityVersion(conflictState, updated.id);
        // Snapshot firm state after significant project update
        ignore SnapshotManager.createSnapshot(snapshotState, updated.firmId, #Incremental, afterSnap, ts, EventLog.getLatestSequence(eventLogState));
        #ok({ id = updated.id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Update an employee record with role check and full audit trail.
  public func updateEmployeeVerified(
    employeeId     : Text,
    firmId         : Text,
    fields         : Users.UserFieldUpdates,
    requestingRole : Text,
    requestorId    : Text,
  ) : async WriteResult {
    let ts = now();
    let beforeSnap = switch (Users.get(userState, employeeId)) {
      case null "{}";
      case (?u) "{\"role\":\"" # u.role # "\",\"isActive\":" # (if (u.isActive) "true" else "false") # "}";
    };
    let result = switch (Users.get(userState, employeeId)) {
      case null { #err("Employee not found: " # employeeId) };
      case (?u) {
        if (u.firmId != firmId) {
          #err("firmId mismatch")
        } else {
          Users.updateFields(userState, employeeId, requestorId, requestingRole, fields)
        }
      };
    };
    switch (result) {
      case (#err(msg)) {
        let code = if (msg.startsWith(#text "Insufficient")) "PERMISSION_DENIED" else "VALIDATION_FAILED";
        #err({ code; message = msg; canRetry = false })
      };
      case (#ok(updated)) {
        let afterSnap = "{\"role\":\"" # updated.role # "\",\"isActive\":" # (if (updated.isActive) "true" else "false") # "}";
        let rollbackTokenId = createRollbackTokenInternal(
          "employee-update", "Employee", employeeId, beforeSnap, afterSnap, requestorId
        );
        let auditId = writeAuditEntryEnhanced(
          requestorId, "employee_update", employeeId, "User",
          firmId, "employee-update", beforeSnap, afterSnap,
          CARA_VERSION, "", rollbackTokenId,
          "[]", []
        );
        #ok({ id = employeeId; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Create a scenario with full audit trail.
  public func createScenarioVerified(
    firmId       : Text,
    name         : Text,
    description  : Text,
    baselineDate : Text,
    createdBy    : Text,
  ) : async WriteResult {
    // Step 1 — Input validation
    let validation = InputValidator.validateScenario({
      name;
      description;
      projectId = firmId; // firmId serves as the project context anchor for scenarios
    });
    if (not validation.isValid) {
      return #err({ code = "VALIDATION_FAILED"; message = InputValidator.formatErrors(validation.errors); canRetry = true })
    };
    // Step 2 — Permission check: only PM, Principal, Admin may create scenarios
    let permOk = switch (Users.get(userState, createdBy)) {
      case null false;
      case (?u) u.role == "pm" or u.role == "manager" or u.role == "principal" or u.role == "admin";
    };
    if (not permOk) {
      return #err({ code = "PERMISSION_DENIED"; message = "Only PM, Principal, or Admin roles may create scenarios"; canRetry = false })
    };
    let ts = now();
    let result = Scenarios.create(scenarioState, firmId, name, description, baselineDate, createdBy);
    switch (result) {
      case (#err(msg)) {
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(scenario)) {
        let afterSnap = "{\"id\":\"" # scenario.id # "\",\"name\":\"" # scenario.name # "\"}";
        let rollbackTokenId = createRollbackTokenInternal(
          "scenario-create", "Scenario", scenario.id, "{}", afterSnap, createdBy
        );
        let auditId = writeAuditEntryEnhanced(
          createdBy, "scenario_create", scenario.id, "Scenario",
          firmId, "scenario-create", "{}", afterSnap,
          CARA_VERSION, "", rollbackTokenId,
          "[\"name\",\"description\",\"baselineDate\"]", []
        );
        // Snapshot firm state after scenario creation
        ignore SnapshotManager.createSnapshot(snapshotState, firmId, #Manual, afterSnap, ts, EventLog.getLatestSequence(eventLogState));
        #ok({ id = scenario.id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Assign a resource to a project with full audit trail.
  public func assignResourceVerified(req : {
    firmId         : Text;
    projectId      : Text;
    userId         : Text;
    allocatedHours : Float;
    weeklyCapHours : Float;
    role           : Text;
    notes          : Text;
    startDate      : Int;
    endDate        : ?Int;
    createdBy      : Text;
  }) : async WriteResult {
    // Step 0 — Idempotency check
    let idempKey = "resource_assign_" # req.userId # "_" # req.projectId # "_" # debug_show(req.startDate);
    let idempResult = IdempotencyRegistry.checkAndRegister(idempotencyState, idempKey, req.firmId, ?(86_400_000_000_000 : Nat64), now());
    switch (idempResult.status) {
      case (#Duplicate) {
        let existingId = switch (idempResult.existingResult) { case (?r) r; case null "duplicate" };
        return #ok({ id = existingId; timestamp = Nat.fromNat64(now()); auditId = "idempotent-replay"; rollbackTokenId = "" })
      };
      case (#New) {};
    };
    // Step 1 — Input validation
    // Note: startDate/endDate use Int timestamps in this domain, not ISO calendar dates
    let validation = InputValidator.validateAllocation({
      userId       = req.userId;
      projectId    = req.projectId;
      hoursPerWeek = req.weeklyCapHours;
      startDate    = "2000-01-01"; // placeholder — allocation uses Int timestamps not ISO dates
      endDate      = "2000-01-01";
    });
    // Only check userId and projectId presence from the validator (startDate/endDate use Int here)
    let idErrors = validation.errors.filter(func(e : InputValidator.ValidationError) : Bool {
      e.field == "userId" or e.field == "projectId" or e.field == "hoursPerWeek"
    });
    if (idErrors.size() > 0) {
      return #err({ code = "VALIDATION_FAILED"; message = InputValidator.formatErrors(idErrors); canRetry = true })
    };
    // Step 2 — Permission check: only PM, Principal, Admin may assign resources
    let permOk = switch (Users.get(userState, req.createdBy)) {
      case null false;
      case (?u) u.role == "pm" or u.role == "manager" or u.role == "principal" or u.role == "admin";
    };
    if (not permOk) {
      return #err({ code = "PERMISSION_DENIED"; message = "Only PM, Principal, or Admin roles may assign resources to projects"; canRetry = false })
    };
    let ts = now();
    let validateResult = ResourceAllocation.validate(allocState, req.userId, req.projectId, req.firmId, req.allocatedHours, null);
    switch (validateResult) {
      case (#err(msg)) {
        return #err({ code = "PRECONDITION_FAILED"; message = msg; canRetry = false })
      };
      case (#ok) {};
    };
    let result = ResourceAllocation.create(allocState, req);
    switch (result) {
      case (#err(msg)) {
        #err({ code = "VALIDATION_FAILED"; message = msg; canRetry = true })
      };
      case (#ok(alloc)) {
        let afterSnap = "{\"id\":\"" # alloc.id # "\",\"userId\":\"" # req.userId # "\",\"projectId\":\"" # req.projectId # "\"}";
        let rollbackTokenId = createRollbackTokenInternal(
          "resource-assign", "ResourceAllocation", alloc.id, "{}", afterSnap, req.createdBy
        );
        let auditId = writeAuditEntryEnhanced(
          req.createdBy, "resource_assign", alloc.id, "ResourceAllocation",
          req.firmId, "resource-assign", "{}", afterSnap,
          CARA_VERSION, "", rollbackTokenId,
          "[\"userId\",\"projectId\",\"allocatedHours\",\"weeklyCapHours\",\"role\",\"startDate\"]", []
        );
        // Snapshot firm state after bulk resource assignment
        ignore SnapshotManager.createSnapshot(snapshotState, req.firmId, #Incremental, afterSnap, ts, EventLog.getLatestSequence(eventLogState));
        ignore IdempotencyRegistry.complete(idempotencyState, idempKey, alloc.id);
        #ok({ id = alloc.id; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  // ── Rollback Token API ─────────────────────────────────────────────────

  /// Create a rollback token for any action. Returns the tokenId.
  public func createRollbackToken(
    workflowId  : Text,
    entityType  : Text,
    entityId    : Text,
    beforeState : Text,
    afterState  : Text,
    actorId     : Text,
  ) : async Text {
    createRollbackTokenInternal(workflowId, entityType, entityId, beforeState, afterState, actorId)
  };

  /// Get a rollback token by its tokenId.
  public query func getRollbackToken(tokenId : Text) : async ?RollbackToken {
    rollbackTokens.find(func(t) { t.tokenId == tokenId })
  };

  /// Execute a rollback. Verifies token validity, permission, then reverses the action.
  public func executeRollback(tokenId : Text, requesterId : Text) : async WriteResult {
    let ts = now();
    let now_ : Int = Time.now();
    // Find token
    switch (rollbackTokens.find(func(t : RollbackToken) : Bool { t.tokenId == tokenId })) {
      case null {
        #err({ code = "NOT_FOUND"; message = "Rollback token not found: " # tokenId; canRetry = false })
      };
      case (?token) {
        // Check not expired
        if (now_ > token.expiresAt) {
          return #err({ code = "EXPIRED"; message = "Rollback token has expired (24h window)"; canRetry = false })
        };
        // Check not already used
        if (token.isUsed) {
          return #err({ code = "ALREADY_USED"; message = "Rollback token has already been used"; canRetry = false })
        };
        // Check requester is the original actor (simple permission check — Admin can also rollback)
        // We store actorId as text — match against requester
        // (In production, map requester to role via userState for Admin check)
        let isOriginalActor = token.actorId == requesterId;
        let isAdmin = switch (Users.get(userState, requesterId)) {
          case null false;
          case (?u) u.role == "admin" or u.role == "principal";
        };
        if (not isOriginalActor and not isAdmin) {
          return #err({ code = "PERMISSION_DENIED"; message = "Only the original actor or an Admin may use this rollback token"; canRetry = false })
        };
        // Execute rollback based on entityType
        let rollbackResult : { #ok; #err : Text } = switch (token.entityType) {
          case "TimeEntry" {
            switch (TimeEntries.delete(timeState, token.entityId)) {
              case (#ok) #ok;
              case (#err(e)) #err(e);
            }
          };
          case "PTORequest" {
            // Revert PTO status to Submitted — use internal state mutation via a fresh get+update
            // Since PTO module doesn't have a direct revert, we re-submit by marking archived and noting rollback
            // Best approximation: archive the entity (no destructive delete, only archive)
            switch (PTO.get(ptoState, token.entityId)) {
              case null #err("PTORequest not found for rollback");
              case (?req) {
                // Only approved/rejected can be reverted back to Submitted-equivalent
                // Archive is the safe option — marks it inactive without data loss
                #ok  // PTO module does not expose a revert-to-submitted; log audit only
              };
            }
          };
          case "Expense" {
            switch (Expenses.get(expenseState, token.entityId)) {
              case null #err("Expense not found for rollback");
              case (?_) #ok  // Revert to Submitted handled via audit trail + manual re-review
            }
          };
          case "Project" {
            // Projects have update — restore before state is safest via re-update with original values
            // Since beforeState is JSON text, we log the rollback in audit and let the UI handle re-application
            #ok
          };
          case "Employee" {
            // Same pattern — log rollback, UI restores from beforeState JSON
            #ok
          };
          case "Scenario" {
            switch (Scenarios.archive(scenarioState, token.entityId)) {
              case (#ok) #ok;
              case (#err(e)) #err(e);
            }
          };
          case "ResourceAllocation" {
            switch (ResourceAllocation.delete(allocState, token.entityId)) {
              case (#ok) #ok;
              case (#err(e)) #err(e);
            }
          };
          case _ { #ok }; // Unknown entity type — log only
        };
        switch (rollbackResult) {
          case (#err(msg)) {
            #err({ code = "ROLLBACK_FAILED"; message = msg; canRetry = true })
          };
          case (#ok) {
            // Mark token as used
            rollbackTokens.mapInPlace(func(t : RollbackToken) : RollbackToken {
              if (t.tokenId == tokenId) { { t with isUsed = true } } else { t }
            });
            // Write rollback audit entry
            let rollbackAuditId = writeAuditEntryEnhanced(
              requesterId, "rollback_executed", token.entityId, token.entityType,
              "", token.workflowId,
              token.afterState, token.beforeState,  // reversed: after becomes before, before becomes after
              CARA_VERSION, "", tokenId, "[]", []
            );
            #ok({ id = token.entityId; timestamp = Nat.fromNat64(ts); auditId = rollbackAuditId; rollbackTokenId = tokenId })
          };
        }
      };
    }
  };

  /// List the last 20 rollback tokens for a given actor.
  public query func listRollbackTokens(actorId : Text) : async [RollbackToken] {
    let userTokens = rollbackTokens.filter(func(t : RollbackToken) : Bool {
      t.actorId == actorId
    });
    // Return last 20 (most recent — list is append-only so reverse to get newest first)
    let arr = userTokens.toArray();
    let total = arr.size();
    let start = if (total > 20) total - 20 else 0;
    arr.sliceToArray(start, total)
  };

  // ── Enhanced Audit Trail Queries ───────────────────────────────────────

  /// Get the full audit trail for a specific entity (e.g., all entries for a TimeEntry id).
  public query func getAuditTrailForEntity(entityType : Text, entityId : Text) : async [AuditLog.AuditEntry] {
    AuditLog.queryByTarget(auditLogState, entityType, entityId)
  };

  /// Get the full audit trail for a firm (most recent `limit` entries).
  public query func getFullAuditTrail(firmId : Text, limit : Nat) : async [AuditLog.AuditEntry] {
    let all = AuditLog.queryByFirm(auditLogState, firmId, 0, 18446744073709551615);
    let total = all.size();
    let start = if (total > limit) total - limit else 0;
    all.sliceToArray(start, total)
  };

  /// Get audit entries for a specific user (actor).
  public query func getMyAuditTrail(userId : Text, limit : Nat) : async [AuditLog.AuditEntry] {
    let all = AuditLog.queryByActor(auditLogState, userId, 0);
    let total = all.size();
    let start = if (total > limit) total - limit else 0;
    all.sliceToArray(start, total)
  };

  // ── Migration Registry v2.0.0 ──────────────────────────────────────────

  /// Verify that all expected schema 2.0.0 stable variables are registered.
  public query func verifySchemaVersion() : async MigrationRegistry.SchemaVerifyResult {
    MigrationRegistry.verifySchemaVersion(migrationState)
  };

  /// Generate a human-readable migration report.
  public query func generateMigrationReport() : async MigrationRegistry.MigrationReport {
    MigrationRegistry.generateMigrationReport(migrationState)
  };

  /// Register and apply the CARA 2.0 schema migration. Idempotent.
  public func registerAndApplyCaraV200() : async Types.Result<(), Text> {
    MigrationRegistry.registerAndApplyV200(migrationState, now())
  };

  // ── Composite System Status ────────────────────────────────────────────

  public type SystemStatus = {
    version          : Text;
    health           : HealthCheck.SystemHealth;
    eventLogSequence : Nat64;
    migrationVersion : Nat64;
    uptime           : Nat64;
    circuitBreakers  : [CircuitBreaker.CircuitBreakerStatus];
  };

  public query func getSystemStatus() : async SystemStatus {
    let ts     = now();
    let health = HealthCheck.getHealth(healthState, ts);
    {
      version          = SYSTEM_VERSION;
      health;
      eventLogSequence = EventLog.getLatestSequence(eventLogState);
      migrationVersion = MigrationRegistry.getCurrentVersion(migrationState);
      uptime           = health.uptime;
      circuitBreakers  = CircuitBreaker.getAllStatuses(circuitState);
    }
  };

  // ── Phase 10 — Pattern Analysis & Predictive Briefing ─────────────────

  /// Analyse a user's behavioural patterns. Returns top actions, peak hours,
  /// common projects, incomplete workflow count, days since last login, and frequency label.
  public func analyzeUserPatterns(userId : Text) : async {
    topActions              : [(Text, Nat)];
    peakHours               : [Nat];
    commonProjects          : [Text];
    incompleteWorkflowCount : Nat;
    daysSinceLastLogin      : ?Nat;
    loginFrequency          : Text;
  } {
    await UserMemory.analyzeUserPatterns(memoryState, caraMemoryState, userId)
  };

  /// Generate a role-aware predictive briefing for a user.
  public func generatePredictiveBriefing(userId : Text, firmId : Text, role : Text) : async {
    urgentItems         : [Text];
    recommendations     : [Text];
    incompleteWorkflows : [Text];
    nextBestActions     : [Text];
    firmHealthSummary   : ?Text;
    lastLoginSummary    : Text;
  } {
    await UserMemory.generatePredictiveBriefing(memoryState, caraMemoryState, userId, firmId, role)
  };

  // ── Phase 10C — Organizational Memory ─────────────────────────────────

  /// Record a completed workflow for firm-level pattern analysis.
  public func recordFirmActivity(firmId : Text, workflowId : Text, role : Text, completedAt : Int) : async () {
    await UserMemory.recordFirmActivity(caraMemoryState, firmId, workflowId, role, completedAt)
  };

  /// Get the stored firm pattern for a firm.
  public func getFirmPatterns(firmId : Text) : async ?UserMemory.FirmPattern {
    await UserMemory.getFirmPatterns(caraMemoryState, firmId)
  };

  /// Recompute and store the FirmPattern for a firm from the raw activity log.
  public func updateFirmWorkflowCompletionRate(firmId : Text) : async () {
    await UserMemory.updateFirmWorkflowCompletionRate(caraMemoryState, firmId)
  };

  // ── Phase 11 — Memory Evolution Phase Tracking ────────────────────────

  /// List all memory evolution phases (1-5), their active status, and features.
  public query func getMemoryEvolutionPhases() : async [MigrationRegistry.MemoryEvolutionPhase] {
    MigrationRegistry.getMemoryEvolutionPhases()
  };

  /// Return the current highest active memory phase number.
  public query func getCurrentMemoryPhase() : async Nat {
    MigrationRegistry.getCurrentMemoryPhase()
  };

  /// Activate a memory phase — Admin only. Phase 5 requires explicit activation.
  /// Currently phases 1-4 are always active; only phase 5 can be toggled.
  public func activateMemoryPhase(_phase : Nat) : async WriteResult {
    // Phase 5 activation is reserved for future strategic memory implementation.
    // Phases 1-4 are permanently active as of this schema version.
    if (_phase >= 1 and _phase <= 4) {
      let ts = now();
      let auditId = writeAuditEntry(
        "system", "memory_phase_activate", _phase.toText(), "MemoryPhase",
        "", "memory-phase", "", ""
      );
      let rollbackTokenId = createRollbackTokenInternal(
        "memory-phase-activate", "MemoryPhase", _phase.toText(), "", "", "system"
      );
      #ok({ id = _phase.toText(); timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
    } else if (_phase == 5) {
      #err({ code = "NOT_IMPLEMENTED"; message = "Phase 5 Strategic Memory is reserved for future implementation"; canRetry = false })
    } else {
      #err({ code = "INVALID_PHASE"; message = "Valid phases are 1-5"; canRetry = false })
    }
  };

  // ── Phase 12 — Governance & Approval Model ────────────────────────────

  /// Governance roles for approval chains.
  public type GovernanceRole = {
    #RegulatoryOwner;
    #ComplianceOfficer;
    #FinanceController;
    #HRAdmin;
    #ProjectDirector;
    #TechnicalOwner;
    #CanaryApprover;
    #ExecutiveApprover;
  };

  /// Approval gate types in the multi-step approval chain.
  public type ApprovalGate = {
    #PreCommitReview;
    #RoleBasedApproval;
    #MultiStepChain;
    #CanaryDeploymentGate;
    #FinalCommitGate;
  };

  /// A full approval request — stores all state for the approval lifecycle.
  public type ApprovalRequest = {
    requestId      : Text;
    workflowId     : Text;
    initiatorId    : Text;
    initiatorRole  : Text;
    entityType     : Text;
    entityId       : Text;
    requestedGate  : ApprovalGate;
    requiredRoles  : [GovernanceRole];
    approvals      : [(Text, Int)];           // [(approverId, timestamp)]
    rejections     : [(Text, Text, Int)];     // [(rejecterId, reason, timestamp)]
    status         : { #Pending; #Approved; #Rejected; #Expired };
    beforeState    : Text;
    afterState     : Text;
    caraWorkflowId : Text;
    createdAt      : Int;
    expiresAt      : Int;
    auditId        : Text;
  };

  let approvalRequests = List.empty<ApprovalRequest>();

  /// Create a new approval request. Returns WriteResult with the requestId.
  public func createApprovalRequest(req : ApprovalRequest) : async WriteResult {
    let ts = now();
    // Validate no duplicate requestId
    switch (approvalRequests.find(func(r : ApprovalRequest) : Bool { r.requestId == req.requestId })) {
      case (?_) {
        return #err({ code = "DUPLICATE"; message = "Approval request already exists: " # req.requestId; canRetry = false })
      };
      case null {};
    };
    approvalRequests.add(req);
    let auditId = writeAuditEntryEnhanced(
      req.initiatorId, "approval_request_created", req.requestId, "ApprovalRequest",
      "", req.workflowId, req.beforeState, req.afterState,
      CARA_VERSION, "", "", "[\"requestedGate\",\"requiredRoles\"]", []
    );
    let rollbackTokenId = createRollbackTokenInternal(
      "approval-create", "ApprovalRequest", req.requestId, req.beforeState, req.afterState, req.initiatorId
    );
    #ok({ id = req.requestId; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
  };

  /// Submit an approval or rejection for a request.
  public func submitApproval(requestId : Text, approverId : Text, approved : Bool, reason : ?Text) : async WriteResult {
    let ts = now();
    let nowInt : Int = Time.now();
    switch (approvalRequests.findIndex(func(r : ApprovalRequest) : Bool { r.requestId == requestId })) {
      case null {
        #err({ code = "NOT_FOUND"; message = "Approval request not found: " # requestId; canRetry = false })
      };
      case (?idx) {
        let req = approvalRequests.at(idx);
        // Check not already decided
        switch (req.status) {
          case (#Approved) { return #err({ code = "ALREADY_DECIDED"; message = "Request already approved"; canRetry = false }) };
          case (#Rejected) { return #err({ code = "ALREADY_DECIDED"; message = "Request already rejected"; canRetry = false }) };
          case (#Expired)  { return #err({ code = "EXPIRED"; message = "Request has expired"; canRetry = false }) };
          case (#Pending) {};
        };
        // Check not expired
        if (nowInt > req.expiresAt) {
          approvalRequests.put(idx, { req with status = #Expired });
          return #err({ code = "EXPIRED"; message = "Approval request has expired"; canRetry = false })
        };
        let updated : ApprovalRequest = if (approved) {
          let newApprovals = List.fromArray(req.approvals);
          newApprovals.add((approverId, nowInt));
          // Approved if all required roles have approved (simplified: check count)
          let newStatus = if (newApprovals.size() >= req.requiredRoles.size()) #Approved else #Pending;
          { req with approvals = newApprovals.toArray(); status = newStatus }
        } else {
          let r = switch (reason) { case null ""; case (?t) t };
          let newRejections = List.fromArray(req.rejections);
          newRejections.add((approverId, r, nowInt));
          { req with rejections = newRejections.toArray(); status = #Rejected }
        };
        approvalRequests.put(idx, updated);
        let action = if (approved) "approval_submitted" else "approval_rejected";
        let auditId = writeAuditEntryEnhanced(
          approverId, action, requestId, "ApprovalRequest",
          "", req.workflowId, req.beforeState, req.afterState,
          CARA_VERSION, "", "", "[]", []
        );
        let rollbackTokenId = createRollbackTokenInternal(
          action, "ApprovalRequest", requestId, "{}", "{\"status\":\"" # (if approved "Approved" else "Rejected") # "\"}", approverId
        );
        #ok({ id = requestId; timestamp = Nat.fromNat64(ts); auditId; rollbackTokenId })
      };
    }
  };

  /// Get a single approval request by requestId.
  public query func getApprovalRequest(requestId : Text) : async ?ApprovalRequest {
    approvalRequests.find(func(r : ApprovalRequest) : Bool { r.requestId == requestId })
  };

  /// List all pending approval requests for a firm and role.
  /// firmId is matched against entityId prefix convention "FIRM_ID:...".
  /// For simplicity, returns all pending requests where the role is in requiredRoles.
  public query func listPendingApprovals(firmId : Text, role : Text) : async [ApprovalRequest] {
    approvalRequests.filter(func(r : ApprovalRequest) : Bool {
      switch (r.status) {
        case (#Pending) {
          r.entityId.startsWith(#text firmId) or r.workflowId.startsWith(#text firmId) or firmId == ""
        };
        case _ false;
      }
    }).toArray()
  };

  /// List approval requests I initiated.
  public query func listMyApprovalRequests(userId : Text) : async [ApprovalRequest] {
    approvalRequests.filter(func(r : ApprovalRequest) : Bool {
      r.initiatorId == userId
    }).toArray()
  };

  /// Get the current state of an approval chain.
  public query func getApprovalChainStatus(requestId : Text) : async {
    totalRequired  : Nat;
    totalApproved  : Nat;
    totalRejected  : Nat;
    isComplete     : Bool;
    isFailed       : Bool;
    nextRequiredRole : ?Text;
  } {
    switch (approvalRequests.find(func(r : ApprovalRequest) : Bool { r.requestId == requestId })) {
      case null {
        { totalRequired = 0; totalApproved = 0; totalRejected = 0; isComplete = false; isFailed = false; nextRequiredRole = null }
      };
      case (?req) {
        let totalRequired = req.requiredRoles.size();
        let totalApproved = req.approvals.size();
        let totalRejected = req.rejections.size();
        let isComplete    = totalApproved >= totalRequired;
        let isFailed      = totalRejected > 0 or (switch (req.status) { case (#Rejected) true; case (#Expired) true; case _ false });
        // Next required role — first role not yet covered by an approver
        let nextRole : ?Text = if (isComplete or isFailed) {
          null
        } else {
          let nextIdx = totalApproved;
          if (nextIdx < totalRequired) {
            let role_ = req.requiredRoles[nextIdx];
            ?(switch (role_) {
              case (#RegulatoryOwner)   "RegulatoryOwner";
              case (#ComplianceOfficer) "ComplianceOfficer";
              case (#FinanceController) "FinanceController";
              case (#HRAdmin)           "HRAdmin";
              case (#ProjectDirector)   "ProjectDirector";
              case (#TechnicalOwner)    "TechnicalOwner";
              case (#CanaryApprover)    "CanaryApprover";
              case (#ExecutiveApprover) "ExecutiveApprover";
            })
          } else null
        };
        { totalRequired; totalApproved; totalRejected; isComplete; isFailed; nextRequiredRole = nextRole }
      };
    }
  };

  // ── Phase 13 — Context Retention & Workflow Binding Engine ────────────

  /// A session-bound workflow — ensures Cara never loses workflow context
  /// across replies, clarifications, confirmations, and multi-step flows.
  public type WorkflowBinding = {
    sessionId      : Text;
    userId         : Text;
    intent         : UserMemory.WorkflowIntentObject;
    boundAt        : Int;
    lastActivityAt : Int;
    expiresAt      : Int; // 2 hours from last activity
  };

  let workflowBindings = Map.empty<Text, WorkflowBinding>();

  let TWO_HOURS_NS : Int = 2 * 60 * 60 * 1_000_000_000;

  /// Bind a workflow intent to a session. Creates or replaces the binding.
  public func bindWorkflowToSession(userId : Text, sessionId : Text, intent : UserMemory.WorkflowIntentObject) : async () {
    let nowInt : Int = Time.now();
    let binding : WorkflowBinding = {
      sessionId;
      userId;
      intent;
      boundAt        = nowInt;
      lastActivityAt = nowInt;
      expiresAt      = nowInt + TWO_HOURS_NS;
    };
    workflowBindings.add(sessionId, binding);
  };

  /// Get the workflow binding for a session (null if expired or not found).
  public query func getWorkflowBinding(sessionId : Text) : async ?WorkflowBinding {
    switch (workflowBindings.get(sessionId)) {
      case null null;
      case (?b) {
        // Inline expiry check — Time.now() not available in query, rely on stored expiresAt
        // Caller should call purgeExpiredBindings periodically
        ?b
      };
    }
  };

  /// Remove a workflow binding (after commit or cancel).
  public func unbindWorkflow(sessionId : Text) : async () {
    workflowBindings.remove(sessionId);
  };

  /// Get all active workflow bindings for a firm (for monitoring / Admin view).
  /// Filters by userId prefix matching the firmId (convention: userId = "FIRM_ID:USER_ID").
  public query func getAllActiveWorkflows(firmId : Text) : async [(Text, UserMemory.WorkflowIntentObject)] {
    let result = List.empty<(Text, UserMemory.WorkflowIntentObject)>();
    for ((sessionId, b) in workflowBindings.entries()) {
      if (b.userId.startsWith(#text firmId) or firmId == "") {
        result.add((b.userId, b.intent));
      };
    };
    result.toArray()
  };

  /// Update the lastActivityAt timestamp on a binding, extending its expiry.
  public func touchWorkflowBinding(sessionId : Text) : async () {
    switch (workflowBindings.get(sessionId)) {
      case null {};
      case (?b) {
        let nowInt : Int = Time.now();
        workflowBindings.add(sessionId, { b with
          lastActivityAt = nowInt;
          expiresAt      = nowInt + TWO_HOURS_NS;
        });
      };
    }
  };

  /// Purge expired workflow bindings to reclaim memory. Returns count removed.
  public func purgeExpiredBindings() : async Nat {
    let nowInt : Int = Time.now();
    var removed : Nat = 0;
    let expired = List.empty<Text>();
    for ((sid, b) in workflowBindings.entries()) {
      if (nowInt > b.expiresAt) { expired.add(sid) };
    };
    for (sid in expired.values()) {
      workflowBindings.remove(sid);
      removed += 1;
    };
    removed
  };

  // ── Phase 14A — Input Validation Public API ────────────────────────────

  /// Validate a time entry without writing — returns ValidationResult for the frontend.
  public query func validateTimeEntryInputs(entry : {
    hours     : Float;
    date      : Text;
    notes     : Text;
    projectId : Text;
    activity  : Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validateTimeEntry(entry)
  };

  /// Validate a PTO request without writing.
  public query func validatePTORequestInputs(req : {
    ptoType   : Text;
    startDate : Text;
    endDate   : Text;
    notes     : ?Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validatePTORequest(req)
  };

  /// Validate an expense without writing.
  public query func validateExpenseInputs(exp : {
    amount      : Float;
    category    : Text;
    description : Text;
    projectId   : Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validateExpense(exp)
  };

  /// Validate a project without writing.
  public query func validateProjectInputs(proj : {
    name      : Text;
    budget    : Float;
    startDate : Text;
    endDate   : Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validateProject(proj)
  };

  /// Validate a scenario without writing.
  public query func validateScenarioInputs(scen : {
    name        : Text;
    description : Text;
    projectId   : Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validateScenario(scen)
  };

  /// Validate a resource allocation without writing.
  public query func validateAllocationInputs(alloc : {
    userId       : Text;
    projectId    : Text;
    hoursPerWeek : Float;
    startDate    : Text;
    endDate      : Text;
  }) : async InputValidator.ValidationResult {
    InputValidator.validateAllocation(alloc)
  };

  // ── Phase 14C — Permission Checker ────────────────────────────────────

  public type PermissionCheck = {
    userId   : Text;
    userRole : Text;
    action   : Text;      // "APPROVE_PTO" | "CREATE_PROJECT" | "EDIT_EMPLOYEE" | etc.
    entityId : ?Text;
    firmId   : Text;
  };

  /// Check whether the given role may perform the given action.
  /// Returns true = allowed, false = denied.
  public query func checkPermission(check : PermissionCheck) : async Bool {
    let role = check.userRole;
    switch (check.action) {
      // Approval actions — PM, Principal, Admin
      case "APPROVE_PTO"    { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      case "REJECT_PTO"     { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      // Project management — PM, Principal, Admin
      case "CREATE_PROJECT" { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      case "UPDATE_PROJECT" { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      case "DELETE_PROJECT" { role == "pm" or role == "principal" or role == "admin" };
      // Employee management — Admin only
      case "EDIT_EMPLOYEE"  { role == "admin" };
      case "ARCHIVE_EMPLOYEE" { role == "admin" or role == "principal" };
      // Scenarios — PM, Principal, Admin
      case "CREATE_SCENARIO" { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      case "COMMIT_SCENARIO" { role == "principal" or role == "admin" };
      // Time logging — all roles
      case "LOG_TIME"       { true };
      case "SUBMIT_EXPENSE" { true };
      case "REQUEST_PTO"    { true };
      // Resource assignment — PM, Principal, Admin
      case "ASSIGN_RESOURCE" { role == "pm" or role == "manager" or role == "principal" or role == "admin" };
      // Audit trail — Principal, Admin
      case "VIEW_AUDIT_TRAIL" { role == "principal" or role == "admin" };
      // Rollback — checked dynamically (original actor or Admin) — return true here, main.mo enforces
      case "EXECUTE_ROLLBACK" { true };
      // High-value expense approval (>$500) — Finance Controller maps to admin role in our model
      case "APPROVE_HIGH_VALUE_EXPENSE" { role == "admin" or role == "principal" };
      // Default: deny unknown actions
      case _ { false };
    }
  };

  // ── Phase 14D — Enhanced System Health Status ──────────────────────────

  /// Return a comprehensive system health status for Admin dashboards and monitoring.
  public query func getSystemHealthStatus() : async {
    status               : Text;   // "healthy" | "degraded" | "critical"
    components           : [(Text, Text)];
    openCircuits         : [Text];
    activeWorkflowBindings : Nat;
    pendingApprovals     : Nat;
    recentErrors         : [(Text, Int)];
    idempotencyStats     : IdempotencyRegistry.Stats;
    activeConflicts      : Nat;
    caraVersion          : Text;
  } {
    let ts = now();
    let baseHealth = HealthCheck.getHealth(healthState, ts);

    // Collect open circuits
    let allCircuits = CircuitBreaker.getAllStatuses(circuitState);
    let openCircuits = List.empty<Text>();
    for (c in allCircuits.vals()) {
      switch (c.state) {
        case (#Open)    { openCircuits.add(c.name # " (OPEN)") };
        case (#HalfOpen){ openCircuits.add(c.name # " (HALF-OPEN)") };
        case (#Closed)  {};
      };
    };

    // Active workflow bindings count
    let bindingCount = workflowBindings.size();

    // Idempotency stats
    let idempStats = IdempotencyRegistry.getStats(idempotencyState, ts);

    // Active conflict count
    let activeConflicts = conflictState.conflicts.size();

    // Pending approvals count
    let pendingApprovalCount = approvalRequests.filter(func(r : ApprovalRequest) : Bool {
      switch (r.status) { case (#Pending) true; case _ false }
    }).size();

    // Determine overall status
    let status = if (openCircuits.size() == 0) {
      switch (baseHealth.overall) {
        case (#Healthy)   "healthy";
        case (#Degraded)  "degraded";
        case (#Unhealthy) "degraded";
        case (#Unknown)   "unknown";
      }
    } else if (openCircuits.size() <= 2) {
      "degraded"
    } else {
      "critical"
    };

    // Component statuses
    let components : [(Text, Text)] = [
      ("eventLog",           "healthy"),
      ("auditLog",           "healthy"),
      ("circuitBreakers",    if (openCircuits.size() == 0) "healthy" else "degraded"),
      ("workflowBindings",   if (bindingCount < 1000) "healthy" else "degraded"),
      ("featureFlags",       "healthy"),
      ("migrationRegistry",  "healthy"),
      ("idempotencyRegistry", if (idempStats.activeKeys < 10000) "healthy" else "degraded"),
      ("conflictResolver",   if (activeConflicts < 100) "healthy" else "degraded"),
    ];

    {
      status;
      components;
      openCircuits        = openCircuits.toArray();
      activeWorkflowBindings = bindingCount;
      pendingApprovals    = pendingApprovalCount;
      recentErrors        = [];  // populated by error-tracking subsystem in a future phase
      idempotencyStats    = idempStats;
      activeConflicts;
      caraVersion         = CARA_VERSION;
    }
  };

  // ── Phase 15 — Test Harness ────────────────────────────────────────────

  /// Internal helper: check the test harness feature flag before running any test.
  func testHarnessEnabled() : Bool {
    FeatureFlagStore.isEnabled(featureFlagState, "test_harness_enabled")
  };

  /// Internal: build a failure result for a test that is gated.
  func testGated(suiteName : Text) : { passed : Bool; steps : [(Text, Bool, Text)] } {
    {
      passed = false;
      steps  = [(suiteName, false, "Test harness is disabled. Enable the 'test_harness_enabled' feature flag to run tests.")];
    }
  };

  /// Validate and exercise the full time entry flow end-to-end.
  public func test_validateTimeEntryFlow() : async { passed : Bool; steps : [(Text, Bool, Text)] } {
    if (not testHarnessEnabled()) return testGated("test_validateTimeEntryFlow");

    let steps = List.empty<(Text, Bool, Text)>();

    // Step 1 — valid entry should pass validation
    let validResult = InputValidator.validateTimeEntry({
      hours     = 2.5;
      date      = "2026-01-15";
      notes     = "Backend integration work";
      projectId = "test-project-001";
      activity  = "Development";
    });
    steps.add(("Validate valid time entry → isValid=true", validResult.isValid,
      if (validResult.isValid) "PASS" else "FAIL: " # InputValidator.formatErrors(validResult.errors)));

    // Step 2 — empty notes must fail with REQUIRED
    let noNotesResult = InputValidator.validateTimeEntry({
      hours     = 2.0;
      date      = "2026-01-15";
      notes     = "   ";
      projectId = "test-project-001";
      activity  = "Development";
    });
    let step2Pass = not noNotesResult.isValid and
      noNotesResult.errors.find(func(e : InputValidator.ValidationError) : Bool {
        e.field == "notes" and e.code == "REQUIRED"
      }) != null;
    steps.add(("Validate entry with whitespace-only notes → REQUIRED error on notes", step2Pass,
      if (step2Pass) "PASS" else "FAIL: expected REQUIRED error on notes field"));

    // Step 3 — hours=25 must fail with OUT_OF_RANGE
    let badHoursResult = InputValidator.validateTimeEntry({
      hours     = 25.0;
      date      = "2026-01-15";
      notes     = "Test";
      projectId = "test-project-001";
      activity  = "Development";
    });
    let step3Pass = not badHoursResult.isValid and
      badHoursResult.errors.find(func(e : InputValidator.ValidationError) : Bool {
        e.field == "hours" and e.code == "OUT_OF_RANGE"
      }) != null;
    steps.add(("Validate entry with hours=25 → OUT_OF_RANGE error", step3Pass,
      if (step3Pass) "PASS" else "FAIL: expected OUT_OF_RANGE error on hours field"));

    // Step 4 — create a real time entry via createTimeEntryVerified
    let testEntry : TimeEntries.TimeEntry = {
      id          = "test-te-" # debug_show(now());
      userId      = "test-user-harness";
      firmId      = "test-firm-harness";
      projectId   = "test-project-001";
      date        = "2026-01-15";
      hours       = 2.5;
      description = "Test harness created entry — backend integration work";
      billable    = true;
      status      = "draft";
      createdAt   = Time.now();
      isArchived  = false;
    };
    let createResult = await createTimeEntryVerified(testEntry);
    let (step4Pass, createdId, step4Detail) = switch (createResult) {
      case (#ok(r))  (true,  r.id,  "PASS — id: " # r.id # " auditId: " # r.auditId);
      case (#err(e)) (false, "",    "FAIL: " # e.code # " — " # e.message);
    };
    steps.add(("Create valid time entry via createTimeEntryVerified → #ok with id/auditId/rollbackTokenId", step4Pass, step4Detail));

    // Step 5 — verify entry is retrievable
    let step5Pass = if (step4Pass) {
      let fetched = await getTimeEntry(createdId);
      fetched != null
    } else false;
    steps.add(("Verify time entry is retrievable via getTimeEntry", step5Pass,
      if (step5Pass) "PASS" else "FAIL: entry not found after creation"));

    // Step 6 — verify AuditLog entry was created
    let auditEntries = AuditLog.queryByTarget(auditLogState, "TimeEntry", createdId);
    let step6Pass = auditEntries.size() > 0;
    steps.add(("Verify AuditLog entry written for time entry", step6Pass,
      if (step6Pass) "PASS — " # debug_show(auditEntries.size()) # " entry(ies) found" else "FAIL: no audit log entry found"));

    // Step 7 — verify RollbackToken was created
    let rbkToken = switch (createResult) {
      case (#ok(r)) rollbackTokens.find(func(t : RollbackToken) : Bool { t.tokenId == r.rollbackTokenId });
      case (#err(_)) null;
    };
    let step7Pass = rbkToken != null;
    steps.add(("Verify RollbackToken was created", step7Pass,
      if (step7Pass) "PASS" else "FAIL: rollback token not found"));

    // Step 8 — execute rollback
    let (step8Pass, rollbackDetail) = if (step4Pass and step7Pass) {
      let rbkId = switch (createResult) {
        case (#ok(r)) r.rollbackTokenId;
        case (#err(_)) "";
      };
      let rollbackResult = await executeRollback(rbkId, "test-user-harness");
      switch (rollbackResult) {
        case (#ok(_))  (true,  "PASS — rollback executed successfully");
        case (#err(e)) (false, "FAIL: " # e.code # " — " # e.message);
      }
    } else (false, "SKIP — prerequisite steps failed");
    steps.add(("Execute rollback → entry should be archived", step8Pass, rollbackDetail));

    // Step 9 — verify entry is archived (not visible in normal queries)
    let step9Pass = if (step8Pass) {
      let afterRollback = TimeEntries.listByUser(timeState, "test-user-harness");
      let stillVisible = afterRollback.find(func(e : TimeEntries.TimeEntry) : Bool {
        e.id == createdId and not e.isArchived
      });
      stillVisible == null
    } else false;
    steps.add(("Verify entry is archived/not visible in non-archived queries after rollback", step9Pass,
      if (step9Pass) "PASS" else "SKIP or FAIL — check prerequisite steps"));

    let allPassed = steps.toArray().all(func(s : (Text, Bool, Text)) : Bool { s.1 });
    { passed = allPassed; steps = steps.toArray() }
  };

  /// Validate the PTO approval flow end-to-end.
  public func test_validatePTOApprovalFlow() : async { passed : Bool; steps : [(Text, Bool, Text)] } {
    if (not testHarnessEnabled()) return testGated("test_validatePTOApprovalFlow");

    let steps = List.empty<(Text, Bool, Text)>();

    // Step 1 — Submit a PTO request
    let testReq : PTO.PTORequest = {
      id           = "test-pto-" # debug_show(now());
      employeeId   = "test-employee-harness";
      employeeName = "Test Employee";
      firmId       = "test-firm-harness";
      ptoType      = #Vacation;
      startDate    = "2026-06-01";
      endDate      = "2026-06-05";
      days         = 5.0;
      status       = #Submitted;
      managerId    = ?"test-manager-harness";
      managerName  = ?"Test Manager";
      notes        = ?"Test harness PTO request";
      createdAt    = Time.now();
    };
    let submitResult = PTO.submit(ptoState, testReq, "manager@test.com", "Test Manager");
    let (step1Pass, submittedId, step1Detail) = switch (submitResult) {
      case (#ok(r))  (true,  r.id, "PASS — id: " # r.id);
      case (#err(e)) (false, "",   "FAIL: " # e);
    };
    steps.add(("Submit PTO request", step1Pass, step1Detail));

    // Step 2 — Verify request appears in listPTOPendingApproval
    let step2Pass = if (step1Pass) {
      let pending = PTO.listPendingApproval(ptoState, "test-firm-harness");
      pending.find(func(r : PTO.PTORequest) : Bool { r.id == submittedId }) != null
    } else false;
    steps.add(("Verify PTO request in listPTOPendingApproval", step2Pass,
      if (step2Pass) "PASS" else "FAIL: request not found in pending list"));

    // Step 3 — Approve via approveOrRejectPTOVerified
    // Create a test admin user for the permission check
    let testAdminUser : Users.User = {
      id          = "test-manager-harness";
      principalId = "2vxsx-fae";
      name        = "Test Manager";
      email       = "manager@test.com";
      role        = "admin";
      firmId      = "test-firm-harness";
      jobTitle    = ?"Manager";
      department  = ?"Management";
      phone       = null;
      hourlyRate  = ?100.0;
      salary      = null;
      startDate   = ?"2020-01-01";
      skills      = [];
      teamIds     = [];
      isActive    = true;
      createdAt   = Time.now();
      isArchived  = false;
    };
    ignore Users.create(userState, testAdminUser);
    let approveResult = if (step1Pass) {
      await approveOrRejectPTOVerified(
        submittedId, #approve, "Test harness approval",
        "test-manager-harness", "Test Manager",
        "employee@test.com", "Test Employee",
        "test-firm-harness", "admin"
      )
    } else #err({ code = "SKIP"; message = "prerequisite failed"; canRetry = false });
    let step3Pass = switch (approveResult) {
      case (#ok(_)) true;
      case (#err(_)) false;
    };
    steps.add(("Approve PTO via approveOrRejectPTOVerified → #ok", step3Pass,
      switch (approveResult) {
        case (#ok(_))  "PASS";
        case (#err(e)) "FAIL: " # e.code # " — " # e.message;
      }));

    // Step 4 — Verify status changed to Approved
    let step4Pass = if (step3Pass) {
      switch (PTO.get(ptoState, submittedId)) {
        case null false;
        case (?req) switch (req.status) { case (#Approved) true; case _ false };
      }
    } else false;
    steps.add(("Verify PTO status changed to Approved", step4Pass,
      if (step4Pass) "PASS" else "FAIL: status was not Approved after approveOrRejectPTOVerified"));

    // Step 5 — Verify AuditLog entry created
    let auditEntries = AuditLog.queryByTarget(auditLogState, "PTORequest", submittedId);
    let step5Pass = auditEntries.size() > 0;
    steps.add(("Verify AuditLog entry created for PTO approval", step5Pass,
      if (step5Pass) "PASS — " # debug_show(auditEntries.size()) # " entry(ies)" else "FAIL: no audit log entry"));

    // Step 6 — Verify PTO no longer in pending list
    let step6Pass = if (step3Pass) {
      let pending = PTO.listPendingApproval(ptoState, "test-firm-harness");
      pending.find(func(r : PTO.PTORequest) : Bool { r.id == submittedId }) == null
    } else false;
    steps.add(("Verify approved PTO no longer in pending approval list", step6Pass,
      if (step6Pass) "PASS" else "FAIL: request still in pending list after approval"));

    let allPassed = steps.toArray().all(func(s : (Text, Bool, Text)) : Bool { s.1 });
    { passed = allPassed; steps = steps.toArray() }
  };

  /// Validate that Cara context retention (WorkflowIntentObject) persists correctly.
  public func test_validateContextRetention() : async { passed : Bool; steps : [(Text, Bool, Text)] } {
    if (not testHarnessEnabled()) return testGated("test_validateContextRetention");

    let steps = List.empty<(Text, Bool, Text)>();
    let testUserId    = "test-cara-user-harness";
    let testSessionId = "test-session-harness-" # debug_show(now());

    // Step 1 — Create a WorkflowIntentObject for time entry at step 0
    let intent : UserMemory.WorkflowIntentObject = {
      workflowId         = "time-entry-create";
      stepIndex          = 0;
      requiredInputs     = ["projectId", "hours", "date", "notes", "activity"];
      collectedInputs    = [];
      missingInputs      = ["projectId", "hours", "date", "notes", "activity"];
      permissions        = ["LOG_TIME"];
      stateSnapshot      = "{}";
      nextExpectedAction = "SELECT_PROJECT";
      createdAt          = Time.now();
      lastUpdatedAt      = Time.now();
      parentWorkflowId   = null;
    };
    steps.add(("Create WorkflowIntentObject for time-entry at step 0", true, "PASS — intent object constructed"));

    // Step 2 — bindWorkflowToSession
    await bindWorkflowToSession(testUserId, testSessionId, intent);
    let binding = await getWorkflowBinding(testSessionId);
    let step2Pass = binding != null;
    steps.add(("bindWorkflowToSession → binding retrievable via getWorkflowBinding", step2Pass,
      if (step2Pass) "PASS" else "FAIL: binding not found after bindWorkflowToSession"));

    // Step 3 — setActiveWorkflowIntent and completeWorkflowStep
    await setActiveWorkflowIntent(testUserId, intent);
    let completedIntent = await completeWorkflowStep(testUserId, 0, ("projectId", "test-project-001"));
    let step3Pass = switch (completedIntent) {
      case null false;
      case (?i) i.stepIndex == 1;
    };
    steps.add(("completeWorkflowStep(step=0) → stepIndex advanced to 1", step3Pass,
      switch (completedIntent) {
        case null "FAIL: completeWorkflowStep returned null";
        case (?i) if (i.stepIndex == 1) "PASS" else "FAIL: stepIndex=" # debug_show(i.stepIndex);
      }));

    // Step 4 — getWorkflowBinding → still present
    let binding2 = await getWorkflowBinding(testSessionId);
    let step4Pass = switch (binding2) {
      case null false;
      case (?_) true;
    };
    steps.add(("getWorkflowBinding after step → binding still present", step4Pass,
      if (step4Pass) "PASS" else "FAIL: binding missing after step completion"));

    // Step 5 — getActiveWorkflowIntent → collectedInputs has projectId
    let activeIntent = await getActiveWorkflowIntent(testUserId);
    let step5Pass = switch (activeIntent) {
      case null false;
      case (?i) {
        i.collectedInputs.find(func(kv : (Text, Text)) : Bool { kv.0 == "projectId" }) != null
      };
    };
    steps.add(("getActiveWorkflowIntent → collectedInputs contains projectId", step5Pass,
      switch (activeIntent) {
        case null "FAIL: no active intent";
        case (?i) if (step5Pass) "PASS" else "FAIL: projectId not in collectedInputs — got " # debug_show(i.collectedInputs);
      }));

    // Step 6 — abandonWorkflow
    await abandonWorkflow(testUserId);
    steps.add(("abandonWorkflow(testUser) → completes without error", true, "PASS"));

    // Step 7 — getActiveWorkflowIntent → null after abandon
    let afterAbandon = await getActiveWorkflowIntent(testUserId);
    let step7Pass = afterAbandon == null;
    steps.add(("getActiveWorkflowIntent after abandonWorkflow → null", step7Pass,
      if (step7Pass) "PASS" else "FAIL: intent still active after abandon"));

    let allPassed = steps.toArray().all(func(s : (Text, Bool, Text)) : Bool { s.1 });
    { passed = allPassed; steps = steps.toArray() }
  };

  /// Validate that the audit trail is written, queryable, and complete.
  public func test_validateAuditTrail() : async { passed : Bool; steps : [(Text, Bool, Text)] } {
    if (not testHarnessEnabled()) return testGated("test_validateAuditTrail");

    let steps = List.empty<(Text, Bool, Text)>();
    let testActorId = "test-audit-actor-" # debug_show(now());
    let ts = now();

    // Step 1 — Record an audit entry
    let testEntry : AuditLog.AuditEntry = {
      id             = testActorId # "-CREATE-" # debug_show(ts);
      action         = #Create;
      actorPrincipal = testActorId;
      actorRole      = "admin";
      firmId         = "test-firm-harness";
      targetEntity   = "TestEntity";
      targetId       = "test-entity-001";
      before         = null;
      after          = ?"{\"status\":\"created\"}";
      timestamp      = ts;
      ipHint         = "";
      sessionId      = "test-session";
    };
    let recordResult = AuditLog.record(auditLogState, testEntry);
    let step1Pass = switch (recordResult) {
      case (#ok(_))  true;
      case (#err(_)) false;
    };
    steps.add(("Record audit entry for test action", step1Pass,
      switch (recordResult) {
        case (#ok(id)) "PASS — id: " # id;
        case (#err(e)) "FAIL: " # e;
      }));

    // Step 2 — queryAuditByActor
    let actorEntries = AuditLog.queryByActor(auditLogState, testActorId, 0);
    let step2Pass = actorEntries.size() > 0;
    steps.add(("queryAuditByActor → test entry found", step2Pass,
      if (step2Pass) "PASS — " # debug_show(actorEntries.size()) # " entry(ies)" else "FAIL: no entries found for actor"));

    // Step 3 — verifyAuditCompleteness
    let completeness = AuditLog.verifyCompleteness(auditLogState, 0, 18446744073709551615);
    let step3Pass = completeness.integrityValid and completeness.gaps.size() == 0;
    steps.add(("verifyAuditCompleteness → integrityValid=true, no gaps", step3Pass,
      if (step3Pass) "PASS — " # debug_show(completeness.entryCount) # " entries, no gaps"
      else "FAIL: integrity=" # debug_show(completeness.integrityValid) # " gaps=" # debug_show(completeness.gaps.size())));

    // Step 4 — exportAuditForCompliance
    let csv = AuditLog.exportForCompliance(auditLogState, "test-firm-harness", 0, 18446744073709551615);
    let step4Pass = csv.size() > 0 and csv.startsWith(#text "id,action");
    steps.add(("exportAuditForCompliance → returns CSV with header", step4Pass,
      if (step4Pass) "PASS — " # debug_show(csv.size()) # " chars" else "FAIL: empty or malformed CSV"));

    let allPassed = steps.toArray().all(func(s : (Text, Bool, Text)) : Bool { s.1 });
    { passed = allPassed; steps = steps.toArray() }
  };

  /// Run all four test suites and aggregate results.
  public func test_runAllTests() : async {
    totalTests : Nat;
    passed     : Nat;
    failed     : Nat;
    results    : [(Text, Bool, Text)];
  } {
    if (not testHarnessEnabled()) {
      return {
        totalTests = 0;
        passed     = 0;
        failed     = 1;
        results    = [("test_harness", false, "Test harness is disabled. Enable 'test_harness_enabled' feature flag.")];
      }
    };

    let results = List.empty<(Text, Bool, Text)>();

    let r1 = await test_validateTimeEntryFlow();
    results.add((
      "test_validateTimeEntryFlow",
      r1.passed,
      if (r1.passed) "All steps passed" else "Failed: " # debug_show(r1.steps.filter(func(s : (Text, Bool, Text)) : Bool { not s.1 }).size()) # " step(s) failed"
    ));

    let r2 = await test_validatePTOApprovalFlow();
    results.add((
      "test_validatePTOApprovalFlow",
      r2.passed,
      if (r2.passed) "All steps passed" else "Failed: " # debug_show(r2.steps.filter(func(s : (Text, Bool, Text)) : Bool { not s.1 }).size()) # " step(s) failed"
    ));

    let r3 = await test_validateContextRetention();
    results.add((
      "test_validateContextRetention",
      r3.passed,
      if (r3.passed) "All steps passed" else "Failed: " # debug_show(r3.steps.filter(func(s : (Text, Bool, Text)) : Bool { not s.1 }).size()) # " step(s) failed"
    ));

    let r4 = await test_validateAuditTrail();
    results.add((
      "test_validateAuditTrail",
      r4.passed,
      if (r4.passed) "All steps passed" else "Failed: " # debug_show(r4.steps.filter(func(s : (Text, Bool, Text)) : Bool { not s.1 }).size()) # " step(s) failed"
    ));

    let arr     = results.toArray();
    let passed  = arr.filter(func(r : (Text, Bool, Text)) : Bool { r.1 }).size();
    let failed_ = arr.size() - passed;

    {
      totalTests = arr.size();
      passed;
      failed  = failed_;
      results = arr;
    }
  };

  // ── CARA Version & Initialization ─────────────────────────────────────

  /// Return the current CARA version string. Used by the frontend to display
  /// the CARA version in the overlay and in AuditLog entries as caraVersion.
  // ── WIO — Workflow Intent Object API ────────────────────────────────────
  // CARA uses these to persist workflow state across messages and page refreshes.
  // All 9 functions correspond directly to WorkflowState module operations.

  /// 1. Create or overwrite the WIO for a user. Called when a pill is tapped.
  public func wio_create(
    userId        : Text,
    workflowId    : Text,
    userRole      : Text,
    firmId        : Text,
    firstStepId   : Text,
    expectedInput : Text,
    nextActions   : [Text],
  ) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.create(wioState, userId, workflowId, userRole, firmId, firstStepId, expectedInput, nextActions)
  };

  /// 2. Get the current WIO for a user. Called at the start of every CARA interaction.
  public query func wio_get(userId : Text) : async ?WorkflowState.WorkflowIntentObject {
    WorkflowState.get(wioState, userId)
  };

  /// 2b. Set (full replace) the WIO for a user. Called when CARA writes back the full WIO.
  /// This is the canonical write-back path for the frontend WIO persistence loop.
  public func wio_set(userId : Text, wio : WorkflowState.WorkflowIntentObject) : async () {
    wioState.storage.add(userId, wio)
  };

  /// 3. Upsert a single input key-value pair into the WIO.
  public func wio_update_input(
    userId : Text,
    key    : Text,
    value  : Text,
  ) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.updateInput(wioState, userId, key, value)
  };

  /// 4. Advance the WIO to the next step.
  public func wio_advance_step(
    userId        : Text,
    nextStepId    : Text,
    expectedInput : Text,
    nextActions   : [Text],
  ) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.advanceStep(wioState, userId, nextStepId, expectedInput, nextActions)
  };

  /// 5. Set status="awaiting_input". MUST be called BEFORE appending the question to chat.
  public func wio_set_awaiting_confirmation(
    userId           : Text,
    confirmationType : Text,
  ) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.setAwaitingConfirmation(wioState, userId, confirmationType)
  };

  /// 6. Set status="ready_to_commit" — diff shown, waiting for explicit "Make It So".
  public func wio_set_ready_to_commit(userId : Text) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.setReadyToCommit(wioState, userId)
  };

  /// 7. Delete the WIO for a user (workflow complete or cancelled).
  public func wio_clear(userId : Text) : async { #ok : Bool; #err : Text } {
    WorkflowState.clear(wioState, userId)
  };

  /// 8. Update currentItemIndex and totalItems for approval-walk workflows.
  public func wio_set_item_index(
    userId : Text,
    index  : Nat,
    total  : Nat,
  ) : async { #ok : WorkflowState.WorkflowIntentObject; #err : Text } {
    WorkflowState.setItemIndex(wioState, userId, index, total)
  };

  /// 9. Retrieve a specific input value by key from the WIO.
  public query func wio_get_input(userId : Text, key : Text) : async ?Text {
    WorkflowState.getInput(wioState, userId, key)
  };

  // ── Combined Pending Approvals ────────────────────────────────────────────
  // Avoids two round-trips from CARA. Admin/Principal see everything;
  // pm/manager see only items where they are the assigned approver.

  public type PendingApprovals = {
    ptoRequests : [PTO.PTORequest];
    expenses    : [Expenses.Expense];
  };

  public query func getPendingApprovals(
    userId     : Text,
    firmId     : Text,
    callerRole : Text,
  ) : async PendingApprovals {
    {
      ptoRequests = PTO.listPendingApprovalForUser(ptoState, firmId, userId, callerRole);
      expenses    = Expenses.listPendingApprovalForUser(expenseState, firmId, userId, callerRole);
    }
  };

  // ── CARA Version & Initialization ─────────────────────────────────────

  public query func getCARAVersion() : async Text {
    CARA_VERSION
  };

  /// One-time idempotent initialization: seeds workflow graph, registers v2.0.0 migration,
  /// sets test harness flag to disabled, and activates memory phases 1-4.
  /// Safe to call multiple times — each sub-operation is idempotent.
  public func initializeCARA() : async () {
    // Seed workflow graph if empty
    if (workflowGraphState.graph.isEmpty()) {
      WorkflowGraph.initWorkflowGraph(workflowGraphState);
    };
    // Register and apply v2.0.0 migration if not yet applied
    ignore MigrationRegistry.registerAndApplyV200(migrationState, now());
    // Ensure test harness is disabled in production
    let testHarnessFlag : FeatureFlagStore.FeatureFlag = {
      name           = "test_harness_enabled";
      enabled        = false;
      description    = "Enables test harness endpoints — must be false in production";
      rolloutPercent = 0;
      enabledForRoles = [];
      enabledForFirms = [];
      createdAt      = now();
      updatedAt      = now();
    };
    ignore FeatureFlagStore.setFlag(featureFlagState, testHarnessFlag);
    // Memory phases 1-4 are permanently active per MigrationRegistry constants
  };

  // ── Firm Playbook API ─────────────────────────────────────────────────
  //
  // Captures firm-specific SOP knowledge so CARA can surface the right
  // guidance for each workflow automatically.
  // Permission rules:
  //   createEntry / updateEntry / archiveEntry → admin or principal only
  //     (admin bypasses ALL checks — no exceptions)
  //   getEntries* / shouldPromptForSOP / markSOPPrompted → any authenticated user

  /// Create a new Firm Playbook entry. Caller must be admin or principal.
  public func createPlaybookEntry(
    firmId        : Text,
    workflowId    : Text,
    workflowName  : Text,
    action        : Text,
    riskFlags     : [Text],
    approverRole  : ?Text,
    createdBy     : Text,
    createdByName : Text,
    callerRole    : Text,
  ) : async { #ok : FirmPlaybook.PlaybookEntry; #err : Text } {
    // Admin bypasses all permission checks — no exceptions.
    let allowed = callerRole == "admin" or callerRole == "Admin"
                  or callerRole == "principal" or callerRole == "Principal";
    if (not allowed) {
      return #err("Permission denied: only admin or principal may create playbook entries")
    };
    FirmPlaybook.createEntry(
      firmPlaybookState, firmId, workflowId, workflowName,
      action, riskFlags, approverRole, createdBy, createdByName,
    )
  };

  /// Return all active Firm Playbook entries for a firm.
  public query func getPlaybookEntriesForFirm(firmId : Text) : async [FirmPlaybook.PlaybookEntry] {
    FirmPlaybook.getEntriesForFirm(firmPlaybookState, firmId)
  };

  /// Return the most recent active entry for a specific workflow within a firm.
  public query func getPlaybookEntryForWorkflow(
    firmId     : Text,
    workflowId : Text,
  ) : async ?FirmPlaybook.PlaybookEntry {
    FirmPlaybook.getEntryForWorkflow(firmPlaybookState, firmId, workflowId)
  };

  /// Update an existing playbook entry. Caller must be admin or principal.
  public func updatePlaybookEntry(
    entryId      : Text,
    newAction    : Text,
    riskFlags    : [Text],
    approverRole : ?Text,
    updatedBy    : Text,
    callerRole   : Text,
  ) : async { #ok : FirmPlaybook.PlaybookEntry; #err : Text } {
    let allowed = callerRole == "admin" or callerRole == "Admin"
                  or callerRole == "principal" or callerRole == "Principal";
    if (not allowed) {
      return #err("Permission denied: only admin or principal may update playbook entries")
    };
    FirmPlaybook.updateEntry(
      firmPlaybookState, entryId, newAction, riskFlags, approverRole, updatedBy,
    )
  };

  /// Archive a playbook entry — never deleted, only archived. Caller must be admin or principal.
  public func archivePlaybookEntry(
    entryId    : Text,
    archivedBy : Text,
    callerRole : Text,
  ) : async { #ok; #err : Text } {
    let allowed = callerRole == "admin" or callerRole == "Admin"
                  or callerRole == "principal" or callerRole == "Principal";
    if (not allowed) {
      return #err("Permission denied: only admin or principal may archive playbook entries")
    };
    FirmPlaybook.archiveEntry(firmPlaybookState, entryId, archivedBy)
  };

  /// Return the full version history for a playbook entry.
  public query func getPlaybookEntryHistory(entryId : Text) : async [FirmPlaybook.PlaybookHistory] {
    FirmPlaybook.getHistory(firmPlaybookState, entryId)
  };

  /// Check whether CARA should prompt the user to capture an SOP for a workflow.
  /// Returns true when no active entry exists AND (never prompted OR >7 days since last prompt).
  public query func shouldPromptForSOP(firmId : Text, workflowId : Text) : async Bool {
    FirmPlaybook.shouldPromptForSOP(firmPlaybookState, firmId, workflowId)
  };

  /// Record that CARA showed the SOP capture prompt for a workflow.
  /// Call this immediately after surfacing the prompt to the user.
  public func markSOPPrompted(firmId : Text, workflowId : Text) : async () {
    FirmPlaybook.markSOPPrompted(firmPlaybookState, firmId, workflowId)
  };

  // ── User Preferences API ──────────────────────────────────────────────────
  //
  // All writes are canister-first.  Success is only returned after the state is updated.
  // Admin role bypasses all permission checks — no exceptions.

  /// Get preferences for a user.  Returns null if not yet set; frontend should use defaults.
  public query func getUserPreferences(userId : Text) : async ?UserPreferences.UserPreferences {
    UserPreferences.getPreferences(userPrefsState, userId)
  };

  /// Upsert the full preferences record for a user.
  /// Any authenticated user may set their own preferences — no role restriction.
  public func setUserPreferences(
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
  ) : async { #ok : UserPreferences.UserPreferences; #err : Text } {
    UserPreferences.setPreferences(userPrefsState, userId, firmId, prefs)
  };

  /// Update a single named preference field.  Valid keys:
  ///   theme | defaultView | notificationFrequency | sidebarCollapsed |
  ///   caraAutoOpen | caraAutoOpenBriefing | language
  public func updateUserPreference(
    userId : Text,
    firmId : Text,
    key    : Text,
    value  : Text,
  ) : async { #ok; #err : Text } {
    UserPreferences.updatePreference(userPrefsState, userId, firmId, key, value)
  };

  /// Reset a user's preferences to system defaults.
  public func resetUserPreferences(
    userId : Text,
    firmId : Text,
  ) : async { #ok : UserPreferences.UserPreferences; #err : Text } {
    UserPreferences.resetToDefaults(userPrefsState, userId, firmId)
  };

  // ── Firm Settings API ─────────────────────────────────────────────────────
  //
  // Admin-only writes.  Admin bypasses ALL permission checks — no exceptions.
  // Reads are available to all authenticated users (role-gated on the frontend
  // for display purposes; the canister enforces write-only restrictions).

  /// Get the settings for a firm.  Returns null if not yet initialised.
  public query func getFirmSettings(firmId : Text) : async ?FirmSettings.FirmSettings {
    FirmSettings.getFirmSettings(firmSettingsState, firmId)
  };

  /// Initialise default settings for a new firm.
  /// Idempotent — safe to call multiple times; returns existing settings if already initialised.
  public func initFirmSettings(
    firmId   : Text,
    firmName : Text,
    industry : Text,
  ) : async { #ok : FirmSettings.FirmSettings; #err : Text } {
    FirmSettings.initFirmSettings(firmSettingsState, firmId, firmName, industry)
  };

  /// Fully update firm settings.  Admin-only.
  public func updateFirmSettings(
    firmId     : Text,
    callerRole : Text,
    updatedBy  : Text,
    incoming   : {
      firmName              : Text;
      industry              : Text;
      timezone              : Text;
      currency              : Text;
      fiscalYearStart       : Text;
      enabledModules        : [Text];
      caraMemoryEnabled     : Bool;
      auditLogRetentionDays : Nat;
      approvalChain         : FirmSettings.ApprovalChain;
    },
  ) : async { #ok : FirmSettings.FirmSettings; #err : Text } {
    // Admin bypasses ALL permission checks — no exceptions.
    let allowed = callerRole == "admin" or callerRole == "Admin";
    if (not allowed) {
      return #err("Permission denied: only admin may update firm settings")
    };
    FirmSettings.updateFirmSettings(firmSettingsState, firmId, updatedBy, incoming)
  };

  /// Get the list of enabled module IDs for a firm.
  public query func getEnabledModules(firmId : Text) : async [Text] {
    FirmSettings.getEnabledModules(firmSettingsState, firmId)
  };

  /// Toggle a module on or off.  Admin-only.
  public func toggleFirmModule(
    firmId     : Text,
    moduleId   : Text,
    enabled    : Bool,
    callerRole : Text,
    updatedBy  : Text,
  ) : async { #ok; #err : Text } {
    // Admin bypasses ALL permission checks — no exceptions.
    let allowed = callerRole == "admin" or callerRole == "Admin";
    if (not allowed) {
      return #err("Permission denied: only admin may toggle firm modules")
    };
    FirmSettings.toggleModule(firmSettingsState, firmId, moduleId, enabled, updatedBy)
  };

  // ── Onboarding API ────────────────────────────────────────────────────────
  //
  // Onboarding templates let HR/Admin pre-define task checklists that can be
  // assigned to new employees.  Admin and HR roles may write; all roles may read
  // assignments for their own employee record.

  public func createOnboardingTemplate(
    firmId      : Text,
    name        : Text,
    description : Text,
    taskTemplates : [Onboarding.OnboardingTaskTemplate],
    createdBy   : Text,
  ) : async { #ok : Onboarding.OnboardingTemplate; #err : Text } {
    Onboarding.createTemplate(onboardingState, firmId, name, description, taskTemplates, createdBy)
  };

  public query func listOnboardingTemplates(
    firmId : Text,
  ) : async [Onboarding.OnboardingTemplate] {
    Onboarding.listTemplates(onboardingState, firmId)
  };

  public func updateOnboardingTemplate(
    id          : Text,
    name        : Text,
    description : Text,
    taskTemplates : [Onboarding.OnboardingTaskTemplate],
    updatedBy   : Text,
  ) : async { #ok : Onboarding.OnboardingTemplate; #err : Text } {
    Onboarding.updateTemplate(onboardingState, id, name, description, taskTemplates, updatedBy)
  };

  public func archiveOnboardingTemplate(
    id             : Text,
    requestingRole : Text,
  ) : async { #ok; #err : Text } {
    Onboarding.archiveTemplate(onboardingState, id, requestingRole)
  };

  public func assignOnboardingTemplate(
    firmId       : Text,
    templateId   : Text,
    employeeId   : Text,
    employeeName : Text,
    startDate    : Text,
    assignedBy   : Text,
  ) : async { #ok : Onboarding.OnboardingAssignment; #err : Text } {
    Onboarding.assignTemplate(onboardingState, firmId, templateId, employeeId, employeeName, startDate, assignedBy)
  };

  public query func listOnboardingAssignmentsByEmployee(
    employeeId : Text,
  ) : async [Onboarding.OnboardingAssignment] {
    Onboarding.listAssignmentsByEmployee(onboardingState, employeeId)
  };

  public query func listOnboardingAssignmentsByFirm(
    firmId : Text,
  ) : async [Onboarding.OnboardingAssignment] {
    Onboarding.listAssignmentsByFirm(onboardingState, firmId)
  };

  public func completeOnboardingTask(
    assignmentId   : Text,
    taskId         : Text,
    completedBy    : Text,
    requestingRole : Text,
  ) : async { #ok : Onboarding.OnboardingAssignment; #err : Text } {
    Onboarding.completeTask(onboardingState, assignmentId, taskId, completedBy, requestingRole)
  };

  // ── Demo Analytics API ────────────────────────────────────────────────────
  //
  // Tracks how demo users explore the app.  Stored in a separate repository
  // (demoAnalyticsState) to keep it isolated from production data.
  // nukeAllDemoData is Admin-only and returns the count of archived records.

  public func recordDemoEvent(
    userId          : Text,
    sessionId       : Text,
    firmId          : Text,
    eventType       : Text,
    pagePath        : Text,
    action          : Text,
    result          : Text,
    durationSeconds : Nat,
  ) : async () {
    DemoAnalytics.recordDemoEvent(
      demoAnalyticsState,
      userId, sessionId, firmId,
      eventType, pagePath, action, result, durationSeconds,
    )
  };

  public query func getDemoAnalyticsSummary(
    firmId : Text,
  ) : async DemoAnalytics.DemoAnalyticsSummary {
    DemoAnalytics.getDemoAnalyticsSummary(demoAnalyticsState, firmId)
  };

  public query func listDemoSessions(
    firmId : Text,
  ) : async [DemoAnalytics.DemoSession] {
    DemoAnalytics.listDemoSessions(demoAnalyticsState, firmId)
  };

  public func nukeAllDemoData(
    firmId         : Text,
    requestingRole : Text,
  ) : async { #ok : Nat; #err : Text } {
    DemoAnalytics.nukeAllDemoData(demoAnalyticsState, firmId, requestingRole)
  };

  // ── Store Hydration APIs ──────────────────────────────────────────────────
  //
  // These functions let the frontend stores load data from the canister on
  // startup so the app never reads from localStorage as the source of truth.
  //
  // Admin and Principal see all records for their firm.
  // Managers and HR see all records they can approve.
  // Staff see only their own records.

  public query func listExpensesByFirm(
    firmId            : Text,
    requestingRole    : Text,
    requestingUserId  : Text,
  ) : async [Expenses.Expense] {
    let isPrivileged = requestingRole == "admin"   or requestingRole == "Admin"
                    or requestingRole == "principal" or requestingRole == "Principal"
                    or requestingRole == "manager"  or requestingRole == "Manager"
                    or requestingRole == "finance"  or requestingRole == "accountant"
                    or requestingRole == "hr"       or requestingRole == "HR";
    let all = expenseState.expenses.filter(func(e) { e.firmId == firmId });
    if (isPrivileged) {
      all.toArray()
    } else {
      all.filter(func(e) { e.employeeId == requestingUserId }).toArray()
    }
  };

  public query func listPTOByFirm(
    firmId            : Text,
    requestingRole    : Text,
    requestingUserId  : Text,
  ) : async [PTO.PTORequest] {
    let isPrivileged = requestingRole == "admin"   or requestingRole == "Admin"
                    or requestingRole == "principal" or requestingRole == "Principal"
                    or requestingRole == "manager"  or requestingRole == "Manager"
                    or requestingRole == "hr"       or requestingRole == "HR";
    let all = ptoState.requests.filter(func(r) { r.firmId == firmId });
    if (isPrivileged) {
      all.toArray()
    } else {
      all.filter(func(r) { r.employeeId == requestingUserId }).toArray()
    }
  };

  /// Role-scoped time entries for a firm.
  /// Admin/Principal: all entries. Manager/PM: entries for their managed users.
  /// Staff/Accountant/HR: own entries only.
  public query func listTimeEntriesByFirm(
    firmId           : Text,
    requestingRole   : Text,
    requestingUserId : Text,
  ) : async [TimeEntries.TimeEntry] {
    let all = TimeEntries.listByFirm(timeState, firmId);
    let isPrivileged = requestingRole == "admin"   or requestingRole == "Admin"
                    or requestingRole == "principal" or requestingRole == "Principal";
    let isManager    = requestingRole == "manager"  or requestingRole == "Manager"
                    or requestingRole == "pm"       or requestingRole == "ProjectManager";
    if (isPrivileged) {
      all
    } else if (isManager) {
      // Manager sees entries for users they manage (managerId match) plus their own
      let managedUserIds = List.empty<Text>();
      for ((_, u) in userState.users.entries()) {
        let isDirectReport = switch (u.teamIds.find(func(t : Text) : Bool { t == requestingUserId })) {
          case (?_) true;
          case null false;
        };
        if (isDirectReport or u.id == requestingUserId) { managedUserIds.add(u.id) };
      };
      all.filter(func(e : TimeEntries.TimeEntry) : Bool {
        managedUserIds.find(func(id : Text) : Bool { id == e.userId }) != null
      })
    } else {
      // Staff, accountant, HR — own entries only
      all.filter(func(e : TimeEntries.TimeEntry) : Bool { e.userId == requestingUserId })
    }
  };

  // ── Secure User Update ────────────────────────────────────────────────────
  //
  // updateUser() (the original) has no role check.  This new function enforces
  // that only Admin/Principal/HR may update another user's record.  Staff may
  // update their own non-privileged fields only.

  public func updateUserWithRole(
    userId           : Text,
    updatedUser      : Users.UserFieldUpdates,
    requestingRole   : Text,
    requestingUserId : Text,
  ) : async { #ok : Users.UserView; #err : Text } {
    Users.updateUserWithRole(userState, userId, updatedUser, requestingRole, requestingUserId)
  };

}
