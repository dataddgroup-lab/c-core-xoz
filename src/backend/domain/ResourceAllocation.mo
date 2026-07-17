import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Float "mo:core/Float";
import Nat "mo:core/Nat";
import Time "mo:core/Time";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type ResourceAllocation = {
    id             : Text;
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
    createdAt      : Int;
    updatedAt      : Int;
    isArchived     : Bool;
  };

  public type AllocationSummary = {
    userId         : Text;
    projectId      : Text;
    allocatedHours : Float;
    loggedHours    : Float;
    remainingHours : Float;
    utilizationPct : Float;
    weeklyCapHours : Float;
  };

  public type ProjectBudgetStatus = {
    projectId               : Text;
    contractHours           : Float;
    totalAllocatedHours     : Float;
    totalLoggedHours        : Float;
    remainingContractHours  : Float;
    remainingAllocatedHours : Float;
    utilizationPct          : Float;
    runwayDays              : Float;
    budgetHealthStatus      : Text; // "healthy" | "at_risk" | "over_budget"
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    allocations : Map.Map<Text, ResourceAllocation>;
    counter     : List.List<Nat>;
  };

  // ── Seed Data ──────────────────────────────────────────────────────────

  public func initState() : State {
    let s : State = {
      allocations = Map.empty<Text, ResourceAllocation>();
      counter     = List.singleton<Nat>(5);
    };
    let now = Time.now();

    // City Hall Renovation (proj-1): contract hours 500
    // staff-1: 150h allocated — ~27% utilisation (healthy)
    s.allocations.add("alloc-1", {
      id             = "alloc-1";
      firmId         = "firm-1";
      projectId      = "proj-1";
      userId         = "user-staff-1";
      allocatedHours = 150.0;
      weeklyCapHours = 20.0;
      role           = "Architectural Designer";
      notes          = "Responsible for design drawings and on-site coordination.";
      startDate      = 1737676800000000000;
      endDate        = null;
      createdBy      = "user-admin-1";
      createdAt      = now;
      updatedAt      = now;
      isArchived     = false;
    });
    // pm-1: 100h allocated — 85% utilisation (at risk, approaching limit)
    s.allocations.add("alloc-2", {
      id             = "alloc-2";
      firmId         = "firm-1";
      projectId      = "proj-1";
      userId         = "user-pm-1";
      allocatedHours = 100.0;
      weeklyCapHours = 15.0;
      role           = "Project Manager";
      notes          = "Oversees schedule, client communications, and team coordination.";
      startDate      = 1737676800000000000;
      endDate        = null;
      createdBy      = "user-admin-1";
      createdAt      = now;
      updatedAt      = now;
      isArchived     = false;
    });

    // Riverside Office Complex (proj-2): contract hours 200
    // staff-1: 80h allocated — demo seed has 84h logged → 105% (tests over-budget enforcement)
    s.allocations.add("alloc-3", {
      id             = "alloc-3";
      firmId         = "firm-1";
      projectId      = "proj-2";
      userId         = "user-staff-1";
      allocatedHours = 80.0;
      weeklyCapHours = 10.0;
      role           = "Interior Designer";
      notes          = "Space planning and FF&E specifications.";
      startDate      = 1740700800000000000;
      endDate        = null;
      createdBy      = "user-admin-1";
      createdAt      = now;
      updatedAt      = now;
      isArchived     = false;
    });

    // Downtown Café Interior (proj-3): completed — staff-1 at 50% utilisation
    s.allocations.add("alloc-4", {
      id             = "alloc-4";
      firmId         = "firm-1";
      projectId      = "proj-3";
      userId         = "user-staff-1";
      allocatedHours = 60.0;
      weeklyCapHours = 12.0;
      role           = "Junior Designer";
      notes          = "Material selections and contractor coordination.";
      startDate      = 1725148800000000000;
      endDate        = ?1740700800000000000;
      createdBy      = "user-admin-1";
      createdAt      = now;
      updatedAt      = now;
      isArchived     = false;
    });

    s
  };

  // ── Private helpers ────────────────────────────────────────────────────

  func nextId(state : State) : Text {
    let n = switch (state.counter.first()) {
      case (?v) v;
      case null 100;
    };
    state.counter.mapInPlace(func(_v : Nat) : Nat { n + 1 });
    "alloc-" # n.toText()
  };

  func safeDiv(a : Float, b : Float) : Float {
    if (b == 0.0) 0.0 else a / b
  };

  func budgetHealth(utilPct : Float) : Text {
    if (utilPct > 100.0) "over_budget"
    else if (utilPct > 85.0) "at_risk"
    else "healthy"
  };

  func findAlloc(state : State, userId : Text, projectId : Text) : ?ResourceAllocation {
    var found : ?ResourceAllocation = null;
    for ((_, a) in state.allocations.entries()) {
      if (a.userId == userId and a.projectId == projectId) {
        found := ?a;
      };
    };
    found
  };

  // ── CRUD ───────────────────────────────────────────────────────────────

  public func create(
    state : State,
    req   : {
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
    },
  ) : { #ok : ResourceAllocation; #err : Text } {
    if (req.allocatedHours <= 0.0) {
      return #err("allocatedHours must be positive");
    };
    if (req.weeklyCapHours <= 0.0) {
      return #err("weeklyCapHours must be positive");
    };
    let id  = nextId(state);
    let now = Time.now();
    let alloc : ResourceAllocation = {
      id             = id;
      firmId         = req.firmId;
      projectId      = req.projectId;
      userId         = req.userId;
      allocatedHours = req.allocatedHours;
      weeklyCapHours = req.weeklyCapHours;
      role           = req.role;
      notes          = req.notes;
      startDate      = req.startDate;
      endDate        = req.endDate;
      createdBy      = req.createdBy;
      createdAt      = now;
      updatedAt      = now;
      isArchived     = false;
    };
    state.allocations.add(id, alloc);
    #ok(alloc)
  };

  public func update(
    state   : State,
    id      : Text,
    updates : {
      allocatedHours : ?Float;
      weeklyCapHours : ?Float;
      role           : ?Text;
      notes          : ?Text;
      endDate        : ?(?Int);
    },
  ) : { #ok : ResourceAllocation; #err : Text } {
    switch (state.allocations.get(id)) {
      case null { #err("Allocation not found: " # id) };
      case (?existing) {
        let updated : ResourceAllocation = {
          existing with
          allocatedHours = switch (updates.allocatedHours) { case (?h) h; case null existing.allocatedHours };
          weeklyCapHours = switch (updates.weeklyCapHours) { case (?h) h; case null existing.weeklyCapHours };
          role           = switch (updates.role)           { case (?r) r; case null existing.role };
          notes          = switch (updates.notes)          { case (?n) n; case null existing.notes };
          endDate        = switch (updates.endDate)        { case (?e) e; case null existing.endDate };
          updatedAt      = Time.now();
        };
        state.allocations.add(id, updated);
        #ok(updated)
      };
    }
  };

  /// Archive an allocation — sets isArchived = true. Records are never deleted.
  public func delete(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.allocations.get(id)) {
      case null { #err("Allocation not found: " # id) };
      case (?existing) {
        state.allocations.add(id, { existing with isArchived = true });
        #ok
      };
    }
  };

  public func get(state : State, id : Text) : ?ResourceAllocation {
    state.allocations.get(id)
  };

  public func listByProject(state : State, projectId : Text) : [ResourceAllocation] {
    let result = List.empty<ResourceAllocation>();
    for ((_, a) in state.allocations.entries()) {
      if (a.projectId == projectId and not a.isArchived) { result.add(a) };
    };
    result.toArray()
  };

  public func listByUser(state : State, userId : Text) : [ResourceAllocation] {
    let result = List.empty<ResourceAllocation>();
    for ((_, a) in state.allocations.entries()) {
      if (a.userId == userId and not a.isArchived) { result.add(a) };
    };
    result.toArray()
  };

  public func listByFirm(state : State, firmId : Text) : [ResourceAllocation] {
    let result = List.empty<ResourceAllocation>();
    for ((_, a) in state.allocations.entries()) {
      if (a.firmId == firmId and not a.isArchived) { result.add(a) };
    };
    result.toArray()
  };

  // ── Analytics ──────────────────────────────────────────────────────────

  public func getAllocationSummary(
    state       : State,
    userId      : Text,
    projectId   : Text,
    loggedHours : Float,
  ) : AllocationSummary {
    let (allocatedHours, weeklyCapHours) = switch (findAlloc(state, userId, projectId)) {
      case (?a) (a.allocatedHours, a.weeklyCapHours);
      case null (0.0, 40.0);
    };
    let remaining      = allocatedHours - loggedHours;
    let utilizationPct = safeDiv(loggedHours * 100.0, allocatedHours);
    { userId; projectId; allocatedHours; loggedHours; remainingHours = remaining; utilizationPct; weeklyCapHours }
  };

  public func getProjectBudgetStatus(
    state             : State,
    projectId         : Text,
    contractHours     : Float,
    weeklyLoggedHours : Float,
  ) : ProjectBudgetStatus {
    var totalAllocated : Float = 0.0;
    for ((_, a) in state.allocations.entries()) {
      if (a.projectId == projectId) {
        totalAllocated := totalAllocated + a.allocatedHours;
      };
    };
    let remainingContract  = contractHours - totalAllocated;
    let remainingAllocated = totalAllocated - weeklyLoggedHours;
    let utilizationPct     = safeDiv(weeklyLoggedHours * 100.0, contractHours);
    // Runway in days based on daily burn (avg 8h/day)
    let dailyBurn  = weeklyLoggedHours / 5.0;
    let runwayDays = if (dailyBurn <= 0.0) 0.0 else safeDiv(remainingAllocated, dailyBurn);
    {
      projectId;
      contractHours;
      totalAllocatedHours     = totalAllocated;
      totalLoggedHours        = weeklyLoggedHours;
      remainingContractHours  = remainingContract;
      remainingAllocatedHours = remainingAllocated;
      utilizationPct;
      runwayDays;
      budgetHealthStatus      = budgetHealth(utilizationPct);
    }
  };

  // ── Validation ─────────────────────────────────────────────────────────

  public func validate(
    state           : State,
    userId          : Text,
    projectId       : Text,
    _firmId         : Text,
    requestedHours  : Float,
    existingAllocId : ?Text,
  ) : { #ok; #err : Text } {
    if (requestedHours <= 0.0) {
      return #err("Requested hours must be positive");
    };
    // Sum existing allocations for this user+project, excluding record being updated
    var existingHours : Float = 0.0;
    for ((_, a) in state.allocations.entries()) {
      if (a.userId == userId and a.projectId == projectId) {
        let isUpdating = switch (existingAllocId) {
          case (?eid) eid == a.id;
          case null false;
        };
        if (not isUpdating) {
          existingHours := existingHours + a.allocatedHours;
        };
      };
    };
    // Hard cap: 800h per user per project (full-time annual equivalent)
    let totalIfAdded = existingHours + requestedHours;
    if (totalIfAdded > 800.0) {
      return #err(
        "Total allocation for user " # userId # " on project " # projectId #
        " would exceed 800h annual cap. Current: " # existingHours.toText() #
        "h, Requested: " # requestedHours.toText() # "h."
      );
    };
    #ok
  };

  // ── Grouped listing ────────────────────────────────────────────────────

  public func listProjectAllocations(state : State, firmId : Text) : [(Text, [ResourceAllocation])] {
    // Collect unique project IDs for this firm (non-archived allocations only)
    let projectIds = List.empty<Text>();
    for ((_, a) in state.allocations.entries()) {
      if (a.firmId == firmId and not a.isArchived) {
        if (not projectIds.any(func (pid : Text) : Bool { pid == a.projectId })) {
          projectIds.add(a.projectId);
        };
      };
    };
    // Build grouped pairs
    let result = List.empty<(Text, [ResourceAllocation])>();
    for (pid in projectIds.values()) {
      let group = List.empty<ResourceAllocation>();
      for ((_, a) in state.allocations.entries()) {
        if (a.firmId == firmId and a.projectId == pid and not a.isArchived) {
          group.add(a);
        };
      };
      result.add((pid, group.toArray()));
    };
    result.toArray()
  };

}
