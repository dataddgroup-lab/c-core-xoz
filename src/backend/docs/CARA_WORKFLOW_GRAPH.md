# CARA Workflow Graph v2.0

> Machine-readable + human-readable documentation of all CARA-supported workflows.
> Generated from `WorkflowGraph.mo` — 21 workflow nodes across 9 modules.

---

## Module: TimeTracking

### time-entry-create
- **Name**: Create Time Entry
- **Required Inputs**: projectId, hours, date, billable, activityType, notes
- **Dependent Models**: TimeEntry, Project, User
- **Preconditions**:
  - User must be assigned to the project or be Admin/PM
  - Date must be within open billing period
- **Postconditions**:
  - TimeEntry record created with status=Draft
  - Project actuals updated on read
- **Side Effects**: UserMemory action pattern updated; AuditLog entry written
- **Backend Functions**: caraCreateTimeEntry, submitAndSyncTimeEntry, createTimeEntry, createTimeEntryVerified
- **UI Surfaces**: TimeEntry grid, Cara chat flow, Weekly timesheet
- **Permissions**: Staff, PM, Principal, Admin
- **Expected Outputs**: TimeEntry record with id, status=Draft
- **AuditLog**: yes
- **RollbackToken**: yes
- **IdempotencyKey**: `time_entry_{userId}_{projectId}_{date}_{hours}`
- **Validation**: InputValidator.validateTimeEntry

---

### time-entry-submit-week
- **Name**: Submit Week Timesheet
- **Required Inputs**: userId, weekNumber, year
- **Dependent Models**: TimeEntry, User
- **Preconditions**:
  - At least one Draft entry exists for the week
  - User owns the entries
- **Postconditions**:
  - All Draft entries for the week set to status=Submitted
  - PM notified
- **Side Effects**: Email notification to PM/manager; AuditLog entry written
- **Backend Functions**: updateTimeEntry, getTimeEntriesByUser
- **UI Surfaces**: TimeEntry grid submit button, Cara weekly summary
- **Permissions**: Staff, PM, Principal, Admin
- **Expected Outputs**: Updated TimeEntry records with status=Submitted
- **AuditLog**: yes
- **RollbackToken**: no

---

### time-entry-approve
- **Name**: Approve Time Entries
- **Required Inputs**: timeEntryIds, approverId, approverNote
- **Dependent Models**: TimeEntry, Project, User
- **Preconditions**:
  - Caller has PM, Principal, or Admin role
  - Entries must be in Submitted status
- **Postconditions**:
  - TimeEntry status set to Approved
  - Project actuals reflect approved hours
  - Employee notified
- **Side Effects**: Email notification to employee; AuditLog entry written; Project budget recalculation
- **Backend Functions**: updateTimeEntry
- **UI Surfaces**: HR module approvals, Project detail approvals, Cara approval walkthrough
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Approved TimeEntry records; Updated project actuals
- **AuditLog**: yes
- **RollbackToken**: no

---

## Module: PTO

### pto-request-submit
- **Name**: Submit PTO Request
- **Required Inputs**: employeeId, employeeName, ptoType, startDate, endDate, days, reason, managerEmail, managerName
- **Dependent Models**: PTORequest, PTOBalance, User
- **Preconditions**:
  - Employee has sufficient PTO balance for the type
  - Dates do not conflict with existing approved PTO
- **Postconditions**:
  - PTORequest created with status=Pending
  - Manager receives email notification
- **Side Effects**: Email to manager; UserMemory pattern updated; AuditLog entry written
- **Backend Functions**: submitPTORequest, caraSubmitPTO
- **UI Surfaces**: PTO request form, Cara PTO guided flow
- **Permissions**: Staff, PM, Principal
- **Expected Outputs**: PTORequest record with status=Pending
- **AuditLog**: yes
- **RollbackToken**: no

---

