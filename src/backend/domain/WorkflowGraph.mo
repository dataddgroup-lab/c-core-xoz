import Map  "mo:core/Map";
import List "mo:core/List";
import Time "mo:core/Time";
import Text "mo:core/Text";
import Int  "mo:core/Int";

/// WorkflowGraph — machine-readable graph of all application workflows.
///
/// Stored in canister-resident state (enhanced orthogonal persistence).
/// Used by Cara to know which workflows exist, what they require,
/// and who is allowed to execute them.
module {

  // ── Types ─────────────────────────────────────────────────────────────────

  public type WorkflowNode = {
    id               : Text;
    module_          : Text;   // "HR" | "Finance" | "Projects" | "TimeTracking" | "PTO" | "Expenses" | "Scenarios" | "ResourceMgmt" | "Collaboration" | "Analytics" | "Governance"
    name             : Text;
    requiredInputs   : [Text];
    dependentModels  : [Text];
    preconditions    : [Text];
    postconditions   : [Text];
    sideEffects      : [Text];
    apiCalls         : [Text];
    uiSurfaces       : [Text];
    rolePermissions  : [Text]; // e.g. ["Staff", "PM", "Principal", "Admin"]
    expectedOutputs  : [Text];
  };

  public type WorkflowGraph = {
    version     : Nat;
    lastUpdated : Int;
    nodes       : [WorkflowNode];
  };

  public type State = {
    graph : Map.Map<Text, WorkflowNode>; // keyed by WorkflowNode.id
    version : List.List<Nat>;             // single-element list used as mutable Nat
    lastUpdated : List.List<Int>;         // single-element list used as mutable Int
  };

  // ── State Init ─────────────────────────────────────────────────────────────

  public func initState() : State {
    {
      graph       = Map.empty<Text, WorkflowNode>();
      version     = List.singleton<Nat>(0);
      lastUpdated = List.singleton<Int>(0);
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────

  func setVersion(state : State, v : Nat) {
    state.version.put(0, v);
  };

  func setLastUpdated(state : State, t : Int) {
    state.lastUpdated.put(0, t);
  };

  func getVersion(state : State) : Nat {
    if (state.version.size() == 0) 0 else state.version.at(0)
  };

  func getLastUpdated(state : State) : Int {
    if (state.lastUpdated.size() == 0) 0 else state.lastUpdated.at(0)
  };

  // ── Seed Data ──────────────────────────────────────────────────────────────

  /// Complete workflow node definitions for all modules.
  func seedNodes() : [WorkflowNode] {
    let buf = List.empty<WorkflowNode>();

    // ── TimeTracking ──────────────────────────────────────────────────────
    buf.add({
        id               = "time_entry";
        module_          = "TimeTracking";
        name             = "Log Time";
        requiredInputs   = ["projectId", "activityType", "hours", "date", "notes"];
        dependentModels  = ["TimeEntry", "Project", "User"];
        preconditions    = ["User has active project assignments", "Date is within open billing period"];
        postconditions   = ["TimeEntry persisted with status=Draft", "Appears on timesheet", "Billable hours updated"];
        sideEffects      = ["UserMemory action pattern updated", "AuditLog entry written"];
        apiCalls         = ["createTimeEntry", "submitAndSyncTimeEntry", "caraCreateTimeEntry"];
        uiSurfaces       = ["TimeEntry grid", "Cara chat flow", "Weekly timesheet"];
        rolePermissions  = ["Staff", "ProjectManager", "Admin", "Principal"];
        expectedOutputs  = ["TimeEntry record with id, status=Draft"];
      });
    buf.add({
        id               = "time-entry-create";
        module_          = "TimeTracking";
        name             = "Create Time Entry";
        requiredInputs   = ["projectId", "hours", "date", "billable", "activityType", "notes"];
        dependentModels  = ["TimeEntry", "Project", "User"];
        preconditions    = ["User must be assigned to the project or be Admin/PM", "Date must be within open billing period"];
        postconditions   = ["TimeEntry record created with status=Draft", "Project actuals updated on read"];
        sideEffects      = ["UserMemory action pattern updated", "AuditLog entry written"];
        apiCalls         = ["caraCreateTimeEntry", "submitAndSyncTimeEntry", "createTimeEntry"];
        uiSurfaces       = ["TimeEntry grid", "Cara chat flow", "Weekly timesheet"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["TimeEntry record with id, status=Draft"];
      });
    buf.add({
        id               = "time-entry-submit-week";
        module_          = "TimeTracking";
        name             = "Submit Week Timesheet";
        requiredInputs   = ["userId", "weekNumber", "year"];
        dependentModels  = ["TimeEntry", "User"];
        preconditions    = ["At least one Draft entry exists for the week", "User owns the entries"];
        postconditions   = ["All Draft entries for the week set to status=Submitted", "PM notified"];
        sideEffects      = ["Email notification to PM/manager", "AuditLog entry written"];
        apiCalls         = ["updateTimeEntry", "getTimeEntriesByUser"];
        uiSurfaces       = ["TimeEntry grid submit button", "Cara weekly summary"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Updated TimeEntry records with status=Submitted"];
      });
    buf.add({
        id               = "time-entry-approve";
        module_          = "TimeTracking";
        name             = "Approve Time Entries";
        requiredInputs   = ["timeEntryIds", "approverId", "approverNote"];
        dependentModels  = ["TimeEntry", "Project", "User"];
        preconditions    = ["Caller has PM, Principal, or Admin role", "Entries must be in Submitted status"];
        postconditions   = ["TimeEntry status set to Approved", "Project actuals reflect approved hours", "Employee notified"];
        sideEffects      = ["Email notification to employee", "AuditLog entry written", "Project budget recalculation"];
        apiCalls         = ["updateTimeEntry"];
        uiSurfaces       = ["HR module approvals", "Project detail approvals", "Cara approval walkthrough"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Approved TimeEntry records", "Updated project actuals"];
      });

    // ── Expenses ──────────────────────────────────────────────────────────
    buf.add({
        id               = "expense_submit";
        module_          = "Expenses";
        name             = "Submit Expense";
        requiredInputs   = ["amount", "category", "description", "projectId", "receiptDate", "employeeEmail", "employeeName", "managerEmail", "managerName"];
        dependentModels  = ["Expense", "Project", "User"];
        preconditions    = ["Expense amount > 0", "Category is valid", "Employee is active"];
        postconditions   = ["Expense submitted with status=Submitted", "Routed to manager for approval"];
        sideEffects      = ["Email to manager", "UserMemory expense pattern updated", "AuditLog entry written"];
        apiCalls         = ["createExpense", "submitExpense", "caraCreateExpense", "caraSubmitExpense"];
        uiSurfaces       = ["Expenses module", "Cara expense guided flow"];
        rolePermissions  = ["Staff", "ProjectManager", "Admin"];
        expectedOutputs  = ["Expense record with status=Submitted"];
      });
    buf.add({
        id               = "expense_approve";
        module_          = "Expenses";
        name             = "Approve Expenses";
        requiredInputs   = ["expenseId", "approverId", "approverName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["Expense", "ExpenseApprovalStep", "User"];
        preconditions    = ["Caller has PM, Principal, Finance, or Admin role", "Expense status is Submitted or ManagerApproved"];
        postconditions   = ["Expense status updated", "Finance team or employee notified"];
        sideEffects      = ["Email notification", "AuditLog entry written"];
        apiCalls         = ["approveExpenseByManager", "rejectExpenseByManager", "recordExpenseByFinance", "listExpensesPendingApprovalForUser"];
        uiSurfaces       = ["Expenses module approvals", "Cara approval walkthrough"];
        rolePermissions  = ["ProjectManager", "Admin", "Principal", "Finance"];
        expectedOutputs  = ["Updated Expense record", "ExpenseApprovalStep record"];
      });
    buf.add({
        id               = "expense-submit";
        module_          = "Expenses";
        name             = "Submit Expense (legacy id)";
        requiredInputs   = ["description", "amount", "category", "date", "projectId", "receipt", "employeeEmail", "employeeName", "managerEmail", "managerName"];
        dependentModels  = ["Expense", "Project", "User"];
        preconditions    = ["Expense amount > 0", "Category is valid for the firm", "Employee is active"];
        postconditions   = ["Expense record created and submitted", "Manager receives approval request email"];
        sideEffects      = ["Email to manager", "UserMemory expense pattern updated", "AuditLog entry written"];
        apiCalls         = ["createExpense", "submitExpense", "caraCreateExpense", "caraSubmitExpense"];
        uiSurfaces       = ["Expenses module", "Cara expense guided flow"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal"];
        expectedOutputs  = ["Expense record with status=Submitted"];
      });
    buf.add({
        id               = "expense-approve-manager";
        module_          = "Expenses";
        name             = "Manager Approve Expense";
        requiredInputs   = ["expenseId", "approverId", "approverName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["Expense", "ExpenseApprovalStep", "User"];
        preconditions    = ["Expense status is Submitted", "Caller has PM, Principal, or Admin role"];
        postconditions   = ["Expense status set to ManagerApproved", "Finance team notified", "Employee notified"];
        sideEffects      = ["Email to employee", "AuditLog entry written"];
        apiCalls         = ["approveExpenseByManager"];
        uiSurfaces       = ["Expenses module approvals", "Cara approval walkthrough"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Expense with status=ManagerApproved", "ExpenseApprovalStep record"];
      });
    buf.add({
        id               = "expense-record-finance";
        module_          = "Expenses";
        name             = "Finance Record Expense";
        requiredInputs   = ["expenseId", "approverId", "approverName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["Expense", "ExpenseApprovalStep"];
        preconditions    = ["Expense status is ManagerApproved", "Caller has Admin role"];
        postconditions   = ["Expense status set to FinanceRecorded", "Employee notified of reimbursement"];
        sideEffects      = ["Email to employee", "AuditLog entry written", "Project expense actuals updated"];
        apiCalls         = ["recordExpenseByFinance"];
        uiSurfaces       = ["Finance module expense recording", "Cara finance guided flow"];
        rolePermissions  = ["Admin"];
        expectedOutputs  = ["Expense with status=FinanceRecorded"];
      });

    // ── PTO ───────────────────────────────────────────────────────────────
    buf.add({
        id               = "pto_request";
        module_          = "PTO";
        name             = "Request PTO";
        requiredInputs   = ["ptoType", "startDate", "endDate", "notes"];
        dependentModels  = ["PTORequest", "PTOBalance", "User"];
        preconditions    = ["Employee has sufficient PTO balance", "Dates do not conflict with existing approved PTO"];
        postconditions   = ["PTORequest created with status=Submitted", "Manager receives email notification"];
        sideEffects      = ["Email to manager", "UserMemory pattern updated", "AuditLog entry written"];
        apiCalls         = ["submitPTORequest", "caraSubmitPTO"];
        uiSurfaces       = ["PTO request form", "Cara PTO guided flow"];
        rolePermissions  = ["Staff", "ProjectManager", "Admin"];
        expectedOutputs  = ["PTORequest record with status=Submitted"];
      });
    buf.add({
        id               = "pto_approve";
        module_          = "PTO";
        name             = "Approve PTO Requests";
        requiredInputs   = ["requestId", "managerId", "managerName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["PTORequest", "PTOBalance", "ResourceAllocation"];
        preconditions    = ["Request status is Submitted", "Caller has PM, Principal, HR, or Admin role"];
        postconditions   = ["PTORequest status set to Approved", "PTOBalance deducted", "Employee notified"];
        sideEffects      = ["Email to employee", "ResourceAllocation capacity flag set", "AuditLog entry written"];
        apiCalls         = ["approvePTO", "caraApprovePTO", "approvePTOAndSync", "listPTOPendingApprovalForUser"];
        uiSurfaces       = ["HR module PTO approvals", "Cara approval walkthrough", "Project manager dashboard"];
        rolePermissions  = ["ProjectManager", "HR", "Admin", "Principal"];
        expectedOutputs  = ["PTORequest with status=Approved", "Updated PTOBalance"];
      });
    buf.add({
        id               = "pto-request-submit";
        module_          = "PTO";
        name             = "Submit PTO Request";
        requiredInputs   = ["employeeId", "employeeName", "ptoType", "startDate", "endDate", "days", "reason", "managerEmail", "managerName"];
        dependentModels  = ["PTORequest", "PTOBalance", "User"];
        preconditions    = ["Employee has sufficient PTO balance for the type", "Dates do not conflict with existing approved PTO"];
        postconditions   = ["PTORequest created with status=Submitted", "Manager receives email notification"];
        sideEffects      = ["Email to manager", "UserMemory pattern updated", "AuditLog entry written"];
        apiCalls         = ["submitPTORequest", "caraSubmitPTO"];
        uiSurfaces       = ["PTO request form", "Cara PTO guided flow"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal"];
        expectedOutputs  = ["PTORequest record with status=Submitted"];
      });
    buf.add({
        id               = "pto-request-approve";
        module_          = "PTO";
        name             = "Approve PTO Request";
        requiredInputs   = ["requestId", "managerId", "managerName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["PTORequest", "PTOBalance", "ResourceAllocation"];
        preconditions    = ["Request status is Submitted", "Caller has PM, Principal, HR, or Admin role"];
        postconditions   = ["PTORequest status set to Approved", "PTOBalance deducted", "Employee capacity blocked in ResourceMgmt", "Employee notified"];
        sideEffects      = ["Email to employee", "ResourceAllocation capacity flag set", "AuditLog entry written"];
        apiCalls         = ["approvePTO", "caraApprovePTO", "approvePTOAndSync"];
        uiSurfaces       = ["HR module PTO approvals", "Cara approval walkthrough", "Project manager dashboard"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["PTORequest with status=Approved", "Updated PTOBalance"];
      });
    buf.add({
        id               = "pto-request-reject";
        module_          = "PTO";
        name             = "Reject PTO Request";
        requiredInputs   = ["requestId", "managerId", "managerName", "notes", "employeeEmail", "employeeName"];
        dependentModels  = ["PTORequest", "User"];
        preconditions    = ["Request status is Submitted", "Caller has PM, Principal, or Admin role"];
        postconditions   = ["PTORequest status set to Rejected", "Employee notified with reason"];
        sideEffects      = ["Email to employee", "AuditLog entry written"];
        apiCalls         = ["rejectPTO"];
        uiSurfaces       = ["HR module PTO approvals", "Cara approval walkthrough"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["PTORequest with status=Rejected"];
      });

    // ── Projects ──────────────────────────────────────────────────────────
    buf.add({
        id               = "project_create";
        module_          = "Projects";
        name             = "Create Project";
        requiredInputs   = ["name", "clientName", "projectType", "budget", "startDate", "teamLead", "firmId"];
        dependentModels  = ["Project", "User", "ResourceAllocation"];
        preconditions    = ["Caller has PM, Principal, or Admin role", "Manager user exists in the firm"];
        postconditions   = ["Project record created", "Manager assigned", "Project visible in dashboards"];
        sideEffects      = ["AuditLog entry written", "EventLog entry written"];
        apiCalls         = ["createProject"];
        uiSurfaces       = ["Projects module create form", "Cara project creation flow"];
        rolePermissions  = ["Admin", "Principal", "ProjectManager"];
        expectedOutputs  = ["Project record with id and status"];
      });
    buf.add({
        id               = "project_edit";
        module_          = "Projects";
        name             = "Edit Project";
        requiredInputs   = ["projectId", "fieldToEdit", "newValue"];
        dependentModels  = ["Project"];
        preconditions    = ["Project exists", "Caller has PM, Principal, or Admin role", "Project is not archived"];
        postconditions   = ["Project record updated", "Dashboard actuals refreshed on next read"];
        sideEffects      = ["AuditLog entry written", "ConflictResolver version incremented"];
        apiCalls         = ["updateProject", "updateEntityVersion", "updateProjectVerified"];
        uiSurfaces       = ["Project detail edit form", "Cara project update flow"];
        rolePermissions  = ["Admin", "Principal", "ProjectManager"];
        expectedOutputs  = ["Updated Project record"];
      });
    buf.add({
        id               = "project_phase";
        module_          = "Projects";
        name             = "Manage Project Phase";
        requiredInputs   = ["projectId", "phaseName", "startDate", "endDate", "teamMembers"];
        dependentModels  = ["Project", "User", "ResourceAllocation"];
        preconditions    = ["Project exists", "Caller has PM, Principal, or Admin role"];
        postconditions   = ["Project phase added or updated"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["updateProject"];
        uiSurfaces       = ["Project detail phases panel", "Cara project phase flow"];
        rolePermissions  = ["Admin", "Principal", "ProjectManager"];
        expectedOutputs  = ["Updated Project record with phase data"];
      });
    buf.add({
        id               = "project-create";
        module_          = "Projects";
        name             = "Create Project (legacy id)";
        requiredInputs   = ["name", "clientName", "projectType", "budget", "startDate", "endDate", "managerId", "firmId", "status"];
        dependentModels  = ["Project", "User", "ResourceAllocation"];
        preconditions    = ["Caller has PM, Principal, or Admin role", "Manager user exists in the firm"];
        postconditions   = ["Project record created", "Manager assigned", "Project visible in dashboards"];
        sideEffects      = ["AuditLog entry written", "EventLog entry written"];
        apiCalls         = ["createProject"];
        uiSurfaces       = ["Projects module create form", "Cara project creation flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Project record with id and status"];
      });
    buf.add({
        id               = "project-update";
        module_          = "Projects";
        name             = "Update Project";
        requiredInputs   = ["projectId", "fields to update (name/status/budget/endDate/etc.)"];
        dependentModels  = ["Project"];
        preconditions    = ["Project exists", "Caller has PM, Principal, or Admin role", "Project is not archived"];
        postconditions   = ["Project record updated", "Dashboard actuals refreshed on next read"];
        sideEffects      = ["AuditLog entry written", "ConflictResolver version incremented"];
        apiCalls         = ["updateProject", "updateEntityVersion"];
        uiSurfaces       = ["Project detail edit form", "Cara project update flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Updated Project record"];
      });

    // ── ResourceMgmt ──────────────────────────────────────────────────────
    buf.add({
        id               = "resource_assign";
        module_          = "ResourceMgmt";
        name             = "Assign Resource";
        requiredInputs   = ["employeeId", "projectId", "allocationPercent", "startDate", "endDate"];
        dependentModels  = ["ResourceAllocation", "Project", "User"];
        preconditions    = ["User is active and belongs to the firm", "Project is active", "Allocation does not exceed user weekly capacity"];
        postconditions   = ["ResourceAllocation record created", "Project team roster updated", "User capacity marked"];
        sideEffects      = ["AuditLog entry written", "Project budget status recalculated"];
        apiCalls         = ["createAllocation", "validateAllocation", "assignResourceVerified"];
        uiSurfaces       = ["Resource Planning module", "Project detail team panel", "Cara resource assign flow"];
        rolePermissions  = ["Admin", "Principal", "ProjectManager"];
        expectedOutputs  = ["ResourceAllocation record with id"];
      });
    buf.add({
        id               = "resource-assign";
        module_          = "ResourceMgmt";
        name             = "Assign Resource to Project (legacy id)";
        requiredInputs   = ["userId", "projectId", "firmId", "allocatedHours", "weeklyCapHours", "role", "startDate", "notes"];
        dependentModels  = ["ResourceAllocation", "Project", "User"];
        preconditions    = ["User is active and belongs to the firm", "Project is active", "Allocation does not exceed user weekly capacity"];
        postconditions   = ["ResourceAllocation record created", "Project team roster updated", "User capacity marked"];
        sideEffects      = ["AuditLog entry written", "Project budget status recalculated"];
        apiCalls         = ["createAllocation", "validateAllocation"];
        uiSurfaces       = ["Resource Planning module", "Project detail team panel", "Cara resource assign flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["ResourceAllocation record with id"];
      });
    buf.add({
        id               = "resource-reassign";
        module_          = "ResourceMgmt";
        name             = "Reassign Resource";
        requiredInputs   = ["allocationId", "newUserId", "updatedFields"];
        dependentModels  = ["ResourceAllocation", "Project", "User"];
        preconditions    = ["Allocation exists", "New user is active and in the firm", "Caller has PM, Principal, or Admin role"];
        postconditions   = ["ResourceAllocation updated to new user", "Old user capacity freed", "New user capacity blocked"];
        sideEffects      = ["AuditLog entry written", "Email notification if configured"];
        apiCalls         = ["updateAllocation"];
        uiSurfaces       = ["Resource Planning module", "Cara resource reassign flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Updated ResourceAllocation record"];
      });

    // ── Scenarios ─────────────────────────────────────────────────────────
    buf.add({
        id               = "scenario_create";
        module_          = "Scenarios";
        name             = "Create Scenario";
        requiredInputs   = ["scenarioName", "scenarioType", "changeDescription"];
        dependentModels  = ["Scenario", "User", "Project"];
        preconditions    = ["Caller has PM, Principal, or Admin role", "Firm exists"];
        postconditions   = ["Scenario record created with status=Draft", "Analysis results generated"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["createScenario", "updateScenario", "createScenarioVerified"];
        uiSurfaces       = ["Scenario Builder module", "Cara scenario creation flow"];
        rolePermissions  = ["Admin", "Principal", "ProjectManager", "Staff"];
        expectedOutputs  = ["Scenario record with id and status=Draft", "Plain-language analysis summary"];
      });
    buf.add({
        id               = "scenario-create";
        module_          = "Scenarios";
        name             = "Create Scenario (legacy id)";
        requiredInputs   = ["name", "description", "firmId", "baselineDate", "createdBy"];
        dependentModels  = ["Scenario", "User", "Project"];
        preconditions    = ["Caller has PM, Principal, or Admin role", "Firm exists"];
        postconditions   = ["Scenario record created with status=Draft"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["createScenario"];
        uiSurfaces       = ["Scenario Builder module", "Cara scenario creation flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Scenario record with id and status=Draft"];
      });
    buf.add({
        id               = "scenario-analyze";
        module_          = "Scenarios";
        name             = "Analyze Scenario";
        requiredInputs   = ["scenarioId", "changes (JSON)", "modelingParameters"];
        dependentModels  = ["Scenario", "Project", "ResourceAllocation", "TimeEntry"];
        preconditions    = ["Scenario exists and status is Draft or Active", "Changes JSON is valid"];
        postconditions   = ["Scenario updated with results JSON and riskScore", "Analysis results visible in Scenario Planner"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["updateScenario", "getProjectSummary", "getDashboardKPIs"];
        uiSurfaces       = ["Scenario Builder results panel", "Cara scenario analysis flow"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["Scenario record with results and riskScore", "Plain-language analysis summary"];
      });
    buf.add({
        id               = "scenario-commit";
        module_          = "Scenarios";
        name             = "Commit Scenario to Plan";
        requiredInputs   = ["scenarioId", "commitNotes"];
        dependentModels  = ["Scenario", "Project", "ResourceAllocation"];
        preconditions    = ["Caller has Principal or Admin role", "Scenario has been analyzed (results exist)", "Scenario is not archived"];
        postconditions   = ["Scenario status set to Committed", "Underlying plan data updated per scenario changes"];
        sideEffects      = ["AuditLog entry written", "Snapshot created before commit for rollback"];
        apiCalls         = ["updateScenario", "createSnapshot"];
        uiSurfaces       = ["Scenario Planner commit panel", "Cara scenario commit flow"];
        rolePermissions  = ["Principal", "Admin"];
        expectedOutputs  = ["Scenario with status=Committed", "Snapshot for rollback"];
      });

    // ── HR ────────────────────────────────────────────────────────────────
    buf.add({
        id               = "employee_edit";
        module_          = "HR";
        name             = "Edit Employee";
        requiredInputs   = ["employeeId", "fieldToEdit", "newValue"];
        dependentModels  = ["User"];
        preconditions    = ["Employee exists", "Caller has Admin or HR role", "Fields are within role-allowed scope"];
        postconditions   = ["User record updated with new field values"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["updateUserFields", "updateEmployeeWithRoleCheck", "updateEmployeeVerified"];
        uiSurfaces       = ["HR module employee detail edit", "Cara employee update flow"];
        rolePermissions  = ["Admin", "HR"];
        expectedOutputs  = ["Updated User record"];
      });
    buf.add({
        id               = "employee_onboard";
        module_          = "HR";
        name             = "Onboard Employee";
        requiredInputs   = ["firstName", "lastName", "email", "role", "department", "startDate", "managerId", "ptoBalance"];
        dependentModels  = ["User", "PTOBalance"];
        preconditions    = ["Caller has Admin role", "Email is unique within the firm"];
        postconditions   = ["User record created", "PTOBalance initialized for the year", "Invite email sent if requested"];
        sideEffects      = ["Invite email optionally sent", "AuditLog entry written"];
        apiCalls         = ["createUser", "createInvite", "setPTOBalance"];
        uiSurfaces       = ["HR module add employee form", "Cara employee onboarding flow"];
        rolePermissions  = ["Admin", "HR"];
        expectedOutputs  = ["User record with id and role"];
      });
    buf.add({
        id               = "employee-create";
        module_          = "HR";
        name             = "Create Employee (legacy id)";
        requiredInputs   = ["firstName", "lastName", "email", "role", "department", "firmId", "startDate", "hourlyRate"];
        dependentModels  = ["User", "PTOBalance"];
        preconditions    = ["Caller has Admin role", "Email is unique within the firm"];
        postconditions   = ["User record created", "PTOBalance initialized for the year", "Invite email sent if requested"];
        sideEffects      = ["Invite email optionally sent", "AuditLog entry written"];
        apiCalls         = ["createUser", "createInvite", "setPTOBalance"];
        uiSurfaces       = ["HR module add employee form", "Cara employee onboarding flow"];
        rolePermissions  = ["Admin"];
        expectedOutputs  = ["User record with id and role"];
      });
    buf.add({
        id               = "employee-update";
        module_          = "HR";
        name             = "Update Employee Record";
        requiredInputs   = ["employeeId", "firmId", "fields to update", "requestingRole"];
        dependentModels  = ["User"];
        preconditions    = ["Employee exists and belongs to the firm", "Caller has Admin, Principal, HR, or PM role", "Fields are within role-allowed scope"];
        postconditions   = ["User record updated with new field values"];
        sideEffects      = ["AuditLog entry written"];
        apiCalls         = ["updateUserFields", "updateEmployeeWithRoleCheck"];
        uiSurfaces       = ["HR module employee detail edit", "Cara employee update flow"];
        rolePermissions  = ["Admin"];
        expectedOutputs  = ["Updated User record"];
      });
    buf.add({
        id               = "employee-archive";
        module_          = "HR";
        name             = "Archive Employee";
        requiredInputs   = ["employeeId", "firmId", "requestingRole"];
        dependentModels  = ["User", "ResourceAllocation"];
        preconditions    = ["Caller has Admin or Principal role", "Employee is not already archived"];
        postconditions   = ["User.isArchived=true, isActive=false", "Active allocations should be manually reviewed"];
        sideEffects      = ["AuditLog entry written", "Record preserved, never deleted"];
        apiCalls         = ["archiveEmployee"];
        uiSurfaces       = ["HR module employee detail", "Admin user management"];
        rolePermissions  = ["Admin", "Principal"];
        expectedOutputs  = ["#ok confirmation", "User record with isArchived=true"];
      });

    // ── Read-Only Displays ─────────────────────────────────────────────────
    buf.add({
        id               = "team_overview";
        module_          = "HR";
        name             = "Team Overview";
        requiredInputs   = ["firmId"];
        dependentModels  = ["User", "ResourceAllocation"];
        preconditions    = [];
        postconditions   = ["Team structure displayed — no writes performed"];
        sideEffects      = [];
        apiCalls         = ["listUsersByFirm", "listAllocationsByFirm"];
        uiSurfaces       = ["HR module team view", "Cara team overview response"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal", "Admin", "HR", "Finance"];
        expectedOutputs  = ["Team member list with roles, departments, project assignments, utilization"];
      });
    buf.add({
        id               = "firm_health";
        module_          = "Analytics";
        name             = "Firm Health Briefing";
        requiredInputs   = ["firmId"];
        dependentModels  = ["Project", "TimeEntry", "Expense", "PTORequest", "ResourceAllocation", "User"];
        preconditions    = ["Caller has Principal or Admin role"];
        postconditions   = ["Dashboard KPIs computed and returned — no writes performed"];
        sideEffects      = ["UserMemory lastViewedReports updated"];
        apiCalls         = ["getDashboardKPIs", "getBriefingData", "getProjectSummary", "listApprovedPTOByFirm"];
        uiSurfaces       = ["Principal dashboard", "Admin dashboard", "Cara post-login briefing"];
        rolePermissions  = ["Principal", "Admin"];
        expectedOutputs  = ["DashboardKPIs object", "Narrative health summary"];
      });
    buf.add({
        id               = "analytics_briefing";
        module_          = "Analytics";
        name             = "Analytics Briefing";
        requiredInputs   = ["firmId", "userId", "userRole"];
        dependentModels  = ["Project", "TimeEntry", "Expense", "PTORequest", "User"];
        preconditions    = [];
        postconditions   = ["Role-scoped analytics summary returned — no writes performed"];
        sideEffects      = [];
        apiCalls         = ["getDashboardKPIs", "getTimeEntriesByUser", "getPTOBalance", "listExpensesByEmployee"];
        uiSurfaces       = ["User dashboard", "Cara analytics response"];
        rolePermissions  = ["Staff", "ProjectManager", "Principal", "Admin", "HR", "Finance"];
        expectedOutputs  = ["Role-specific analytics: Staff=my hours/PTO/expenses; PM=project status/team; Principal/Admin=firm health"];
      });

    // ── Analytics (legacy ids) ─────────────────────────────────────────────
    buf.add({
        id               = "firm-health-brief";
        module_          = "Analytics";
        name             = "Firm Health Briefing (legacy id)";
        requiredInputs   = ["firmId", "userId", "role"];
        dependentModels  = ["Project", "TimeEntry", "Expense", "PTORequest", "ResourceAllocation", "User"];
        preconditions    = ["Caller has Principal or Admin role"];
        postconditions   = ["Dashboard KPIs computed and returned", "Cara briefing generated"];
        sideEffects      = ["UserMemory lastViewedReports updated"];
        apiCalls         = ["getDashboardKPIs", "getBriefingData", "getProjectSummary", "listApprovedPTOByFirm"];
        uiSurfaces       = ["Principal dashboard", "Admin dashboard", "Cara post-login briefing"];
        rolePermissions  = ["Principal", "Admin"];
        expectedOutputs  = ["DashboardKPIs object", "Narrative health summary"];
      });

    // ── Governance ─────────────────────────────────────────────────────────
    buf.add({
        id               = "pending-approvals-review";
        module_          = "Governance";
        name             = "Review Pending Approvals";
        requiredInputs   = ["firmId", "approverId", "approverRole"];
        dependentModels  = ["PTORequest", "Expense", "TimeEntry"];
        preconditions    = ["Caller has PM, Principal, or Admin role"];
        postconditions   = ["All pending items surfaced for review", "Each item can be approved/rejected inline"];
        sideEffects      = ["AuditLog entries per action taken"];
        apiCalls         = ["listPTOPendingApprovalForUser", "listExpensesPendingApprovalForUser", "getPendingApprovals", "approvePTO", "rejectPTO", "approveExpenseByManager", "rejectExpenseByManager"];
        uiSurfaces       = ["Manager dashboard approvals panel", "Cara approval walkthrough"];
        rolePermissions  = ["ProjectManager", "Principal", "Admin"];
        expectedOutputs  = ["List of pending items by type", "Per-item approve/reject/skip result"];
      });

    buf.toArray()
  };

  // ── Core API ───────────────────────────────────────────────────────────────

  /// Seed the complete workflow graph. Idempotent — re-running replaces existing nodes.
  public func initWorkflowGraph(state : State) {
    let now = Time.now();
    let nodes = seedNodes();
    for (node in nodes.vals()) {
      state.graph.add(node.id, node);
    };
    let v = getVersion(state);
    setVersion(state, v + 1);
    setLastUpdated(state, now);
  };

  /// Return the full workflow graph as a shared-type value.
  public func getWorkflowGraph(state : State) : WorkflowGraph {
    let nodesArr = List.empty<WorkflowNode>();
    for ((_, node) in state.graph.entries()) {
      nodesArr.add(node);
    };
    {
      version     = getVersion(state);
      lastUpdated = getLastUpdated(state);
      nodes       = nodesArr.toArray();
    }
  };

  /// Get a single workflow node by id.
  public func getWorkflowNode(state : State, id : Text) : ?WorkflowNode {
    state.graph.get(id)
  };

  /// Get all workflows for a specific module.
  public func getWorkflowsByModule(state : State, module_ : Text) : [WorkflowNode] {
    let result = List.empty<WorkflowNode>();
    for ((_, node) in state.graph.entries()) {
      if (node.module_ == module_) result.add(node);
    };
    result.toArray()
  };

  /// Get all workflows accessible to a specific role.
  public func getWorkflowsByRole(state : State, role : Text) : [WorkflowNode] {
    let result = List.empty<WorkflowNode>();
    for ((_, node) in state.graph.entries()) {
      let hasRole = node.rolePermissions.find(func(r : Text) : Bool { r == role });
      switch (hasRole) {
        case (?_) result.add(node);
        case null {};
      };
    };
    result.toArray()
  };

}
