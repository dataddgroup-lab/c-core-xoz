import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Float "mo:core/Float";
import Time "mo:core/Time";

module {

  public type Project = {
    id            : Text;
    name          : Text;
    clientName    : Text;
    status        : Text; // "active" | "inactive" | "completed" | "on_hold"
    budget        : Float;
    contractHours : Float; // total contracted hours for the project
    startDate     : Text;
    endDate       : Text;
    firmId        : Text;
    managerId     : Text;
    projectType   : ?Text; // e.g. "Time & Materials", "Fixed Fee", etc.
    createdAt     : Int;
    isArchived    : Bool;
  };

  /// Live project summary — joins time entries + allocations + expenses.
  /// Returned values are computed by main.mo using data from multiple domain modules.
  public type ProjectSummary = {
    projectId          : Text;
    projectName        : Text;
    budget             : Float;
    contractHours      : Float;
    totalLoggedHours   : Float;
    billableHours      : Float;
    totalExpenses      : Float;
    allocatedHours     : Float;
    budgetUtilization  : Float;  // percentage 0–100+
    hoursUtilization   : Float;  // percentage 0–100+
    budgetHealthStatus : Text;   // "healthy" | "at_risk" | "over_budget"
  };

  public type State = {
    projects : Map.Map<Text, Project>;
  };

  public func initState() : State {
    let s : State = { projects = Map.empty<Text, Project>() };
    let now = Time.now();
    s.projects.add("proj-1", {
      id            = "proj-1";
      name          = "City Hall Renovation";
      clientName    = "City of Springfield";
      status        = "active";
      budget        = 450000.0;
      contractHours = 500.0;
      startDate     = "2026-01-15";
      endDate       = "2026-12-31";
      firmId        = "firm-1";
      managerId     = "user-pm-1";
      projectType   = ?"Time & Materials";
      createdAt     = now;
      isArchived    = false;
    });
    s.projects.add("proj-2", {
      id            = "proj-2";
      name          = "Riverside Office Complex";
      clientName    = "Riverside Holdings LLC";
      status        = "active";
      budget        = 1200000.0;
      contractHours = 1200.0;
      startDate     = "2026-03-01";
      endDate       = "2027-06-30";
      firmId        = "firm-1";
      managerId     = "user-pm-1";
      projectType   = ?"Fixed Fee";
      createdAt     = now;
      isArchived    = false;
    });
    s.projects.add("proj-3", {
      id            = "proj-3";
      name          = "Downtown Café Interior";
      clientName    = "Brew & Bites Inc.";
      status        = "completed";
      budget        = 85000.0;
      contractHours = 120.0;
      startDate     = "2025-09-01";
      endDate       = "2026-02-28";
      firmId        = "firm-1";
      managerId     = "user-pm-1";
      projectType   = ?"Fixed Fee";
      createdAt     = now;
      isArchived    = false;
    });
    s
  };

  public func create(state : State, project : Project) : { #ok : Project; #err : Text } {
    switch (state.projects.get(project.id)) {
      case (?_) { #err("Project with id " # project.id # " already exists") };
      case null {
        let p : Project = { project with isArchived = false };
        state.projects.add(p.id, p);
        #ok(p)
      };
    }
  };

  public func get(state : State, id : Text) : ?Project {
    state.projects.get(id)
  };

  public func list(state : State) : [Project] {
    let result = List.empty<Project>();
    for ((_, p) in state.projects.entries()) {
      if (not p.isArchived) { result.add(p) };
    };
    result.toArray()
  };

  public func listByFirm(state : State, firmId : Text) : [Project] {
    let result = List.empty<Project>();
    for ((_, p) in state.projects.entries()) {
      if (p.firmId == firmId and not p.isArchived) { result.add(p) };
    };
    result.toArray()
  };

  public func listByManager(state : State, managerId : Text) : [Project] {
    let result = List.empty<Project>();
    for ((_, p) in state.projects.entries()) {
      if (p.managerId == managerId and not p.isArchived) { result.add(p) };
    };
    result.toArray()
  };

  public func update(state : State, project : Project) : { #ok : Project; #err : Text } {
    switch (state.projects.get(project.id)) {
      case null { #err("Project not found: " # project.id) };
      case (?_) {
        state.projects.add(project.id, project);
        #ok(project)
      };
    }
  };

  /// Archive a project — sets isArchived = true. Records are never deleted.
  public func delete(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.projects.get(id)) {
      case null { #err("Project not found: " # id) };
      case (?existing) {
        state.projects.add(id, { existing with isArchived = true });
        #ok
      };
    }
  };

  /// Returns the industry-neutral default project type names for new firm setup dropdowns.
  public func listDefaultProjectTypes() : [Text] {
    [
      "Fixed Fee",
      "Time & Materials",
      "Retainer",
      "Milestone-Based",
      "Cost-Plus",
      "Not-to-Exceed",
      "Internal",
      "Pro Bono",
    ]
  };

  // ── Analytics helpers ─────────────────────────────────────────────────

  func safeDiv(a : Float, b : Float) : Float {
    if (b == 0.0) 0.0 else a / b
  };

  func budgetHealth(utilPct : Float) : Text {
    if (utilPct > 100.0) "over_budget"
    else if (utilPct > 85.0) "at_risk"
    else "healthy"
  };

  /// Build a ProjectSummary given pre-computed actuals.
  /// All numeric actuals are passed in from main.mo which queries the relevant domain modules.
  public func buildSummary(
    project          : Project,
    totalLoggedHours : Float,
    billableHours    : Float,
    totalExpenses    : Float,
    allocatedHours   : Float,
  ) : ProjectSummary {
    let hoursUtil  = safeDiv(totalLoggedHours * 100.0, project.contractHours);
    // Budget utilisation: estimate cost = loggedHours * average rate ($150/h default)
    // For a real implementation the caller would supply actual cost
    let estimatedCost = totalLoggedHours * 150.0 + totalExpenses;
    let budgetUtil = safeDiv(estimatedCost * 100.0, project.budget);
    {
      projectId          = project.id;
      projectName        = project.name;
      budget             = project.budget;
      contractHours      = project.contractHours;
      totalLoggedHours;
      billableHours;
      totalExpenses;
      allocatedHours;
      budgetUtilization  = budgetUtil;
      hoursUtilization   = hoursUtil;
      budgetHealthStatus = budgetHealth(budgetUtil);
    }
  };

}