### pto-request-approve
- **Name**: Approve PTO Request
- **Required Inputs**: requestId, managerId, managerName, notes, employeeEmail, employeeName
- **Dependent Models**: PTORequest, PTOBalance, ResourceAllocation
- **Preconditions**:
  - Request status is Pending
  - Caller has PM, Principal, or Admin role
- **Postconditions**:
  - PTORequest status set to Approved
  - PTOBalance deducted
  - Employee capacity blocked in ResourceMgmt
  - Employee notified
- **Side Effects**: Email to employee; ResourceAllocation capacity flag set; AuditLog entry written
- **Backend Functions**: approvePTO, caraApprovePTO, approvePTOAndSync, approveOrRejectPTOVerified
- **UI Surfaces**: HR module PTO approvals, Cara approval walkthrough, Project manager dashboard
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: PTORequest with status=Approved; Updated PTOBalance
- **AuditLog**: yes
- **RollbackToken**: yes
- **IdempotencyKey**: `pto_action_{requestId}_approve`

---

### pto-request-reject
- **Name**: Reject PTO Request
- **Required Inputs**: requestId, managerId, managerName, notes, employeeEmail, employeeName
- **Dependent Models**: PTORequest, User
- **Preconditions**:
  - Request status is Pending
  - Caller has PM, Principal, or Admin role
- **Postconditions**:
  - PTORequest status set to Rejected
  - Employee notified with reason
- **Side Effects**: Email to employee; AuditLog entry written
- **Backend Functions**: rejectPTO, approveOrRejectPTOVerified
- **UI Surfaces**: HR module PTO approvals, Cara approval walkthrough
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: PTORequest with status=Rejected
- **AuditLog**: yes
- **RollbackToken**: yes
- **IdempotencyKey**: `pto_action_{requestId}_reject`

---

## Module: Expenses

### expense-submit
- **Name**: Submit Expense
- **Required Inputs**: description, amount, category, date, projectId, receipt, employeeEmail, employeeName, managerEmail, managerName
- **Dependent Models**: Expense, Project, User
- **Preconditions**:
  - Expense amount > 0
  - Category is valid for the firm
  - Employee is active
- **Postconditions**:
  - Expense record created and submitted
  - Manager receives approval request email
- **Side Effects**: Email to manager; UserMemory expense pattern updated; AuditLog entry written
- **Backend Functions**: createExpense, submitExpense, caraCreateExpense, caraSubmitExpense, submitExpenseVerified
- **UI Surfaces**: Expenses module, Cara expense guided flow
- **Permissions**: Staff, PM, Principal
- **Expected Outputs**: Expense record with status=PendingManagerApproval
- **AuditLog**: yes
- **RollbackToken**: yes
- **IdempotencyKey**: `expense_submit_{userId}_{projectId}_{amount}_{date}`
- **Validation**: InputValidator.validateExpense

---

### expense-approve-manager
- **Name**: Manager Approve Expense
- **Required Inputs**: expenseId, approverId, approverName, notes, employeeEmail, employeeName
- **Dependent Models**: Expense, ExpenseApprovalStep, User
- **Preconditions**:
  - Expense status is PendingManagerApproval
  - Caller has PM, Principal, or Admin role
- **Postconditions**:
  - Expense status set to PendingFinanceRecording
  - Finance team notified
  - Employee notified
- **Side Effects**: Email to employee; AuditLog entry written
- **Backend Functions**: approveExpenseByManager, approveExpenseVerified
- **UI Surfaces**: Expenses module approvals, Cara approval walkthrough
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Expense with status=PendingFinanceRecording; ExpenseApprovalStep record
- **AuditLog**: yes
- **RollbackToken**: yes

---

### expense-record-finance
- **Name**: Finance Record Expense
- **Required Inputs**: expenseId, approverId, approverName, notes, employeeEmail, employeeName
- **Dependent Models**: Expense, ExpenseApprovalStep
- **Preconditions**:
  - Expense status is PendingFinanceRecording
  - Caller has Admin role
