import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface UserPattern {
    lastTimeEntry?: bigint;
    usualTimeEntryHour?: bigint;
    lastExpenseSubmit?: bigint;
    avgDaysBetweenTimeEntries?: bigint;
    loginCount: bigint;
    totalExpensesSubmitted: bigint;
    usualTimeEntryDay?: bigint;
    lastLogin?: bigint;
    totalTimeEntriesSubmitted: bigint;
}
export interface CompletenessReport {
    entryCount: bigint;
    integrityValid: boolean;
    gaps: BigUint64Array;
}
export type Result_2 = {
    __kind__: "ok";
    ok: Conflict | null;
} | {
    __kind__: "err";
    err: string;
};
export interface CircuitBreakerConfig {
    failureThreshold: bigint;
    name: string;
    timeoutNs: bigint;
    successThreshold: bigint;
}
export interface AllocationSummary {
    utilizationPct: number;
    allocatedHours: number;
    userId: string;
    projectId: string;
    loggedHours: number;
    remainingHours: number;
    weeklyCapHours: number;
}
export interface UserView {
    id: string;
    salary?: number;
    name: string;
    createdAt: bigint;
    role: string;
    hourlyRate?: number;
    teamIds: Array<string>;
    isArchived: boolean;
    isActive: boolean;
    email: string;
    jobTitle?: string;
    firmId: string;
    phone?: string;
    department?: string;
    skills: Array<string>;
    principalId: string;
    startDate?: string;
}
export interface Stats {
    totalKeys: bigint;
    expiredKeys: bigint;
    activeKeys: bigint;
}
export interface WorkflowNode {
    id: string;
    postconditions: Array<string>;
    rolePermissions: Array<string>;
    name: string;
    preconditions: Array<string>;
    uiSurfaces: Array<string>;
    dependentModels: Array<string>;
    requiredInputs: Array<string>;
    apiCalls: Array<string>;
    sideEffects: Array<string>;
    expectedOutputs: Array<string>;
    module: string;
}
export interface RollbackToken {
    beforeState: string;
    tokenId: string;
    expiresAt: bigint;
    isUsed: boolean;
    actorId: string;
    entityId: string;
    timestamp: bigint;
    entityType: string;
    afterState: string;
    workflowId: string;
}
export interface MigrationReport {
    latestMigrationName: string;
    reportText: string;
    totalMigrations: bigint;
    currentVersion: bigint;
    appliedMigrations: bigint;
    latestMigrationDescription: string;
}
export interface WorkflowIntentObject {
    status: string;
    stepId: string;
    userRole: string;
    nextActions: Array<string>;
    userId: string;
    createdAt: bigint;
    stateSnapshot: string;
    updatedAt: bigint;
    firmId: string;
    inputs: Array<[string, string]>;
    currentItemIndex: bigint;
    expectedInput: string;
    totalItems: bigint;
    workflowId: string;
}
export type Result_4 = {
    __kind__: "ok";
    ok: bigint;
} | {
    __kind__: "err";
    err: string;
};
export interface Conflict {
    id: string;
    status: ConflictStatus;
    clientData: string;
    serverVersion: bigint;
    clientVersion: bigint;
    detectedAt: bigint;
    resolution?: ConflictResolution;
    serverData: string;
    firmId: string;
    entityId: string;
    entityType: string;
    conflictType: ConflictType;
    resolvedAt?: bigint;
}
export interface AuditEntry {
    id: string;
    action: AuditAction;
    after?: string;
    actorRole: string;
    firmId: string;
    before?: string;
    timestamp: bigint;
    ipHint: string;
    sessionId: string;
    actorPrincipal: string;
    targetEntity: string;
    targetId: string;
}
export interface BriefingData {
    patterns: UserPattern;
    preferences: UserPreferences__1;
    isFirstLogin: boolean;
    hoursSinceLastLogin?: bigint;
    incompleteTasks: Array<IncompleteTask>;
}
export interface ApprovalRequest {
    status: Variant_Approved_Rejected_Expired_Pending;
    beforeState: string;
    requestId: string;
    expiresAt: bigint;
    initiatorRole: string;
    createdAt: bigint;
    auditId: string;
    entityId: string;
    rejections: Array<[string, string, bigint]>;
    requiredRoles: Array<GovernanceRole>;
    requestedGate: ApprovalGate;
    caraWorkflowId: string;
    entityType: string;
    initiatorId: string;
    afterState: string;
    approvals: Array<[string, bigint]>;
    workflowId: string;
}
export interface SystemHealth {
    components: Array<ComponentHealth>;
    version: string;
    uptime: bigint;
    overall: HealthStatus;
    checkedAt: bigint;
}
export interface Snapshot {
    id: string;
    snapshotType: SnapshotType;
    data: string;
    createdAt: bigint;
    firmId: string;
    restoredAt?: bigint;
    checksum: string;
    sequenceNumber: bigint;
}
export interface OnboardingTemplate {
    id: string;
    name: string;
    createdAt: bigint;
    createdBy: string;
    description: string;
    isArchived: boolean;
    taskTemplates: Array<OnboardingTaskTemplate>;
    firmId: string;
}
export interface ActionEvent {
    dayOfWeek: bigint;
    actionType: string;
    timestamp: bigint;
    hourOfDay: bigint;
}
export interface TimeEntry {
    id: string;
    status: string;
    hours: number;
    userId: string;
    date: string;
    createdAt: bigint;
    description: string;
    isArchived: boolean;
    firmId: string;
    billable: boolean;
    projectId: string;
}
export interface TimeCategoryEntry {
    id: string;
    categoryId: string;
    hours: number;
    userId: string;
    date: bigint;
    createdAt: bigint;
    year: bigint;
    weekNumber: bigint;
    updatedAt: bigint;
    firmId: string;
    notes: string;
}
export interface DemoAnalyticsSummary {
    topPages: Array<[string, bigint]>;
    totalEvents: bigint;
    featuresExplored: Array<string>;
    totalSessions: bigint;
    uniqueUsers: bigint;
}
export interface UserFieldUpdates {
    salary?: number | null;
    name?: string;
    role?: string;
    hourlyRate?: number | null;
    teamIds?: Array<string>;
    isActive?: boolean;
    email?: string;
    jobTitle?: string;
    phone?: string;
    department?: string;
    skills?: Array<string>;
    startDate?: string;
}
export interface FeatureFlag {
    rolloutPercent: bigint;
    name: string;
    createdAt: bigint;
    description: string;
    enabledForRoles: Array<string>;
    enabledForFirms: Array<string>;
    enabled: boolean;
    updatedAt: bigint;
}
export interface ComponentHealth {
    status: HealthStatus;
    name: string;
    latencyNs?: bigint;
    message: string;
    lastChecked: bigint;
}
export interface UserPreferences__1 {
    caraAIEnabled: boolean;
    voiceEnabled: boolean;
    dismissedHints: Array<string>;
}
export interface Expense {
    id: string;
    status: ExpenseStatus;
    employeeName: string;
    receiptUrl?: string;
    createdAt: bigint;
    submittedAt?: bigint;
    description: string;
    firmId: string;
    employeeId: string;
    projectId?: string;
    category: ExpenseCategory;
    amount: number;
}
export interface MemoryEvolutionPhase {
    features: Array<string>;
    activatedAt?: bigint;
    name: string;
    description: string;
    isActive: boolean;
    phase: bigint;
}
export interface MigrationEntry {
    status: MigrationStatus;
    appliedAt?: bigint;
    name: string;
    description: string;
    version: bigint;
    rolledBackAt?: bigint;
    checksum: string;
}
export interface WorkflowIntentObject__1 {
    permissions: Array<string>;
    stepIndex: bigint;
    nextExpectedAction: string;
    createdAt: bigint;
    stateSnapshot: string;
    parentWorkflowId?: string;
    lastUpdatedAt: bigint;
    requiredInputs: Array<string>;
    missingInputs: Array<string>;
    collectedInputs: Array<[string, string]>;
    workflowId: string;
}
export interface IncompleteTask {
    startedAt: bigint;
    contextData: string;
    description: string;
    routeHint: string;
    taskType: string;
}
export type Result = {
    __kind__: "ok";
    ok: null;
} | {
    __kind__: "err";
    err: string;
};
export interface ProjectBudgetStatus {
    utilizationPct: number;
    remainingAllocatedHours: number;
    budgetHealthStatus: string;
    remainingContractHours: number;
    runwayDays: number;
    projectId: string;
    totalAllocatedHours: number;
    contractHours: number;
    totalLoggedHours: number;
}
export interface TimeCategory {
    id: string;
    isBillable: boolean;
    code: string;
    icon: string;
    isSystemDefined: boolean;
    name: string;
    createdAt: bigint;
    createdBy: string;
    color: string;
    description: string;
    isActive: boolean;
    updatedAt: bigint;
    firmId: string;
}
export interface Project {
    id: string;
    status: string;
    endDate: string;
    projectType?: string;
    clientName: string;
    name: string;
    createdAt: bigint;
    isArchived: boolean;
    firmId: string;
    managerId: string;
    contractHours: number;
    budget: number;
    startDate: string;
}
export interface UserMemoryRecord {
    currentSessionStartedAt: bigint;
    lastLoginAt?: bigint;
    patterns: UserPattern;
    userId: string;
    role: string;
    preferences: UserPreferences__1;
    recentActions: Array<ActionEvent>;
    firmId: string;
    incompleteTasks: Array<IncompleteTask>;
}
export interface EventEntry {
    id: string;
    idempotencyKey: string;
    hash: string;
    version: bigint;
    firmId: string;
    entityId: string;
    timestamp: bigint;
    entityType: string;
    sequenceNumber: bigint;
    principalId: string;
    previousHash: string;
    payload: string;
    eventType: EventType;
}
export interface Metrics {
    failedRequests: bigint;
    uptime: bigint;
    avgLatencyNs: bigint;
    totalRequests: bigint;
}
export interface SystemStatus {
    circuitBreakers: Array<CircuitBreakerStatus>;
    eventLogSequence: bigint;
    version: string;
    uptime: bigint;
    migrationVersion: bigint;
    health: SystemHealth;
}
export interface IntegrityReport {
    sequenceGaps: BigUint64Array;
    totalEvents: bigint;
    hashChainValid: boolean;
}
export interface UserPreferences {
    theme: string;
    defaultView: string;
    userId: string;
    notificationFrequency: string;
    caraAutoOpenBriefing: boolean;
    visibleHomeCards: Array<string>;
    language: string;
    updatedAt: bigint;
    firmId: string;
    sidebarCollapsed: boolean;
    caraAutoOpen: boolean;
}
export interface DashboardKPIs {
    totalExpensesPending: number;
    totalLoggedHoursThisWeek: number;
    activeProjects: bigint;
    pendingExpensesCount: bigint;
    overBudgetProjects: bigint;
    totalProjects: bigint;
    firmId: string;
    totalBillableHours: number;
    pendingPTOCount: bigint;
}
export interface ProjectActuals {
    totalHours: number;
    projectId: string;
    billableHours: number;
    nonBillableHours: number;
}
export interface ConsistencyReport {
    pendingCount: bigint;
    failedCount: bigint;
    appliedCount: bigint;
    currentVersion: bigint;
}
export interface UserCaraMemory {
    incompleteWorkflows: Array<WorkflowIntentObject__1>;
    userId: string;
    loginHistory: Array<bigint>;
    lastUsedFilters: Array<[string, string]>;
    preferences: Array<[string, string]>;
    actionPatterns: Array<[string, bigint]>;
    activeWorkflowIntent?: WorkflowIntentObject__1;
    lastViewedReports: Array<string>;
    firmId: string;
    lastKnownState: string;
    schemaVersion: bigint;
    lastUsedActionPills: Array<string>;
    workflowHistory: Array<WorkflowIntentObject__1>;
}
export interface OnboardingTaskTemplate {
    id: string;
    title: string;
    dueDaysFromStart: bigint;
    description: string;
    category: string;
}
export interface FirmPattern {
    workflowCompletionRate: bigint;
    topWorkflowsByRole: Array<[string, Array<string>]>;
    lastUpdated: bigint;
    averageApprovalTime: bigint;
    mostUsedModules: Array<string>;
    firmId: string;
    peakActivityHour: bigint;
}
export interface WorkflowBinding {
    expiresAt: bigint;
    userId: string;
    intent: WorkflowIntentObject__1;
    sessionId: string;
    lastActivityAt: bigint;
    boundAt: bigint;
}
export interface PTORequest {
    id: string;
    status: PTOStatus;
    employeeName: string;
    endDate: string;
    days: number;
    createdAt: bigint;
    firmId: string;
    employeeId: string;
    notes?: string;
    ptoType: PTOType;
    managerId?: string;
    startDate: string;
    managerName?: string;
}
export interface PlaybookHistory {
    action: string;
    changedAt: bigint;
    changedBy: string;
    entryId: string;
    version: bigint;
}
export type Result_1 = {
    __kind__: "ok";
    ok: string;
} | {
    __kind__: "err";
    err: string;
};
export interface CategorySummary {
    categoryId: string;
    categoryName: string;
    entryCount: bigint;
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
}
export interface FirmSettings {
    timezone: string;
    fiscalYearStart: string;
    firmName: string;
    enabledModules: Array<string>;
    updatedAt: bigint;
    updatedBy: string;
    firmId: string;
    supportEmail: string;
    auditLogRetentionDays: bigint;
    currency: string;
    caraMemoryEnabled: boolean;
    approvalChain: ApprovalChain;
    industry: string;
}
export interface PendingApprovals {
    expenses: Array<Expense>;
    ptoRequests: Array<PTORequest>;
}
export interface AssignedTask {
    id: string;
    status: string;
    completedAt?: bigint;
    completedBy?: string;
    title: string;
    templateTaskId: string;
    dueDate: string;
    description: string;
}
export interface ApprovalChain {
    requireReceiptAbove: bigint;
    ptoApprovalRole: string;
    expenseThreshold: bigint;
}
export interface PlaybookEntry {
    id: string;
    status: EntryStatus;
    action: string;
    createdAt: bigint;
    createdBy: string;
    riskFlags: Array<string>;
    version: bigint;
    updatedAt: bigint;
    firmId: string;
    approverRole?: string;
    createdByName: string;
    workflowName: string;
    template: string;
    workflowId: string;
}
export interface ExpenseApprovalStep {
    id: string;
    status: ApprovalStepStatus;
    expenseId: string;
    approverName?: string;
    approver?: string;
    notes?: string;
    stepType: ApprovalStepType;
    timestamp: bigint;
}
export interface CircuitBreakerStatus {
    totalFailures: bigint;
    name: string;
    successCount: bigint;
    state: CircuitState;
    lastFailureAt?: bigint;
    failureCount: bigint;
    totalRequests: bigint;
    openedAt?: bigint;
}
export interface VerifyResult {
    valid: boolean;
    checksum: string;
    expectedChecksum: string;
}
export interface ResourceAllocation {
    id: string;
    endDate?: bigint;
    allocatedHours: number;
    userId: string;
    createdAt: bigint;
    createdBy: string;
    role: string;
    isArchived: boolean;
    updatedAt: bigint;
    firmId: string;
    projectId: string;
    notes: string;
    weeklyCapHours: number;
    startDate: bigint;
}
export interface VersionCheck {
    serverVersion: bigint;
    hasConflict: boolean;
}
export interface CheckResult {
    status: Variant_New_Duplicate;
    existingResult?: string;
}
export interface User {
    id: string;
    salary?: number;
    name: string;
    createdAt: bigint;
    role: string;
    hourlyRate?: number;
    teamIds: Array<string>;
    isArchived: boolean;
    isActive: boolean;
    email: string;
    jobTitle?: string;
    firmId: string;
    phone?: string;
    department?: string;
    skills: Array<string>;
    principalId: string;
    startDate?: string;
}
export interface OnboardingAssignment {
    id: string;
    status: string;
    tasks: Array<AssignedTask>;
    employeeName: string;
    assignedAt: bigint;
    assignedBy: string;
    templateId: string;
    firmId: string;
    employeeId: string;
    startDate: string;
}
export interface WorkflowGraph {
    lastUpdated: bigint;
    version: bigint;
    nodes: Array<WorkflowNode>;
}
export type WriteResult = {
    __kind__: "ok";
    ok: {
        id: string;
        auditId: string;
        rollbackTokenId: string;
        timestamp: bigint;
    };
} | {
    __kind__: "err";
    err: {
        code: string;
        canRetry: boolean;
        message: string;
    };
};
export type Result_3 = {
    __kind__: "ok";
    ok: bigint;
} | {
    __kind__: "err";
    err: string;
};
export interface ValidationError {
    field: string;
    code: string;
    message: string;
}
export interface Scenario {
    id: string;
    status: string;
    baselineDate: string;
    name: string;
    createdAt: bigint;
    createdBy: string;
    description: string;
    isArchived: boolean;
    results: string;
    updatedAt: bigint;
    firmId: string;
    changes: string;
    riskScore: bigint;
}
export interface Message {
    content: string;
    role: string;
    timestamp: bigint;
}
export interface ValidationResult {
    errors: Array<ValidationError>;
    warnings: Array<string>;
    isValid: boolean;
}
export interface PTOBalance {
    year: bigint;
    remainingDays: number;
    employeeId: string;
    pendingDays: number;
    annualAllotment: number;
    usedDays: number;
}
export interface SchemaVerifyResult {
    allPresent: boolean;
    report: string;
    schemaVersion: string;
    expectedVars: Array<string>;
}
export interface DemoSession {
    id: string;
    startedAt: bigint;
    actionCount: bigint;
    userId: string;
    lastActiveAt: bigint;
    firmId: string;
    featuresExplored: Array<string>;
    pageCount: bigint;
}
export interface EmailNotification {
    id: string;
    subject: string;
    toEmail: string;
    body: string;
    sentAt: bigint;
    toName: string;
    relatedId: string;
    relatedType: string;
}
export interface PermissionCheck {
    userRole: string;
    action: string;
    userId: string;
    firmId: string;
    entityId?: string;
}
export interface ProjectSummary {
    projectName: string;
    allocatedHours: number;
    budgetHealthStatus: string;
    totalExpenses: number;
    budgetUtilization: number;
    projectId: string;
    hoursUtilization: number;
    billableHours: number;
    contractHours: number;
    budget: number;
    totalLoggedHours: number;
}
export enum ApprovalGate {
    PreCommitReview = "PreCommitReview",
    RoleBasedApproval = "RoleBasedApproval",
    CanaryDeploymentGate = "CanaryDeploymentGate",
    FinalCommitGate = "FinalCommitGate",
    MultiStepChain = "MultiStepChain"
}
export enum ApprovalStepStatus {
    Approved = "Approved",
    Rejected = "Rejected",
    Pending = "Pending"
}
export enum ApprovalStepType {
    FinanceRecording = "FinanceRecording",
    ManagerReview = "ManagerReview",
    Submitted = "Submitted"
}
export enum AuditAction {
    Login = "Login",
    Import = "Import",
    BillingAction = "BillingAction",
    Logout = "Logout",
    Delete = "Delete",
    PayrollAction = "PayrollAction",
    Create = "Create",
    Update = "Update",
    PermissionChange = "PermissionChange",
    SettingsChange = "SettingsChange",
    Export = "Export"
}
export enum CircuitState {
    Open = "Open",
    Closed = "Closed",
    HalfOpen = "HalfOpen"
}
export enum ConflictResolution {
    ClientWins = "ClientWins",
    Merged = "Merged",
    ServerWins = "ServerWins",
    ManualResolution = "ManualResolution"
}
export enum ConflictStatus {
    AutoResolved = "AutoResolved",
    Escalated = "Escalated",
    ManuallyResolved = "ManuallyResolved",
    Pending = "Pending"
}
export enum ConflictType {
    DeletedEntity = "DeletedEntity",
    VersionMismatch = "VersionMismatch",
    StaleWrite = "StaleWrite",
    ConcurrentEdit = "ConcurrentEdit",
    DuplicateCreate = "DuplicateCreate"
}
export enum EntryStatus {
    active = "active",
    archived = "archived"
}
export enum EventType {
    ExpenseEntry = "ExpenseEntry",
    InvoiceEvent = "InvoiceEvent",
    AccountingEntry = "AccountingEntry",
    SystemEvent = "SystemEvent",
    BillingEvent = "BillingEvent",
    ProjectUpdate = "ProjectUpdate",
    PayrollEvent = "PayrollEvent",
    TimeEntry = "TimeEntry",
    UserAction = "UserAction"
}
export enum ExpenseCategory {
    Supplies = "Supplies",
    ClientEntertainment = "ClientEntertainment",
    ConferenceEvents = "ConferenceEvents",
    TravelTransportation = "TravelTransportation",
    Software = "Software",
    Travel = "Travel",
    Miscellaneous = "Miscellaneous",
    MealsEntertainment = "MealsEntertainment",
    AccommodationLodging = "AccommodationLodging",
    ProfessionalDevelopment = "ProfessionalDevelopment",
    Meals = "Meals",
    SoftwareSubscriptions = "SoftwareSubscriptions",
    Other = "Other",
    EquipmentSupplies = "EquipmentSupplies",
    Equipment = "Equipment",
    PrintingMaterials = "PrintingMaterials",
    Communications = "Communications"
}
export enum ExpenseStatus {
    Draft = "Draft",
    ManagerApproved = "ManagerApproved",
    ManagerRejected = "ManagerRejected",
    Submitted = "Submitted",
    FinanceRecorded = "FinanceRecorded"
}
export enum GovernanceRole {
    HRAdmin = "HRAdmin",
    TechnicalOwner = "TechnicalOwner",
    CanaryApprover = "CanaryApprover",
    FinanceController = "FinanceController",
    ExecutiveApprover = "ExecutiveApprover",
    ProjectDirector = "ProjectDirector",
    ComplianceOfficer = "ComplianceOfficer",
    RegulatoryOwner = "RegulatoryOwner"
}
export enum HealthStatus {
    Unhealthy = "Unhealthy",
    Healthy = "Healthy",
    Degraded = "Degraded",
    Unknown = "Unknown"
}
export enum MigrationStatus {
    Applied = "Applied",
    Failed = "Failed",
    RollingBack = "RollingBack",
    RolledBack = "RolledBack",
    Pending = "Pending",
    Applying = "Applying"
}
export enum PTOStatus {
    Approved = "Approved",
    Rejected = "Rejected",
    Submitted = "Submitted"
}
export enum PTOType {
    UnpaidLeave = "UnpaidLeave",
    ParentalLeave = "ParentalLeave",
    Vacation = "Vacation",
    SickLeave = "SickLeave",
    Other = "Other",
    PersonalDay = "PersonalDay",
    Sabbatical = "Sabbatical",
    Bereavement = "Bereavement",
    JuryDuty = "JuryDuty"
}
export enum SnapshotType {
    Full = "Full",
    Incremental = "Incremental",
    Manual = "Manual"
}
export enum Variant_Approved_Rejected_Expired_Pending {
    Approved = "Approved",
    Rejected = "Rejected",
    Expired = "Expired",
    Pending = "Pending"
}
export enum Variant_New_Duplicate {
    New = "New",
    Duplicate = "Duplicate"
}
export enum Variant_manager_finance {
    manager = "manager",
    finance = "finance"
}
export enum Variant_reject_approve {
    reject = "reject",
    approve = "approve"
}
export interface backendInterface {
    /**
     * / Move the active workflow to incompleteWorkflows (abandon without commit).
     */
    abandonWorkflow(userId: string): Promise<void>;
    /**
     * / Accept an invite — marks it as accepted.
     */
    acceptInvite(token: string, firstName: string, lastName: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Activate a memory phase — Admin only. Phase 5 requires explicit activation.
     * / Currently phases 1-4 are always active; only phase 5 can be toggled.
     */
    activateMemoryPhase(_phase: bigint): Promise<WriteResult>;
    /**
     * / Analyse a user's behavioural patterns. Returns top actions, peak hours,
     * / common projects, incomplete workflow count, days since last login, and frequency label.
     */
    analyzeUserPatterns(userId: string): Promise<{
        peakHours: Array<bigint>;
        commonProjects: Array<string>;
        incompleteWorkflowCount: bigint;
        loginFrequency: string;
        topActions: Array<[string, bigint]>;
        daysSinceLastLogin?: bigint;
    }>;
    appendEvent(event: EventEntry): Promise<Result_4>;
    applyMigration(version: bigint): Promise<Result>;
    approveExpenseByManager(id: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Approve an expense (manager or finance step) with full audit trail.
     * / callerRole is forwarded to Expenses.approveByManager so the admin bypass fires correctly.
     */
    approveExpenseVerified(id: string, step: Variant_manager_finance, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string, firmId: string, callerRole: string): Promise<WriteResult>;
    /**
     * / Approve or reject a PTO request with full audit trail.
     * / callerRole is forwarded so the admin bypass in PTO.approve fires correctly.
     */
    approveOrRejectPTOVerified(id: string, action: Variant_reject_approve, note: string, managerId: string, managerName: string, employeeEmail: string, employeeName: string, firmId: string, callerRole: string): Promise<WriteResult>;
    approvePTO(id: string, managerId: string, managerName: string, notes: string | null, employeeEmail: string, employeeName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Approve a PTO request and sync the employee's PTO balance.
     * / PTO.approve already calls recalcBalance internally, so the balance is always
     * / deducted on approval. This function is the firmId-scoped entry point for Cara.
     * / approverId is the user ID of the approver; approverEmail is only used for notifications.
     * / Admin and Principal roles bypass all manager-match checks.
     */
    approvePTOAndSync(requestId: string, firmId: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Archive an employee — Admin/Principal only. Sets isArchived = true and isActive = false.
     * / Records are never deleted; use this instead of any delete operation on users.
     */
    archiveEmployee(employeeId: string, firmId: string, requestingRole: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    archiveOnboardingTemplate(id: string, requestingRole: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Archive a playbook entry — never deleted, only archived. Caller must be admin or principal.
     */
    archivePlaybookEntry(entryId: string, archivedBy: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Archive a scenario — sets isArchived = true, never removes from canister state.
     */
    archiveScenario(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    assignOnboardingTemplate(firmId: string, templateId: string, employeeId: string, employeeName: string, startDate: string, assignedBy: string): Promise<{
        __kind__: "ok";
        ok: OnboardingAssignment;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Assign a resource to a project with full audit trail.
     */
    assignResourceVerified(req: {
        endDate?: bigint;
        allocatedHours: number;
        userId: string;
        createdBy: string;
        role: string;
        firmId: string;
        projectId: string;
        notes: string;
        weeklyCapHours: number;
        startDate: bigint;
    }): Promise<WriteResult>;
    /**
     * / Bind a workflow intent to a session. Creates or replaces the binding.
     */
    bindWorkflowToSession(userId: string, sessionId: string, intent: WorkflowIntentObject__1): Promise<void>;
    bulkUpdateFeatureFlags(flags: Array<FeatureFlag>): Promise<Result_3>;
    /**
     * / Cancel an invite.
     */
    cancelInvite(inviteId: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: approve an expense on behalf of a manager/admin.
     * / callerRole is forwarded so admin bypass in Expenses.approveByManager fires correctly.
     * / Admin role bypasses ALL permission checks — no exceptions.
     */
    caraApproveExpense(id: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: approve a PTO request — full flow including email notification.
     */
    caraApprovePTO(id: string, managerId: string, managerName: string, notes: string | null, employeeEmail: string, employeeName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Send a message to Cara AI. Calls the ICP on-chain LLM with conversation
     * / history and live data context injected into the system prompt.
     * / Returns Cara's response text. Falls back gracefully if LLM is unavailable.
     */
    caraChat(userId: string, userMessage: string, userRole: string, currentScreen: string, dataContext: string): Promise<string>;
    /**
     * / Cara action: create expense on behalf of a user.
     */
    caraCreateExpense(expense: Expense): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: create and immediately return a time entry.
     * / Used when Cara executes "post X hours to project Y" on behalf of a user.
     */
    caraCreateTimeEntry(entry: TimeEntry): Promise<{
        __kind__: "ok";
        ok: TimeEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: reject an expense on behalf of a manager/admin.
     * / Admin role bypasses any ownership check — admin can reject anything.
     */
    caraRejectExpense(id: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string, _callerRole: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: submit an expense for approval.
     */
    caraSubmitExpense(id: string, employeeEmail: string, employeeName: string, managerEmail: string, managerName: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Cara action: submit a PTO request on behalf of a user.
     */
    caraSubmitPTO(request: PTORequest, managerEmail: string, managerName: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    checkAndRegister(key: string, firmId: string, ttlNs: bigint | null): Promise<CheckResult>;
    checkEntityVersion(entityId: string, clientVersion: bigint): Promise<VersionCheck>;
    /**
     * / Check whether the given role may perform the given action.
     * / Returns true = allowed, false = denied.
     */
    checkPermission(check: PermissionCheck): Promise<boolean>;
    cleanupExpiredKeys(beforeTimestamp: bigint): Promise<bigint>;
    /**
     * / Clear the active workflow intent (after successful commit or cancel).
     */
    clearActiveWorkflowIntent(userId: string): Promise<void>;
    /**
     * / Clear conversation history for a user (fresh start).
     */
    clearCaraConversation(userId: string): Promise<void>;
    completeIdempotentOp(key: string, result: string): Promise<Result>;
    completeOnboardingTask(assignmentId: string, taskId: string, completedBy: string, requestingRole: string): Promise<{
        __kind__: "ok";
        ok: OnboardingAssignment;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Mark that a user completed a task (removes it from incompleteTasks).
     */
    completeTask(userId: string, taskType: string): Promise<void>;
    /**
     * / Advance the active workflow by one step, recording the collected input.
     * / Returns the updated intent, or null if no active intent exists for this user.
     */
    completeWorkflowStep(userId: string, stepIndex: bigint, input: [string, string]): Promise<WorkflowIntentObject__1 | null>;
    createAllocation(req: {
        endDate?: bigint;
        allocatedHours: number;
        userId: string;
        createdBy: string;
        role: string;
        firmId: string;
        projectId: string;
        notes: string;
        weeklyCapHours: number;
        startDate: bigint;
    }): Promise<{
        __kind__: "ok";
        ok: ResourceAllocation;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a new approval request. Returns WriteResult with the requestId.
     */
    createApprovalRequest(req: ApprovalRequest): Promise<WriteResult>;
    createExpense(expense: Expense): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a team invite, store it, and send the invite email.
     */
    createInvite(email: string, name: string, firmId: string, invitedBy: string): Promise<{
        __kind__: "ok";
        ok: {
            token: string;
            inviteId: string;
        };
    } | {
        __kind__: "err";
        err: string;
    }>;
    createOnboardingTemplate(firmId: string, name: string, description: string, taskTemplates: Array<OnboardingTaskTemplate>, createdBy: string): Promise<{
        __kind__: "ok";
        ok: OnboardingTemplate;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a new Firm Playbook entry. Caller must be admin or principal.
     */
    createPlaybookEntry(firmId: string, workflowId: string, workflowName: string, action: string, riskFlags: Array<string>, approverRole: string | null, createdBy: string, createdByName: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: PlaybookEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    createProject(project: Project): Promise<{
        __kind__: "ok";
        ok: Project;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a rollback token for any action. Returns the tokenId.
     */
    createRollbackToken(workflowId: string, entityType: string, entityId: string, beforeState: string, afterState: string, actorId: string): Promise<string>;
    /**
     * / Create a new scenario in draft status.
     */
    createScenario(firmId: string, name: string, description: string, baselineDate: string, createdBy: string): Promise<{
        __kind__: "ok";
        ok: Scenario;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a scenario with full audit trail.
     */
    createScenarioVerified(firmId: string, name: string, description: string, baselineDate: string, createdBy: string): Promise<WriteResult>;
    createSnapshot(firmId: string, snapshotType: SnapshotType, data: string): Promise<Result_1>;
    createTimeCategory(req: {
        isBillable: boolean;
        code: string;
        icon: string;
        name: string;
        createdBy: string;
        color: string;
        description: string;
        firmId: string;
    }): Promise<{
        __kind__: "ok";
        ok: TimeCategory;
    } | {
        __kind__: "err";
        err: string;
    }>;
    createTimeCategoryEntry(req: {
        categoryId: string;
        hours: number;
        userId: string;
        date: bigint;
        year: bigint;
        weekNumber: bigint;
        firmId: string;
        notes: string;
    }): Promise<{
        __kind__: "ok";
        ok: TimeCategoryEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    createTimeEntry(entry: TimeEntry): Promise<{
        __kind__: "ok";
        ok: TimeEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Create a time entry with full audit trail. Returns WriteResult with
     * / the entry id, server timestamp, auditLog id, and rollbackTokenId.
     */
    createTimeEntryVerified(entry: TimeEntry): Promise<WriteResult>;
    createUser(user: User): Promise<{
        __kind__: "ok";
        ok: User;
    } | {
        __kind__: "err";
        err: string;
    }>;
    deleteAllocation(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    deleteFeatureFlag(name: string): Promise<Result>;
    deleteProject(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    deleteTimeCategory(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    deleteTimeCategoryEntry(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    deleteTimeEntry(id: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    detectConflict(entityId: string, entityType: string, firmId: string, clientVersion: bigint, clientData: string): Promise<Result_2>;
    /**
     * / Dismiss a hint so it won't show again for this user.
     */
    dismissHint(userId: string, hintId: string): Promise<void>;
    /**
     * / Check if an employee has approved PTO on a specific date.
     */
    employeeHasPTOOnDate(employeeId: string, date: string): Promise<boolean>;
    /**
     * / Execute a rollback. Verifies token validity, permission, then reverses the action.
     */
    executeRollback(tokenId: string, requesterId: string): Promise<WriteResult>;
    exportAuditForCompliance(firmId: string, since: bigint, until: bigint): Promise<string>;
    forceCloseCircuit(name: string): Promise<Result>;
    forceOpenCircuit(name: string): Promise<Result>;
    /**
     * / Generate a human-readable migration report.
     */
    generateMigrationReport(): Promise<MigrationReport>;
    /**
     * / Generate a role-aware predictive briefing for a user.
     */
    generatePredictiveBriefing(userId: string, firmId: string, role: string): Promise<{
        incompleteWorkflows: Array<string>;
        recommendations: Array<string>;
        nextBestActions: Array<string>;
        urgentItems: Array<string>;
        lastLoginSummary: string;
        firmHealthSummary?: string;
    }>;
    /**
     * / Get the current active workflow intent for a user (null if none in flight).
     */
    getActiveWorkflowIntent(userId: string): Promise<WorkflowIntentObject__1 | null>;
    /**
     * / Get all active workflow bindings for a firm (for monitoring / Admin view).
     * / Filters by userId prefix matching the firmId (convention: userId = "FIRM_ID:USER_ID").
     */
    getAllActiveWorkflows(firmId: string): Promise<Array<[string, WorkflowIntentObject__1]>>;
    getAllCircuitStatuses(): Promise<Array<CircuitBreakerStatus>>;
    getAllFeatureFlags(): Promise<Array<FeatureFlag>>;
    getAllocation(id: string): Promise<ResourceAllocation | null>;
    getAllocationSummary(userId: string, projectId: string, loggedHours: number): Promise<AllocationSummary>;
    /**
     * / Get the current state of an approval chain.
     */
    getApprovalChainStatus(requestId: string): Promise<{
        isFailed: boolean;
        nextRequiredRole?: string;
        totalApproved: bigint;
        totalRejected: bigint;
        totalRequired: bigint;
        isComplete: boolean;
    }>;
    /**
     * / Get a single approval request by requestId.
     */
    getApprovalRequest(requestId: string): Promise<ApprovalRequest | null>;
    /**
     * / All approved PTO requests for a specific employee, scoped to a firm.
     * / HR module uses this to display approved PTO in an employee's profile.
     */
    getApprovedPTOForEmployee(employeeId: string, firmId: string): Promise<Array<PTORequest>>;
    /**
     * / Get the full audit trail for a specific entity (e.g., all entries for a TimeEntry id).
     */
    getAuditTrailForEntity(entityType: string, entityId: string): Promise<Array<AuditEntry>>;
    /**
     * / Get a briefing-ready summary: what's changed since last login, incomplete tasks, pattern nudges.
     */
    getBriefingData(userId: string, firmId: string): Promise<BriefingData>;
    getCARAVersion(): Promise<string>;
    /**
     * / Retrieve full conversation history for a user (for display in the UI).
     */
    getCaraConversation(userId: string): Promise<Array<Message>>;
    getCircuitStatus(name: string): Promise<CircuitBreakerStatus | null>;
    getConflictHistory(firmId: string, since: bigint): Promise<Array<Conflict>>;
    /**
     * / Return the current highest active memory phase number.
     */
    getCurrentMemoryPhase(): Promise<bigint>;
    getCurrentMigrationVersion(): Promise<bigint>;
    /**
     * / Compute live dashboard KPIs from all data stores for a firm.
     */
    getDashboardKPIs(firmId: string): Promise<DashboardKPIs>;
    getDemoAnalyticsSummary(firmId: string): Promise<DemoAnalyticsSummary>;
    /**
     * / List draft (unsubmitted) time entries for a user — used by Cara to nudge users.
     */
    getDraftTimeEntriesByUser(userId: string): Promise<Array<TimeEntry>>;
    /**
     * / Returns the list of field names the requesting role may edit for a target user.
     */
    getEditableFields(requestingRole: string, isSelf: boolean): Promise<Array<string>>;
    /**
     * / Get the list of enabled module IDs for a firm.
     */
    getEnabledModules(firmId: string): Promise<Array<string>>;
    getEntityVersion(entityId: string): Promise<bigint>;
    getEventCheckpointAt(targetTime: bigint): Promise<bigint | null>;
    getEventsByEntity(entityId: string, entityType: string): Promise<Array<EventEntry>>;
    getEventsByFirm(firmId: string, since: bigint, until: bigint): Promise<Array<EventEntry>>;
    getEventsSince(sequence: bigint, limit: bigint): Promise<Array<EventEntry>>;
    getExpense(id: string): Promise<Expense | null>;
    getExpenseApprovalSteps(expenseId: string): Promise<Array<ExpenseApprovalStep>>;
    /**
     * / Get the stored firm pattern for a firm.
     */
    getFirmPatterns(firmId: string): Promise<FirmPattern | null>;
    /**
     * / Get the settings for a firm.  Returns null if not yet initialised.
     */
    getFirmSettings(firmId: string): Promise<FirmSettings | null>;
    /**
     * / Get the full audit trail for a firm (most recent `limit` entries).
     */
    getFullAuditTrail(firmId: string, limit: bigint): Promise<Array<AuditEntry>>;
    getHealthHistory(limit: bigint): Promise<Array<SystemHealth>>;
    getIdempotencyStats(): Promise<Stats>;
    /**
     * / Look up an invite by token (for the accept page).
     */
    getInviteByToken(token: string): Promise<{
        id: string;
        status: string;
        expiresAt: bigint;
        name: string;
        email: string;
    } | null>;
    getLatestEventSequence(): Promise<bigint>;
    getLatestSnapshot(firmId: string): Promise<Snapshot | null>;
    getLiveness(): Promise<boolean>;
    /**
     * / Get the full persistent memory record for a user.
     */
    getMemory(userId: string): Promise<UserMemoryRecord | null>;
    /**
     * / List all memory evolution phases (1-5), their active status, and features.
     */
    getMemoryEvolutionPhases(): Promise<Array<MemoryEvolutionPhase>>;
    getMigrationHistory(): Promise<Array<MigrationEntry>>;
    getMigrationStatus(version: bigint): Promise<MigrationStatus | null>;
    /**
     * / Get audit entries for a specific user (actor).
     */
    getMyAuditTrail(userId: string, limit: bigint): Promise<Array<AuditEntry>>;
    getPTOBalance(employeeId: string, year: bigint): Promise<PTOBalance | null>;
    getPTORequest(id: string): Promise<PTORequest | null>;
    getPendingApprovals(userId: string, firmId: string, callerRole: string): Promise<PendingApprovals>;
    getPendingConflicts(firmId: string): Promise<Array<Conflict>>;
    /**
     * / Return all active Firm Playbook entries for a firm.
     */
    getPlaybookEntriesForFirm(firmId: string): Promise<Array<PlaybookEntry>>;
    /**
     * / Return the most recent active entry for a specific workflow within a firm.
     */
    getPlaybookEntryForWorkflow(firmId: string, workflowId: string): Promise<PlaybookEntry | null>;
    /**
     * / Return the full version history for a playbook entry.
     */
    getPlaybookEntryHistory(entryId: string): Promise<Array<PlaybookHistory>>;
    getProject(id: string): Promise<Project | null>;
    /**
     * / Returns live project actuals from approved time entries for a project.
     */
    getProjectActuals(projectId: string): Promise<ProjectActuals>;
    /**
     * / Live computed project actuals — total hours, billable hours, non-billable hours, and
     * / estimated cost (billableHours * avg billable rate). Scoped to firmId for security.
     */
    getProjectActualsByFirm(projectId: string, firmId: string): Promise<{
        totalHours: number;
        totalCost: number;
        billableHours: number;
        nonBillableHours: number;
    }>;
    getProjectBudgetStatus(projectId: string, contractHours: number, weeklyLoggedHours: number): Promise<ProjectBudgetStatus>;
    /**
     * / Returns a full cross-module project summary: hours, expenses, allocation, utilisation.
     */
    getProjectSummary(projectId: string): Promise<ProjectSummary | null>;
    getReadiness(): Promise<boolean>;
    /**
     * / Get a rollback token by its tokenId.
     */
    getRollbackToken(tokenId: string): Promise<RollbackToken | null>;
    /**
     * / Get a single scenario by id (returns null if not found).
     */
    getScenarioById(id: string): Promise<Scenario | null>;
    /**
     * / Get all active (non-archived) scenarios for a firm.
     */
    getScenariosByFirm(firmId: string): Promise<Array<Scenario>>;
    getSnapshotAt(firmId: string, timestamp: bigint): Promise<Snapshot | null>;
    getSystemHealth(): Promise<SystemHealth>;
    /**
     * / Return a comprehensive system health status for Admin dashboards and monitoring.
     */
    getSystemHealthStatus(): Promise<{
        status: string;
        pendingApprovals: bigint;
        openCircuits: Array<string>;
        components: Array<[string, string]>;
        activeWorkflowBindings: bigint;
        idempotencyStats: Stats;
        caraVersion: string;
        recentErrors: Array<[string, bigint]>;
        activeConflicts: bigint;
    }>;
    getSystemMetrics(): Promise<Metrics>;
    getSystemStatus(): Promise<SystemStatus>;
    getTimeCategory(id: string): Promise<TimeCategory | null>;
    getTimeCategoryEntry(id: string): Promise<TimeCategoryEntry | null>;
    getTimeCategorySummary(firmId: string, startDate: bigint, endDate: bigint): Promise<Array<CategorySummary>>;
    getTimeEntriesByFirm(firmId: string): Promise<Array<TimeEntry>>;
    getTimeEntriesByProject(projectId: string): Promise<Array<TimeEntry>>;
    getTimeEntriesByUser(userId: string): Promise<Array<TimeEntry>>;
    getTimeEntry(id: string): Promise<TimeEntry | null>;
    getUser(id: string): Promise<User | null>;
    /**
     * / Get the full extended Cara memory for a user.
     */
    getUserCaraMemory(userId: string): Promise<UserCaraMemory | null>;
    /**
     * / Get preferences for a user.  Returns null if not yet set; frontend should use defaults.
     */
    getUserPreferences(userId: string): Promise<UserPreferences | null>;
    /**
     * / Get user record scoped to the requesting role — strips financials for roles that cannot see them.
     */
    getUserView(id: string, requestingRole: string): Promise<UserView | null>;
    /**
     * / Get the workflow binding for a session (null if expired or not found).
     */
    getWorkflowBinding(sessionId: string): Promise<WorkflowBinding | null>;
    getWorkflowGraph(): Promise<WorkflowGraph>;
    getWorkflowNode(id: string): Promise<WorkflowNode | null>;
    getWorkflowsByModule(module: string): Promise<Array<WorkflowNode>>;
    getWorkflowsByRole(role: string): Promise<Array<WorkflowNode>>;
    /**
     * / Initialise default settings for a new firm.
     * / Idempotent — safe to call multiple times; returns existing settings if already initialised.
     */
    initFirmSettings(firmId: string, firmName: string, industry: string): Promise<{
        __kind__: "ok";
        ok: FirmSettings;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Seed the complete workflow graph for all modules.
     * / Idempotent — safe to call multiple times; re-seeds on each call.
     */
    initWorkflowGraph(): Promise<void>;
    /**
     * / One-time idempotent initialization: seeds workflow graph, registers v2.0.0 migration,
     * / sets test harness flag to disabled, and activates memory phases 1-4.
     * / Safe to call multiple times — each sub-operation is idempotent.
     */
    initializeCARA(): Promise<void>;
    isCircuitAvailable(name: string): Promise<boolean>;
    isFeatureEnabled(name: string): Promise<boolean>;
    isFeatureEnabledForFirm(name: string, firmId: string): Promise<boolean>;
    isFeatureEnabledForPercent(name: string, userId: string): Promise<boolean>;
    isFeatureEnabledForRole(name: string, role: string): Promise<boolean>;
    isIdempotencyKeyRegistered(key: string): Promise<boolean>;
    listActiveTimeCategories(firmId: string): Promise<Array<TimeCategory>>;
    listAllocationsByFirm(firmId: string): Promise<Array<ResourceAllocation>>;
    listAllocationsByProject(projectId: string): Promise<Array<ResourceAllocation>>;
    listAllocationsByUser(userId: string): Promise<Array<ResourceAllocation>>;
    /**
     * / All approved PTO requests for an employee — for HR balance display.
     */
    listApprovedPTOByEmployee(employeeId: string): Promise<Array<PTORequest>>;
    /**
     * / All approved PTO requests for a firm — for resource planning capacity blocks.
     */
    listApprovedPTOByFirm(firmId: string): Promise<Array<PTORequest>>;
    /**
     * / Industry-neutral default expense category names for new-firm dropdowns.
     */
    listDefaultExpenseCategories(): Promise<Array<string>>;
    /**
     * / Industry-neutral default PTO type names for new-firm dropdowns.
     */
    listDefaultPTOTypes(): Promise<Array<string>>;
    listDefaultProjectTypes(): Promise<Array<string>>;
    listDemoSessions(firmId: string): Promise<Array<DemoSession>>;
    listExpenseNotifications(): Promise<Array<EmailNotification>>;
    listExpenses(): Promise<Array<Expense>>;
    listExpensesByEmployee(employeeId: string): Promise<Array<Expense>>;
    listExpensesByFirm(firmId: string, requestingRole: string, requestingUserId: string): Promise<Array<Expense>>;
    /**
     * / User-scoped expense approvals — returns only the expenses this user/role can approve.
     * / Admin/Principal/Finance see all Submitted + ManagerApproved; PM/HR see all Submitted.
     */
    listExpensesPendingApprovalForUser(firmId: string, userId: string, userRole: string): Promise<Array<Expense>>;
    listExpensesPendingFinanceRecording(firmId: string): Promise<Array<Expense>>;
    listExpensesPendingManagerApproval(firmId: string): Promise<Array<Expense>>;
    /**
     * / List approval requests I initiated.
     */
    listMyApprovalRequests(userId: string): Promise<Array<ApprovalRequest>>;
    listOnboardingAssignmentsByEmployee(employeeId: string): Promise<Array<OnboardingAssignment>>;
    listOnboardingAssignmentsByFirm(firmId: string): Promise<Array<OnboardingAssignment>>;
    listOnboardingTemplates(firmId: string): Promise<Array<OnboardingTemplate>>;
    listPTOByEmployee(employeeId: string): Promise<Array<PTORequest>>;
    listPTOByFirm(firmId: string, requestingRole: string, requestingUserId: string): Promise<Array<PTORequest>>;
    listPTONotifications(): Promise<Array<EmailNotification>>;
    listPTOPendingApproval(firmId: string): Promise<Array<PTORequest>>;
    /**
     * / User-scoped PTO approvals — returns only the PTO requests this user/role can approve.
     * / Admin/Principal/HR/ProjectManager see all Submitted PTO for the firm.
     */
    listPTOPendingApprovalForUser(firmId: string, userId: string, userRole: string): Promise<Array<PTORequest>>;
    /**
     * / List all pending approval requests for a firm and role.
     * / firmId is matched against entityId prefix convention "FIRM_ID:...".
     * / For simplicity, returns all pending requests where the role is in requiredRoles.
     */
    listPendingApprovals(firmId: string, role: string): Promise<Array<ApprovalRequest>>;
    /**
     * / List all pending invites for a firm.
     */
    listPendingInvites(firmId: string): Promise<Array<{
        id: string;
        status: string;
        expiresAt: bigint;
        name: string;
        sentAt: bigint;
        email: string;
    }>>;
    listProjectAllocationsByFirm(firmId: string): Promise<Array<[string, Array<ResourceAllocation>]>>;
    listProjects(): Promise<Array<Project>>;
    listProjectsByFirm(firmId: string): Promise<Array<Project>>;
    listProjectsByManager(managerId: string): Promise<Array<Project>>;
    /**
     * / List the last 20 rollback tokens for a given actor.
     */
    listRollbackTokens(actorId: string): Promise<Array<RollbackToken>>;
    listSnapshots(firmId: string): Promise<Array<Snapshot>>;
    listTimeCategoriesByFirm(firmId: string): Promise<Array<TimeCategory>>;
    listTimeCategoryEntriesByFirm(firmId: string, weekNumber: bigint, year: bigint): Promise<Array<TimeCategoryEntry>>;
    listTimeCategoryEntriesByUser(userId: string, weekNumber: bigint, year: bigint): Promise<Array<TimeCategoryEntry>>;
    listTimeEntries(): Promise<Array<TimeEntry>>;
    /**
     * / Role-scoped time entries for a firm.
     * / Admin/Principal: all entries. Manager/PM: entries for their managed users.
     * / Staff/Accountant/HR: own entries only.
     */
    listTimeEntriesByFirm(firmId: string, requestingRole: string, requestingUserId: string): Promise<Array<TimeEntry>>;
    listUsers(): Promise<Array<User>>;
    listUsersByFirm(firmId: string): Promise<Array<User>>;
    /**
     * / Record that CARA showed the SOP capture prompt for a workflow.
     * / Call this immediately after surfacing the prompt to the user.
     */
    markSOPPrompted(firmId: string, workflowId: string): Promise<void>;
    markSnapshotRestored(snapshotId: string): Promise<Result>;
    nukeAllDemoData(firmId: string, requestingRole: string): Promise<{
        __kind__: "ok";
        ok: bigint;
    } | {
        __kind__: "err";
        err: string;
    }>;
    pruneOldSnapshots(firmId: string, keepCount: bigint): Promise<bigint>;
    /**
     * / Purge expired workflow bindings to reclaim memory. Returns count removed.
     */
    purgeExpiredBindings(): Promise<bigint>;
    queryAuditByActor(principal: string, since: bigint): Promise<Array<AuditEntry>>;
    queryAuditByFirm(firmId: string, since: bigint, until: bigint): Promise<Array<AuditEntry>>;
    queryAuditByTarget(targetEntity: string, targetId: string): Promise<Array<AuditEntry>>;
    /**
     * / Record an action event for pattern analysis.
     * / Pass timestamp = 0 to use Time.now() on the backend.
     */
    recordAction(userId: string, actionType: string, timestamp: bigint): Promise<void>;
    recordAudit(entry: AuditEntry): Promise<Result_1>;
    recordCircuitFailure(name: string): Promise<Result>;
    recordCircuitSuccess(name: string): Promise<Result>;
    recordComponentHealth(component: ComponentHealth): Promise<void>;
    recordDemoEvent(userId: string, sessionId: string, firmId: string, eventType: string, pagePath: string, action: string, result: string, durationSeconds: bigint): Promise<void>;
    recordExpenseByFinance(id: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Record a completed workflow for firm-level pattern analysis.
     */
    recordFirmActivity(firmId: string, workflowId: string, role: string, completedAt: bigint): Promise<void>;
    /**
     * / Record the last used action pill for Cara pattern analysis.
     */
    recordLastUsedPill(userId: string, pillId: string): Promise<void>;
    /**
     * / Called on every login — updates lastLoginAt, sets currentSessionStartedAt,
     * / increments loginCount. Creates the record if it does not exist yet.
     */
    recordLogin(userId: string, firmId: string, role: string): Promise<void>;
    /**
     * / Register and apply the CARA 2.0 schema migration. Idempotent.
     */
    registerAndApplyCaraV200(): Promise<Result>;
    registerCircuit(config: CircuitBreakerConfig): Promise<Result>;
    registerMigration(migration: MigrationEntry): Promise<Result>;
    rejectExpenseByManager(id: string, approverId: string, approverName: string, notes: string | null, employeeEmail: string, employeeName: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    rejectPTO(id: string, managerId: string, managerName: string, notes: string | null, employeeEmail: string, employeeName: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    replayEventsFrom(sequence: bigint): Promise<Array<EventEntry>>;
    /**
     * / Resend an existing invite email (refreshes token and expiry).
     */
    resendInvite(inviteId: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    resetCircuit(name: string): Promise<Result>;
    /**
     * / Reset a user's preferences to system defaults.
     */
    resetUserPreferences(userId: string, firmId: string): Promise<{
        __kind__: "ok";
        ok: UserPreferences;
    } | {
        __kind__: "err";
        err: string;
    }>;
    resolveConflict(conflictId: string, resolution: ConflictResolution, mergedData: string | null): Promise<Result>;
    rollbackMigration(version: bigint): Promise<Result>;
    /**
     * / Set or replace the active workflow intent for a user (CARA multi-step flow state).
     */
    setActiveWorkflowIntent(userId: string, intent: WorkflowIntentObject__1): Promise<void>;
    setFeatureFlag(flag: FeatureFlag): Promise<Result>;
    setPTOBalance(balance: PTOBalance): Promise<void>;
    setSystemVersion(v: string): Promise<void>;
    /**
     * / Upsert the full preferences record for a user.
     * / Any authenticated user may set their own preferences — no role restriction.
     */
    setUserPreferences(userId: string, firmId: string, prefs: {
        theme: string;
        defaultView: string;
        notificationFrequency: string;
        caraAutoOpenBriefing: boolean;
        visibleHomeCards: Array<string>;
        language: string;
        sidebarCollapsed: boolean;
        caraAutoOpen: boolean;
    }): Promise<{
        __kind__: "ok";
        ok: UserPreferences;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Check whether CARA should prompt the user to capture an SOP for a workflow.
     * / Returns true when no active entry exists AND (never prompted OR >7 days since last prompt).
     */
    shouldPromptForSOP(firmId: string, workflowId: string): Promise<boolean>;
    /**
     * / Mark that a user started a task (for incomplete-task tracking).
     */
    startTask(userId: string, taskType: string, description: string, routeHint: string, contextData: string): Promise<void>;
    /**
     * / Create a time entry and return it. Project actuals are always computed live on read,
     * / so no additional sync step is needed — actuals are always fresh from getProjectActuals.
     * / firmId is validated to match the entry before creation.
     */
    submitAndSyncTimeEntry(entry: TimeEntry, firmId: string): Promise<{
        __kind__: "ok";
        ok: TimeEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Submit an approval or rejection for a request.
     */
    submitApproval(requestId: string, approverId: string, approved: boolean, reason: string | null): Promise<WriteResult>;
    /**
     * / Submit a draft expense for manager approval.
     * / Caller provides employee and manager email/name for notifications.
     */
    submitExpense(id: string, employeeEmail: string, employeeName: string, managerEmail: string, managerName: string): Promise<{
        __kind__: "ok";
        ok: Expense;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Submit an expense with full audit trail.
     */
    submitExpenseVerified(expense: Expense, employeeEmail: string, employeeName: string, managerEmail: string, managerName: string): Promise<WriteResult>;
    /**
     * / Submit a PTO request; caller provides manager email/name for notifications.
     */
    submitPTORequest(request: PTORequest, managerEmail: string, managerName: string): Promise<{
        __kind__: "ok";
        ok: PTORequest;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Run all four test suites and aggregate results.
     */
    test_runAllTests(): Promise<{
        totalTests: bigint;
        results: Array<[string, boolean, string]>;
        failed: bigint;
        passed: bigint;
    }>;
    /**
     * / Validate that the audit trail is written, queryable, and complete.
     */
    test_validateAuditTrail(): Promise<{
        steps: Array<[string, boolean, string]>;
        passed: boolean;
    }>;
    /**
     * / Validate that Cara context retention (WorkflowIntentObject) persists correctly.
     */
    test_validateContextRetention(): Promise<{
        steps: Array<[string, boolean, string]>;
        passed: boolean;
    }>;
    /**
     * / Validate the PTO approval flow end-to-end.
     */
    test_validatePTOApprovalFlow(): Promise<{
        steps: Array<[string, boolean, string]>;
        passed: boolean;
    }>;
    /**
     * / Validate and exercise the full time entry flow end-to-end.
     */
    test_validateTimeEntryFlow(): Promise<{
        steps: Array<[string, boolean, string]>;
        passed: boolean;
    }>;
    /**
     * / Toggle a module on or off.  Admin-only.
     */
    toggleFirmModule(firmId: string, moduleId: string, enabled: boolean, callerRole: string, updatedBy: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update the lastActivityAt timestamp on a binding, extending its expiry.
     */
    touchWorkflowBinding(sessionId: string): Promise<void>;
    /**
     * / Remove a workflow binding (after commit or cancel).
     */
    unbindWorkflow(sessionId: string): Promise<void>;
    updateAllocation(id: string, updates: {
        endDate?: bigint | null;
        allocatedHours?: number;
        role?: string;
        notes?: string;
        weeklyCapHours?: number;
    }): Promise<{
        __kind__: "ok";
        ok: ResourceAllocation;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update an employee record with role check and full audit trail.
     */
    updateEmployeeVerified(employeeId: string, firmId: string, fields: UserFieldUpdates, requestingRole: string, requestorId: string): Promise<WriteResult>;
    /**
     * / Role-scoped employee update with firmId validation.
     * / Validates that requestingRole is allowed to update the provided fields,
     * / then applies the update. Wraps the existing updateFields logic.
     */
    updateEmployeeWithRoleCheck(employeeId: string, firmId: string, fields: UserFieldUpdates, requestingRole: string, requestorId: string): Promise<{
        __kind__: "ok";
        ok: User;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateEntityVersion(entityId: string): Promise<bigint>;
    /**
     * / Fully update firm settings.  Admin-only.
     */
    updateFirmSettings(firmId: string, callerRole: string, updatedBy: string, incoming: {
        timezone: string;
        fiscalYearStart: string;
        firmName: string;
        enabledModules: Array<string>;
        auditLogRetentionDays: bigint;
        currency: string;
        caraMemoryEnabled: boolean;
        approvalChain: ApprovalChain;
        industry: string;
    }): Promise<{
        __kind__: "ok";
        ok: FirmSettings;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Recompute and store the FirmPattern for a firm from the raw activity log.
     */
    updateFirmWorkflowCompletionRate(firmId: string): Promise<void>;
    updateOnboardingTemplate(id: string, name: string, description: string, taskTemplates: Array<OnboardingTaskTemplate>, updatedBy: string): Promise<{
        __kind__: "ok";
        ok: OnboardingTemplate;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update an existing playbook entry. Caller must be admin or principal.
     */
    updatePlaybookEntry(entryId: string, newAction: string, riskFlags: Array<string>, approverRole: string | null, updatedBy: string, callerRole: string): Promise<{
        __kind__: "ok";
        ok: PlaybookEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update user preferences (Cara AI mode, voice enabled).
     */
    updatePreferences(userId: string, caraAIEnabled: boolean, voiceEnabled: boolean): Promise<void>;
    updateProject(project: Project): Promise<{
        __kind__: "ok";
        ok: Project;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update a project with full audit trail.
     */
    updateProjectVerified(project: Project, actorId: string): Promise<WriteResult>;
    /**
     * / Update scenario fields (name, description, changes JSON, results JSON, status, riskScore).
     */
    updateScenario(id: string, name: string, description: string, changes: string, results: string, status: string, riskScore: bigint): Promise<{
        __kind__: "ok";
        ok: Scenario;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateTimeCategory(id: string, updates: {
        isBillable?: boolean;
        icon?: string;
        name?: string;
        color?: string;
        description?: string;
        isActive?: boolean;
    }): Promise<{
        __kind__: "ok";
        ok: TimeCategory;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateTimeCategoryEntry(id: string, updates: {
        hours?: number;
        notes?: string;
    }): Promise<{
        __kind__: "ok";
        ok: TimeCategoryEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateTimeEntry(entry: TimeEntry): Promise<{
        __kind__: "ok";
        ok: TimeEntry;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateUser(user: User): Promise<{
        __kind__: "ok";
        ok: User;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Role-scoped partial update — only the fields the requesting role is allowed to change.
     * / requestorId is the id of the person making the request (for self-edit detection).
     */
    updateUserFields(targetUserId: string, requestorId: string, requestingRole: string, updates: UserFieldUpdates): Promise<{
        __kind__: "ok";
        ok: User;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Update a single named preference field.  Valid keys:
     * /   theme | defaultView | notificationFrequency | sidebarCollapsed |
     * /   caraAutoOpen | caraAutoOpenBriefing | language
     */
    updateUserPreference(userId: string, firmId: string, key: string, value: string): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    updateUserWithRole(userId: string, updatedUser: UserFieldUpdates, requestingRole: string, requestingUserId: string): Promise<{
        __kind__: "ok";
        ok: UserView;
    } | {
        __kind__: "err";
        err: string;
    }>;
    validateAllocation(userId: string, projectId: string, firmId: string, requestedHours: number, existingAllocId: string | null): Promise<{
        __kind__: "ok";
        ok: null;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Validate a resource allocation without writing.
     */
    validateAllocationInputs(alloc: {
        endDate: string;
        userId: string;
        hoursPerWeek: number;
        projectId: string;
        startDate: string;
    }): Promise<ValidationResult>;
    /**
     * / Validate an expense without writing.
     */
    validateExpenseInputs(exp: {
        description: string;
        projectId: string;
        category: string;
        amount: number;
    }): Promise<ValidationResult>;
    /**
     * / Validate a PTO request without writing.
     */
    validatePTORequestInputs(req: {
        endDate: string;
        notes?: string;
        ptoType: string;
        startDate: string;
    }): Promise<ValidationResult>;
    /**
     * / Validate a project without writing.
     */
    validateProjectInputs(proj: {
        endDate: string;
        name: string;
        budget: number;
        startDate: string;
    }): Promise<ValidationResult>;
    /**
     * / Validate a scenario without writing.
     */
    validateScenarioInputs(scen: {
        name: string;
        description: string;
        projectId: string;
    }): Promise<ValidationResult>;
    /**
     * / Validate a time entry without writing — returns ValidationResult for the frontend.
     */
    validateTimeEntryInputs(entry: {
        hours: number;
        date: string;
        projectId: string;
        notes: string;
        activity: string;
    }): Promise<ValidationResult>;
    verifyAuditCompleteness(since: bigint, until: bigint): Promise<CompletenessReport>;
    verifyEventLogIntegrity(): Promise<IntegrityReport>;
    verifyMigrationConsistency(): Promise<ConsistencyReport>;
    /**
     * / Verify that all expected schema 2.0.0 stable variables are registered.
     */
    verifySchemaVersion(): Promise<SchemaVerifyResult>;
    verifySnapshot(snapshotId: string): Promise<VerifyResult>;
    /**
     * / 4. Advance the WIO to the next step.
     */
    wio_advance_step(userId: string, nextStepId: string, expectedInput: string, nextActions: Array<string>): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / 7. Delete the WIO for a user (workflow complete or cancelled).
     */
    wio_clear(userId: string): Promise<{
        __kind__: "ok";
        ok: boolean;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / Return the current CARA version string. Used by the frontend to display
     * / the CARA version in the overlay and in AuditLog entries as caraVersion.
     * / 1. Create or overwrite the WIO for a user. Called when a pill is tapped.
     */
    wio_create(userId: string, workflowId: string, userRole: string, firmId: string, firstStepId: string, expectedInput: string, nextActions: Array<string>): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / 2. Get the current WIO for a user. Called at the start of every CARA interaction.
     */
    wio_get(userId: string): Promise<WorkflowIntentObject | null>;
    /**
     * / 9. Retrieve a specific input value by key from the WIO.
     */
    wio_get_input(userId: string, key: string): Promise<string | null>;
    /**
     * / 2b. Set (full replace) the WIO for a user. Called when CARA writes back the full WIO.
     * / This is the canonical write-back path for the frontend WIO persistence loop.
     */
    wio_set(userId: string, wio: WorkflowIntentObject): Promise<void>;
    /**
     * / 5. Set status="awaiting_input". MUST be called BEFORE appending the question to chat.
     */
    wio_set_awaiting_confirmation(userId: string, confirmationType: string): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / 8. Update currentItemIndex and totalItems for approval-walk workflows.
     */
    wio_set_item_index(userId: string, index: bigint, total: bigint): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / 6. Set status="ready_to_commit" — diff shown, waiting for explicit "Make It So".
     */
    wio_set_ready_to_commit(userId: string): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
    /**
     * / 3. Upsert a single input key-value pair into the WIO.
     */
    wio_update_input(userId: string, key: string, value: string): Promise<{
        __kind__: "ok";
        ok: WorkflowIntentObject;
    } | {
        __kind__: "err";
        err: string;
    }>;
}
