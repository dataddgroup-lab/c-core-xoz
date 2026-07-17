import List "mo:core/List";
import Time "mo:core/Time";
import Nat  "mo:core/Nat";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type OnboardingTaskTemplate = {
    id              : Text;
    title           : Text;
    description     : Text;
    dueDaysFromStart : Nat;
    category        : Text; // "Documentation" | "Training" | "Setup" | "Introduction" | "Compliance"
  };

  public type OnboardingTemplate = {
    id            : Text;
    firmId        : Text;
    name          : Text;
    description   : Text;
    taskTemplates : [OnboardingTaskTemplate];
    createdBy     : Text;
    createdAt     : Int;
    isArchived    : Bool;
  };

  public type AssignedTask = {
    id             : Text;
    templateTaskId : Text;
    title          : Text;
    description    : Text;
    dueDate        : Text;   // ISO date string "YYYY-MM-DD"
    completedAt    : ?Int;
    completedBy    : ?Text;
    status         : Text;   // "pending" | "completed" | "overdue"
  };

  public type OnboardingAssignment = {
    id           : Text;
    firmId       : Text;
    templateId   : Text;
    employeeId   : Text;
    employeeName : Text;
    startDate    : Text;     // ISO date string "YYYY-MM-DD"
    assignedBy   : Text;
    assignedAt   : Int;
    status       : Text;     // "active" | "completed" | "cancelled"
    tasks        : [AssignedTask];
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    templates   : List.List<OnboardingTemplate>;
    assignments : List.List<OnboardingAssignment>;
    var nextTemplateId   : Nat;
    var nextAssignmentId : Nat;
  };

  public func initState() : State {
    {
      templates   = List.empty<OnboardingTemplate>();
      assignments = List.empty<OnboardingAssignment>();
      var nextTemplateId   = 1;
      var nextAssignmentId = 1;
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  /// Add N days (86400 seconds each) to a "YYYY-MM-DD" date string.
  /// Uses a simple day-offset approach without leapyear edge cases —
  /// good enough for onboarding task scheduling within a year window.
  func addDaysToDate(date : Text, days : Nat) : Text {
    // Parse date components
    let parts = date.split(#char '-');
    let arr = parts.toArray();
    if (arr.size() != 3) { return date };
    let y = switch (Nat.fromText(arr[0])) { case (?v) v; case null 2024 };
    let m = switch (Nat.fromText(arr[1])) { case (?v) v; case null 1 };
    let d = switch (Nat.fromText(arr[2])) { case (?v) v; case null 1 };
    // Days per month (non-leap year; close enough for onboarding offsets)
    let dpm : [Nat] = [31,28,31,30,31,30,31,31,30,31,30,31];
    var year = y;
    var month = m;
    var day = d + days;
    // Carry over days into months
    var done = false;
    while (not done) {
      let maxDay = if (month >= 1 and month <= 12) dpm[month - 1] else 30;
      if (day > maxDay) {
        day -= maxDay;
        month += 1;
        if (month > 12) { month := 1; year += 1 };
      } else {
        done := true;
      };
    };
    let pad2 = func(n : Nat) : Text {
      if (n < 10) { "0" # n.toText() } else { n.toText() }
    };
    year.toText() # "-" # pad2(month) # "-" # pad2(day)
  };

  // ── Template Functions ─────────────────────────────────────────────────

  public func createTemplate(
    state       : State,
    firmId      : Text,
    name        : Text,
    description : Text,
    tasks       : [OnboardingTaskTemplate],
    createdBy   : Text,
  ) : { #ok : OnboardingTemplate; #err : Text } {
    let id = Time.now().toText() # "-tmpl-" # state.nextTemplateId.toText();
    state.nextTemplateId += 1;
    let tmpl : OnboardingTemplate = {
      id;
      firmId;
      name;
      description;
      taskTemplates = tasks;
      createdBy;
      createdAt  = Time.now();
      isArchived = false;
    };
    state.templates.add(tmpl);
    #ok(tmpl)
  };

  public func updateTemplate(
    state       : State,
    id          : Text,
    name        : Text,
    description : Text,
    tasks       : [OnboardingTaskTemplate],
    _updatedBy  : Text,
  ) : { #ok : OnboardingTemplate; #err : Text } {
    switch (state.templates.find(func(t : OnboardingTemplate) : Bool { t.id == id and not t.isArchived })) {
      case null { #err("Onboarding template not found: " # id) };
      case (?existing) {
        let updated : OnboardingTemplate = { existing with name; description; taskTemplates = tasks };
        state.templates.mapInPlace(func(t : OnboardingTemplate) : OnboardingTemplate {
          if (t.id == id) { updated } else { t }
        });
        #ok(updated)
      };
    }
  };

  public func archiveTemplate(
    state          : State,
    id             : Text,
    requestingRole : Text,
  ) : { #ok; #err : Text } {
    let allowed = requestingRole == "admin"   or requestingRole == "Admin"
               or requestingRole == "principal" or requestingRole == "Principal"
               or requestingRole == "hr"       or requestingRole == "HR";
    if (not allowed) {
      return #err("Permission denied: only admin, principal, or HR may archive onboarding templates")
    };
    switch (state.templates.find(func(t : OnboardingTemplate) : Bool { t.id == id })) {
      case null { #err("Onboarding template not found: " # id) };
      case (?existing) {
        state.templates.mapInPlace(func(t : OnboardingTemplate) : OnboardingTemplate {
          if (t.id == id) { { existing with isArchived = true } } else { t }
        });
        #ok
      };
    }
  };

  public func listTemplates(
    state  : State,
    firmId : Text,
  ) : [OnboardingTemplate] {
    state.templates.filter(func(t : OnboardingTemplate) : Bool {
      t.firmId == firmId and not t.isArchived
    }).toArray()
  };

  // ── Assignment Functions ───────────────────────────────────────────────

  public func assignTemplate(
    state        : State,
    firmId       : Text,
    templateId   : Text,
    employeeId   : Text,
    employeeName : Text,
    startDate    : Text,
    assignedBy   : Text,
  ) : { #ok : OnboardingAssignment; #err : Text } {
    switch (state.templates.find(func(t : OnboardingTemplate) : Bool { t.id == templateId and not t.isArchived })) {
      case null { #err("Onboarding template not found: " # templateId) };
      case (?tmpl) {
        let assignId = Time.now().toText() # "-assign-" # state.nextAssignmentId.toText();
        state.nextAssignmentId += 1;
        // Build assigned tasks from task templates
        let tasks : [AssignedTask] = tmpl.taskTemplates.map<OnboardingTaskTemplate, AssignedTask>(func(tt) {
          {
            id             = assignId # "-task-" # tt.id;
            templateTaskId = tt.id;
            title          = tt.title;
            description    = tt.description;
            dueDate        = addDaysToDate(startDate, tt.dueDaysFromStart);
            completedAt    = null;
            completedBy    = null;
            status         = "pending";
          }
        });
        let assignment : OnboardingAssignment = {
          id           = assignId;
          firmId;
          templateId;
          employeeId;
          employeeName;
          startDate;
          assignedBy;
          assignedAt   = Time.now();
          status       = "active";
          tasks;
        };
        state.assignments.add(assignment);
        #ok(assignment)
      };
    }
  };

  public func listAssignmentsByEmployee(
    state      : State,
    employeeId : Text,
  ) : [OnboardingAssignment] {
    state.assignments.filter(func(a : OnboardingAssignment) : Bool {
      a.employeeId == employeeId
    }).toArray()
  };

  public func listAssignmentsByFirm(
    state  : State,
    firmId : Text,
  ) : [OnboardingAssignment] {
    state.assignments.filter(func(a : OnboardingAssignment) : Bool {
      a.firmId == firmId
    }).toArray()
  };

  public func completeTask(
    state          : State,
    assignmentId   : Text,
    taskId         : Text,
    completedBy    : Text,
    _requestingRole : Text,
  ) : { #ok : OnboardingAssignment; #err : Text } {
    switch (state.assignments.find(func(a : OnboardingAssignment) : Bool { a.id == assignmentId })) {
      case null { #err("Onboarding assignment not found: " # assignmentId) };
      case (?existing) {
        let now = Time.now();
        // Update the specific task
        let updatedTasks : [AssignedTask] = existing.tasks.map<AssignedTask, AssignedTask>(func(t) {
          if (t.id == taskId) {
            { t with status = "completed"; completedAt = ?now; completedBy = ?completedBy }
          } else { t }
        });
        // Determine overall assignment status
        let allDone = updatedTasks.all(func(t : AssignedTask) : Bool { t.status == "completed" });
        let newStatus = if (allDone) "completed" else existing.status;
        let updated : OnboardingAssignment = { existing with tasks = updatedTasks; status = newStatus };
        state.assignments.mapInPlace(func(a : OnboardingAssignment) : OnboardingAssignment {
          if (a.id == assignmentId) { updated } else { a }
        });
        #ok(updated)
      };
    }
  };

}