- **Postconditions**:
  - Expense status set to FinanceRecorded
  - Employee notified of reimbursement
- **Side Effects**: Email to employee; AuditLog entry written; Project expense actuals updated
- **Backend Functions**: recordExpenseByFinance, approveExpenseVerified
- **UI Surfaces**: Finance module expense recording, Cara finance guided flow
- **Permissions**: Admin
- **Expected Outputs**: Expense with status=FinanceRecorded
- **AuditLog**: yes
- **RollbackToken**: yes

---

## Module: Projects

### project-create
- **Name**: Create Project
- **Required Inputs**: name, clientName, projectType, budget, startDate, endDate, managerId, firmId, status
- **Dependent Models**: Project, User, ResourceAllocation
- **Preconditions**:
  - Caller has PM, Principal, or Admin role
  - Manager user exists in the firm
- **Postconditions**:
  - Project record created
  - Manager assigned
  - Project visible in dashboards
- **Side Effects**: AuditLog entry written; EventLog entry written
- **Backend Functions**: createProject
- **UI Surfaces**: Projects module create form, Cara project creation flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Project record with id and status
- **AuditLog**: yes
- **RollbackToken**: no
- **Validation**: InputValidator.validateProject

---

### project-update
- **Name**: Update Project
- **Required Inputs**: projectId, fields to update (name/status/budget/endDate/etc.)
- **Dependent Models**: Project
- **Preconditions**:
  - Project exists
  - Caller has PM, Principal, or Admin role
  - Project is not archived
- **Postconditions**:
  - Project record updated
  - Dashboard actuals refreshed on next read
- **Side Effects**: AuditLog entry written; ConflictResolver version incremented; Snapshot created
- **Backend Functions**: updateProject, updateEntityVersion, updateProjectVerified
- **UI Surfaces**: Project detail edit form, Cara project update flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Updated Project record
- **AuditLog**: yes
- **RollbackToken**: yes
- **Validation**: InputValidator.validateProject

---

## Module: ResourceMgmt

### resource-assign
- **Name**: Assign Resource to Project
- **Required Inputs**: userId, projectId, firmId, allocatedHours, weeklyCapHours, role, startDate, notes
- **Dependent Models**: ResourceAllocation, Project, User
- **Preconditions**:
  - User is active and belongs to the firm
  - Project is active
  - Allocation does not exceed user weekly capacity
- **Postconditions**:
  - ResourceAllocation record created
  - Project team roster updated
  - User capacity marked
- **Side Effects**: AuditLog entry written; Project budget status recalculated; Snapshot created
- **Backend Functions**: createAllocation, validateAllocation, assignResourceVerified
- **UI Surfaces**: Resource Planning module, Project detail team panel, Cara resource assign flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: ResourceAllocation record with id
- **AuditLog**: yes
- **RollbackToken**: yes
- **IdempotencyKey**: `resource_assign_{userId}_{projectId}_{startDate}`
- **Validation**: InputValidator.validateAllocation

---

### resource-reassign
- **Name**: Reassign Resource
- **Required Inputs**: allocationId, newUserId, updatedFields
- **Dependent Models**: ResourceAllocation, Project, User
- **Preconditions**:
  - Allocation exists
  - New user is active and in the firm
  - Caller has PM, Principal, or Admin role
- **Postconditions**:
  - ResourceAllocation updated to new user
  - Old user capacity freed
  - New user capacity blocked
- **Side Effects**: AuditLog entry written; Email notification if configured
- **Backend Functions**: updateAllocation
- **UI Surfaces**: Resource Planning module, Cara resource reassign flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Updated ResourceAllocation record
- **AuditLog**: yes
- **RollbackToken**: no

---

## Module: HR

### employee-create
- **Name**: Create Employee
- **Required Inputs**: firstName, lastName, email, role, department, firmId, startDate, hourlyRate
- **Dependent Models**: User, PTOBalance
- **Preconditions**:
  - Caller has Admin role
  - Email is unique within the firm
