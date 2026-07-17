import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Float "mo:core/Float";
import Time "mo:core/Time";

module {

  public type TimeEntry = {
    id          : Text;
    userId      : Text;
    projectId   : Text;
    date        : Text; // ISO "YYYY-MM-DD"
    hours       : Float;
    description : Text;
    billable    : Bool;
    status      : Text; // "draft" | "submitted" | "approved" | "rejected"
    firmId      : Text;
    createdAt   : Int;
    isArchived  : Bool;
  };

  /// Live aggregated actuals for a project — computed from approved entries.
  public type ProjectActuals = {
    projectId        : Text;
    totalHours       : Float;
    billableHours    : Float;
    nonBillableHours : Float;
  };

  public type State = {
    entries : Map.Map<Text, TimeEntry>;
  };

  public func initState() : State {
    let s : State = { entries = Map.empty<Text, TimeEntry>() };
    let now = Time.now();
    s.entries.add("te-1", {
      id          = "te-1";
      userId      = "user-staff-1";
      projectId   = "proj-1";
      date        = "2026-04-07";
      hours       = 8.0;
      description = "Site inspection and measurements";
      billable    = true;
      status      = "approved";
      firmId      = "firm-1";
      createdAt   = now;
      isArchived  = false;
    });
    s.entries.add("te-2", {
      id          = "te-2";
      userId      = "user-staff-1";
      projectId   = "proj-1";
      date        = "2026-04-08";
      hours       = 6.5;
      description = "Design schematic draft";
      billable    = true;
      status      = "submitted";
      firmId      = "firm-1";
      createdAt   = now;
      isArchived  = false;
    });
    s.entries.add("te-3", {
      id          = "te-3";
      userId      = "user-pm-1";
      projectId   = "proj-2";
      date        = "2026-04-07";
      hours       = 4.0;
      description = "Client kickoff meeting";
      billable    = true;
      status      = "approved";
      firmId      = "firm-1";
      createdAt   = now;
      isArchived  = false;
    });
    s.entries.add("te-4", {
      id          = "te-4";
      userId      = "user-pm-1";
      projectId   = "proj-2";
      date        = "2026-04-09";
      hours       = 3.5;
      description = "Internal project planning";
      billable    = false;
      status      = "draft";
      firmId      = "firm-1";
      createdAt   = now;
      isArchived  = false;
    });
    s.entries.add("te-5", {
      id          = "te-5";
      userId      = "user-staff-1";
      projectId   = "proj-3";
      date        = "2026-02-20";
      hours       = 7.0;
      description = "Final walk-through and punch list";
      billable    = true;
      status      = "approved";
      firmId      = "firm-1";
      createdAt   = now;
      isArchived  = false;
    });
    s
  };

  public func create(state : State, entry : TimeEntry) : { #ok : TimeEntry; #err : Text } {
    switch (state.entries.get(entry.id)) {
      case (?_) { #err("TimeEntry with id " # entry.id # " already exists") };
      case null {
        let e : TimeEntry = { entry with isArchived = false };
        state.entries.add(e.id, e);
        #ok(e)
      };
    }
  };

  public func get(state : State, id : Text) : ?TimeEntry {
    state.entries.get(id)
  };

  public func list(state : State) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (not e.isArchived) { result.add(e) };
    };
    result.toArray()
  };

  public func listByProject(state : State, projectId : Text) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.projectId == projectId and not e.isArchived) { result.add(e) };
    };
    result.toArray()
  };

  public func listByUser(state : State, userId : Text) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.userId == userId and not e.isArchived) { result.add(e) };
    };
    result.toArray()
  };

  public func listByFirm(state : State, firmId : Text) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.firmId == firmId and not e.isArchived) { result.add(e) };
    };
    result.toArray()
  };

  public func update(state : State, entry : TimeEntry) : { #ok : TimeEntry; #err : Text } {
    switch (state.entries.get(entry.id)) {
      case null { #err("TimeEntry not found: " # entry.id) };
      case (?_) {
        state.entries.add(entry.id, entry);
        #ok(entry)
      };
    }
  };

  /// Archive a time entry — sets isArchived = true. Records are never deleted.
  public func delete(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.entries.get(id)) {
      case null { #err("TimeEntry not found: " # id) };
      case (?existing) {
        state.entries.add(id, { existing with isArchived = true });
        #ok
      };
    }
  };

  /// Compute live project actuals from all approved time entries for a project.
  /// Called after any time entry create/update to keep actuals fresh.
  public func getProjectActuals(state : State, projectId : Text) : ProjectActuals {
    var totalHours : Float = 0.0;
    var billableHours : Float = 0.0;
    var nonBillableHours : Float = 0.0;
    for ((_, e) in state.entries.entries()) {
      if (e.projectId == projectId and e.status == "approved" and not e.isArchived) {
        totalHours := totalHours + e.hours;
        if (e.billable) {
          billableHours := billableHours + e.hours;
        } else {
          nonBillableHours := nonBillableHours + e.hours;
        };
      };
    };
    { projectId; totalHours; billableHours; nonBillableHours }
  };

  /// Get total approved hours for a project (used by budget utilisation calculations).
  public func getTotalApprovedHours(state : State, projectId : Text) : Float {
    var total : Float = 0.0;
    for ((_, e) in state.entries.entries()) {
      if (e.projectId == projectId and not e.isArchived and (e.status == "approved" or e.status == "submitted")) {
        total := total + e.hours;
      };
    };
    total
  };

  /// Get all time entries for a firm within a date range (for dashboard KPI).
  public func listByFirmDateRange(state : State, firmId : Text, startDate : Text, endDate : Text) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.firmId == firmId and not e.isArchived and e.date >= startDate and e.date <= endDate) {
        result.add(e);
      };
    };
    result.toArray()
  };

  /// List time entries for a user that are in draft status (for Cara nudge: unsubmitted time).
  public func listDraftByUser(state : State, userId : Text) : [TimeEntry] {
    let result = List.empty<TimeEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.userId == userId and e.status == "draft" and not e.isArchived) { result.add(e) };
    };
    result.toArray()
  };

}