- **Postconditions**:
  - User record created
  - PTOBalance initialized for the year
  - Invite email sent if requested
- **Side Effects**: Invite email optionally sent; AuditLog entry written
- **Backend Functions**: createUser, createInvite, setPTOBalance
- **UI Surfaces**: HR module add employee form, Cara employee onboarding flow
- **Permissions**: Admin
- **Expected Outputs**: User record with id and role
- **AuditLog**: yes
- **RollbackToken**: no

---

### employee-update
- **Name**: Update Employee Record
- **Required Inputs**: employeeId, firmId, fields to update, requestingRole
- **Dependent Models**: User
- **Preconditions**:
  - Employee exists and belongs to the firm
  - Caller has Admin, Principal, HR, or PM role
  - Fields are within role-allowed scope
- **Postconditions**:
  - User record updated with new field values
- **Side Effects**: AuditLog entry written
- **Backend Functions**: updateUserFields, updateEmployeeWithRoleCheck, updateEmployeeVerified
- **UI Surfaces**: HR module employee detail edit, Cara employee update flow
- **Permissions**: Admin
- **Expected Outputs**: Updated User record
- **AuditLog**: yes
- **RollbackToken**: yes

---

### employee-archive
- **Name**: Archive Employee
- **Required Inputs**: employeeId, firmId, requestingRole
- **Dependent Models**: User, ResourceAllocation
- **Preconditions**:
  - Caller has Admin or Principal role
  - Employee is not already archived
- **Postconditions**:
  - User.isArchived=true, isActive=false
  - Active allocations should be manually reviewed
- **Side Effects**: AuditLog entry written; Record preserved, never deleted
- **Backend Functions**: archiveEmployee
- **UI Surfaces**: HR module employee detail, Admin user management
- **Permissions**: Admin, Principal
- **Expected Outputs**: #ok confirmation; User record with isArchived=true
- **AuditLog**: yes
- **RollbackToken**: no

---

## Module: Scenarios

### scenario-create
- **Name**: Create Scenario
- **Required Inputs**: name, description, firmId, baselineDate, createdBy
- **Dependent Models**: Scenario, User, Project
- **Preconditions**:
  - Caller has PM, Principal, or Admin role
  - Firm exists
- **Postconditions**:
  - Scenario record created with status=Draft
- **Side Effects**: AuditLog entry written; Snapshot created
- **Backend Functions**: createScenario, createScenarioVerified
- **UI Surfaces**: Scenario Builder module, Cara scenario creation flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Scenario record with id and status=Draft
- **AuditLog**: yes
- **RollbackToken**: yes
- **Validation**: InputValidator.validateScenario

---

### scenario-analyze
- **Name**: Analyze Scenario
- **Required Inputs**: scenarioId, changes (JSON), modelingParameters
- **Dependent Models**: Scenario, Project, ResourceAllocation, TimeEntry
- **Preconditions**:
  - Scenario exists and status is Draft or Active
  - Changes JSON is valid
- **Postconditions**:
  - Scenario updated with results JSON and riskScore
  - Analysis results visible in Scenario Planner
- **Side Effects**: AuditLog entry written
- **Backend Functions**: updateScenario, getProjectSummary, getDashboardKPIs
- **UI Surfaces**: Scenario Builder results panel, Cara scenario analysis flow
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: Scenario record with results and riskScore; Plain-language analysis summary
- **AuditLog**: yes
- **RollbackToken**: no

---

### scenario-commit
- **Name**: Commit Scenario to Plan
- **Required Inputs**: scenarioId, commitNotes
- **Dependent Models**: Scenario, Project, ResourceAllocation
- **Preconditions**:
  - Caller has Principal or Admin role
  - Scenario has been analyzed (results exist)
  - Scenario is not archived
- **Postconditions**:
  - Scenario status set to Committed
  - Underlying plan data updated per scenario changes
- **Side Effects**: AuditLog entry written; Snapshot created before commit for rollback
- **Backend Functions**: updateScenario, createSnapshot
- **UI Surfaces**: Scenario Planner commit panel, Cara scenario commit flow
- **Permissions**: Principal, Admin
- **Expected Outputs**: Scenario with status=Committed; Snapshot for rollback
- **AuditLog**: yes
- **RollbackToken**: no (snapshot-based rollback)

---

## Module: Analytics

### firm-health-brief
- **Name**: Firm Health Briefing
- **Required Inputs**: firmId, userId, role
- **Dependent Models**: Project, TimeEntry, Expense, PTORequest, ResourceAllocation, User
- **Preconditions**:
  - Caller has Principal or Admin role
- **Postconditions**:
  - Dashboard KPIs computed and returned
  - Cara briefing generated
- **Side Effects**: UserMemory lastViewedReports updated
- **Backend Functions**: getDashboardKPIs, getBriefingData, getProjectSummary, listApprovedPTOByFirm
- **UI Surfaces**: Principal dashboard, Admin dashboard, Cara post-login briefing
- **Permissions**: Principal, Admin
- **Expected Outputs**: DashboardKPIs object; Narrative health summary
- **AuditLog**: no
- **RollbackToken**: no

---

## Module: Governance

### pending-approvals-review
- **Name**: Review Pending Approvals
- **Required Inputs**: firmId, approverId, approverRole
- **Dependent Models**: PTORequest, Expense, TimeEntry
- **Preconditions**:
  - Caller has PM, Principal, or Admin role
- **Postconditions**:
  - All pending items surfaced for review
  - Each item can be approved/rejected inline
- **Side Effects**: AuditLog entries per action taken
- **Backend Functions**: listPTOPendingApproval, listExpensesPendingManagerApproval, listExpensesPendingFinanceRecording, approvePTO, rejectPTO, approveExpenseByManager, rejectExpenseByManager
- **UI Surfaces**: Manager dashboard approvals panel, Cara approval walkthrough
- **Permissions**: PM, Principal, Admin
- **Expected Outputs**: List of pending items by type; Per-item approve/reject/skip result
- **AuditLog**: yes (per action)
- **RollbackToken**: yes (per action)

---

## Memory Schema v2.0

### Canister-Resident State

All state persists automatically via Enhanced Orthogonal Persistence (EOP). No `stable` keyword or pre/post-upgrade hooks required.

| Variable | Type | Description |
|---|---|---|
| `userState` | `Users.State` | All user/employee records, role, firmId, archived flag |
| `projectState` | `Projects.State` | All project records, status, budget, manager |
| `timeState` | `TimeEntries.State` | All time entries, status (draft/submitted/approved) |
| `expenseState` | `Expenses.State` | All expenses, multi-step approval state |
| `ptoState` | `PTO.State` | PTO requests, balances, approval history |
| `allocState` | `ResourceAllocation.State` | Resource allocations per project/user |
| `scenarioState` | `Scenarios.State` | Scenario records, changes JSON, results |
| `workflowGraphState` | `WorkflowGraph.State` | 21 workflow nodes, version counter |
| `caraState` | `CaraAI.State` | Conversation history per user |
| `memoryState` | `UserMemory.State` | Login tracking, action patterns, briefing data |
| `caraMemoryState` | `UserMemory.CaraState` | Active workflow intents, pill usage, firm patterns |
| `rollbackTokens` | `List<RollbackToken>` | 24h rollback tokens for all *Verified actions |
| `approvalRequests` | `List<ApprovalRequest>` | Multi-step governance approval chains |
| `workflowBindings` | `Map<Text, WorkflowBinding>` | Session-bound workflow context (2h TTL) |
| `idempotencyState` | `IdempotencyRegistry.State` | Deduplication keys with 24h TTL |
| `auditLogState` | `AuditLog.State` | Complete audit trail for all actions |
| `eventLogState` | `EventLog.State` | Event sourcing log with sequence numbers |
| `snapshotState` | `SnapshotManager.State` | Point-in-time firm state snapshots |
| `migrationState` | `MigrationRegistry.State` | Schema version, migration history |
| `circuitState` | `CircuitBreaker.State` | Circuit breaker states for critical paths |
| `featureFlagState` | `FeatureFlagStore.State` | Feature flags with rollout/firm/role scoping |
| `healthState` | `HealthCheck.State` | Component health, metrics, uptime |
| `conflictState` | `ConflictResolver.State` | Concurrent edit conflict detection |

### Memory Evolution Phases

| Phase | Name | Status | Features |
|---|---|---|---|
| 1 | Foundational | Active | login_tracking, action_recording, workflow_history, preferences, incomplete_tasks |
| 2 | Pattern Recognition | Active | top_actions_analysis, peak_hours_detection, login_frequency, common_projects |
| 3 | Predictive | Active | predictive_briefing, proactive_nudges, incomplete_workflow_detection, next_best_actions |
| 4 | Organizational | Active | firm_patterns, workflow_completion_rates, role_based_analytics, module_usage |
| 5 | Strategic | Inactive (future) | predictive_resource_planning, budget_forecasting, capacity_optimisation |

---

## Governance Model

### Governance Roles

| Role | Responsibilities |
|---|---|
| RegulatoryOwner | Regulatory compliance sign-off |
| ComplianceOfficer | Audit and compliance review |
| FinanceController | Financial approval for high-value actions |
| HRAdmin | Employee record changes, PTO policy |
| ProjectDirector | Project creation and budget approval |
| TechnicalOwner | System configuration changes |
| CanaryApprover | Staged rollout gate approval |
| ExecutiveApprover | Final executive approval gate |

### Approval Gates

| Gate | Trigger |
|---|---|
| PreCommitReview | Any *Verified write above threshold |
| RoleBasedApproval | Specific role required for action |
| MultiStepChain | Sequential approvals across roles |
| CanaryDeploymentGate | Feature flag staged rollout |
| FinalCommitGate | Executive sign-off for high-risk changes |

### Audit Trail Fields

Every AuditLog entry contains:
- `id` — unique entry identifier
- `action` — #Create | #Update | #Delete | #Archive
- `actorPrincipal` — who initiated the action
- `actorRole` — their role at time of action
- `firmId` — tenant isolation key
- `targetEntity` — entity type (TimeEntry, PTORequest, etc.)
- `targetId` — specific record id
- `before` — JSON snapshot of state before action
- `after` — JSON snapshot of state after action
- `timestamp` — Nat64 nanoseconds since epoch
- `sessionId` — encoded CARA metadata (caraVersion, workflowId, rollbackTokenId, inputsCollected, pillsUsed)

---

## Error Codes Reference

| Code | Meaning | Retryable |
|---|---|---|
| `VALIDATION_FAILED` | Input validation failed (missing/invalid fields) | yes |
| `PERMISSION_DENIED` | Role insufficient for this action | no |
| `PRECONDITION_FAILED` | Business rule not met (e.g. over capacity) | no |
| `NOT_FOUND` | Referenced entity does not exist | no |
| `DUPLICATE` | Record already exists with same key | no |
| `EXPIRED` | Token or request has passed its TTL | no |
| `ALREADY_USED` | Rollback token already consumed | no |
| `ALREADY_DECIDED` | Approval already approved or rejected | no |
| `CANISTER_ERROR` | Circuit breaker open or backend unavailable | yes |
| `ROLLBACK_FAILED` | Entity rollback could not be executed | yes |
| `NOT_IMPLEMENTED` | Feature not yet activated (e.g. Phase 5 memory) | no |
| `INVALID_PHASE` | Memory phase out of range 1-5 | no |
