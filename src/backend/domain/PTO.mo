import List "mo:core/List";
import Time "mo:core/Time";
import Nat "mo:core/Nat";
import Float "mo:core/Float";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type PTOType = {
    #Vacation;
    #SickLeave;
    #PersonalDay;
    #Bereavement;
    #JuryDuty;
    #ParentalLeave;
    #Sabbatical;
    #UnpaidLeave;
    #Other;
  };

  public type PTOStatus = {
    #Submitted;
    #Approved;
    #Rejected;
  };

  public type PTORequest = {
    id           : Text;
    firmId       : Text;
    employeeId   : Text;
    employeeName : Text;
    startDate    : Text;   // ISO date string "YYYY-MM-DD"
    endDate      : Text;   // ISO date string "YYYY-MM-DD"
    days         : Float;  // number of business days
    ptoType      : PTOType;
    status       : PTOStatus;
    managerId    : ?Text;
    managerName  : ?Text;
    notes        : ?Text;
    createdAt    : Int;
  };

  public type PTOBalance = {
    employeeId      : Text;
    year            : Nat;
    annualAllotment : Float;
    usedDays        : Float;
    pendingDays     : Float;
    remainingDays   : Float;
  };

  /// Email notification record — stored for frontend display and email extension hookup.
  public type EmailNotification = {
    id          : Text;
    toEmail     : Text;
    toName      : Text;
    subject     : Text;
    body        : Text;
    sentAt      : Int;
    relatedType : Text;
    relatedId   : Text;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    requests      : List.List<PTORequest>;
    balances      : List.List<PTOBalance>;
    notifications : List.List<EmailNotification>;
    var nextId    : Nat;
    var nextNotifId : Nat;
  };

  public func initState() : State {
    let s : State = {
      requests      = List.empty<PTORequest>();
      balances      = List.empty<PTOBalance>();
      notifications = List.empty<EmailNotification>();
      var nextId      = 100;
      var nextNotifId = 100;
    };
    seedDemoData(s);
    s
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func _genId(state : State, prefix : Text) : Text {
    let id = prefix # state.nextId.toText();
    state.nextId += 1;
    id
  };

  func genNotifId(state : State) : Text {
    let id = "pnotif-" # state.nextNotifId.toText();
    state.nextNotifId += 1;
    id
  };

  func addNotification(
    state       : State,
    toEmail     : Text,
    toName      : Text,
    subject     : Text,
    body        : Text,
    relatedType : Text,
    relatedId   : Text,
  ) {
    let n : EmailNotification = {
      id          = genNotifId(state);
      toEmail;
      toName;
      subject;
      body;
      sentAt      = Time.now();
      relatedType;
      relatedId;
    };
    state.notifications.add(n);
  };

  func updateRequest(state : State, updated : PTORequest) {
    state.requests.mapInPlace(func(r) {
      if (r.id == updated.id) { updated } else { r }
    });
  };

  func updateBalance(state : State, updated : PTOBalance) {
    state.balances.mapInPlace(func(b) {
      if (b.employeeId == updated.employeeId and b.year == updated.year) { updated } else { b }
    });
  };

  func recalcBalance(state : State, employeeId : Text, year : Nat) {
    // Sum approved and pending days for this employee
    let approved = state.requests.filter(func(r) {
      r.employeeId == employeeId and r.status == #Approved
    });
    let pending = state.requests.filter(func(r) {
      r.employeeId == employeeId and r.status == #Submitted
    });
    let usedDays = approved.foldLeft(0.0, func(acc : Float, r : PTORequest) : Float { acc + r.days });
    let pendingDays = pending.foldLeft(0.0, func(acc : Float, r : PTORequest) : Float { acc + r.days });
    // Upsert the balance
    let existing = state.balances.find(func(b) { b.employeeId == employeeId and b.year == year });
    let allotment : Float = switch (existing) {
      case (?b) b.annualAllotment;
      case null 15.0;
    };
    let newBalance : PTOBalance = {
      employeeId;
      year;
      annualAllotment = allotment;
      usedDays;
      pendingDays;
      remainingDays = allotment - usedDays - pendingDays;
    };
    switch (existing) {
      case null { state.balances.add(newBalance) };
      case (?_) { updateBalance(state, newBalance) };
    };
  };

  // ── CRUD ───────────────────────────────────────────────────────────────

  /// Submit a new PTO request.
  public func submit(
    state         : State,
    request       : PTORequest,
    managerEmail  : Text,
    managerName   : Text,
  ) : { #ok : PTORequest; #err : Text } {
    // Check for overlap with existing non-rejected requests
    let overlap = state.requests.find(func(r) {
      r.employeeId == request.employeeId and
      r.status != #Rejected and
      r.id != request.id and
      not (r.endDate < request.startDate or r.startDate > request.endDate)
    });
    switch (overlap) {
      case (?o) { #err("Date range overlaps with existing PTO request " # o.id # " (" # o.startDate # " to " # o.endDate # ")") };
      case null {
        let newReq : PTORequest = { request with status = #Submitted; createdAt = Time.now() };
        state.requests.add(newReq);
        // Recalc balance
        let year : Nat = 2026;
        recalcBalance(state, request.employeeId, year);
        // Notify manager
        addNotification(
          state,
          managerEmail,
          managerName,
          "PTO Request from " # request.employeeName # ": " # request.startDate # " to " # request.endDate,
          "Hi " # managerName # ",\n\n" #
          request.employeeName # " has requested PTO from " # request.startDate # " to " # request.endDate #
          " (" # request.days.toText() # " days).\n\nPlease log in to approve or reject.",
          "pto",
          request.id,
        );
        #ok(newReq)
      };
    }
  };

  /// Get a PTO request by id.
  public func get(state : State, id : Text) : ?PTORequest {
    state.requests.find(func(r) { r.id == id })
  };

  /// List PTO requests by employee.
  public func listByEmployee(state : State, employeeId : Text) : [PTORequest] {
    state.requests.filter(func(r) { r.employeeId == employeeId }).toArray()
  };

  /// List PTO requests by firm.
  public func listByFirm(state : State, firmId : Text) : [PTORequest] {
    state.requests.filter(func(r) { r.firmId == firmId }).toArray()
  };

  /// List PTO requests pending manager approval (status = Submitted).
  public func listPendingApproval(state : State, firmId : Text) : [PTORequest] {
    state.requests.filter(func(r) {
      r.firmId == firmId and r.status == #Submitted
    }).toArray()
  };

  /// List PTO requests the given user can approve, based on their role.
  /// Admin / Principal / HR / ProjectManager: all Submitted PTO for the firm.
  /// Matches both lowercase ("admin") and capitalized ("Admin") role strings.
  /// Other roles: empty list.
  public func listPendingApprovalForUser(state : State, firmId : Text, _userId : Text, userRole : Text) : [PTORequest] {
    let allPending = listPendingApproval(state, firmId);
    switch (userRole) {
      case ("Admin")          { allPending };
      case ("admin")          { allPending };
      case ("Principal")      { allPending };
      case ("principal")      { allPending };
      case ("HR")             { allPending };
      case ("hr")             { allPending };
      case ("ProjectManager") { allPending };
      case ("pm")             { allPending };
      case ("manager")        { allPending };
      case (_)                { [] };
    }
  };

  /// List all approved PTO requests for an employee (for HR balance display).
  public func listApprovedByEmployee(state : State, employeeId : Text) : [PTORequest] {
    state.requests.filter(func(r) {
      r.employeeId == employeeId and r.status == #Approved
    }).toArray()
  };

  /// List all approved PTO requests for a firm (for resource planning / capacity).
  public func listApprovedByFirm(state : State, firmId : Text) : [PTORequest] {
    state.requests.filter(func(r) {
      r.firmId == firmId and r.status == #Approved
    }).toArray()
  };

  /// Manager approves PTO request — transitions Submitted → Approved.
  /// Also deducts approved days from the employee's remaining balance.
  /// callerRole: if "admin" or "principal", the managerId match check is skipped.
  public func approve(
    state         : State,
    id            : Text,
    managerId     : Text,
    managerName   : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : { #ok : PTORequest; #err : Text } {
    switch (state.requests.find(func(r) { r.id == id })) {
      case null { #err("PTO request not found: " # id) };
      case (?req) {
        switch (req.status) {
          case (#Submitted) {
            // Admin and Principal bypass the manager-match check — matches both cases
            let roleBypass = callerRole == "admin" or callerRole == "Admin" or
                             callerRole == "principal" or callerRole == "Principal";
            let managerMatch = switch (req.managerId) {
              case (?mid) mid == managerId;
              case null   true; // no manager assigned — allow any manager to approve
            };
            if (not roleBypass and not managerMatch) {
              return #err("Permission denied: you are not the assigned manager for this PTO request.");
            };
            let updated : PTORequest = { req with status = #Approved; managerId = ?managerId; managerName = ?managerName; notes };
            updateRequest(state, updated);
            // Recalculate balance — approved days move from pendingDays → usedDays
            recalcBalance(state, req.employeeId, 2026);
            addNotification(
              state,
              employeeEmail,
              employeeName,
              "PTO Approved: " # req.startDate # " to " # req.endDate,
              "Hi " # employeeName # ",\n\n" #
              "Your PTO request from " # req.startDate # " to " # req.endDate #
              " (" # req.days.toText() # " days) has been approved by " # managerName # ".\n\n" #
              "Enjoy your time off!",
              "pto",
              id,
            );
            #ok(updated)
          };
          case (#Approved) { #err("PTO request has already been approved.") };
          case (#Rejected) { #err("PTO request was already rejected. Cannot approve a rejected request.") };
        }
      };
    }
  };

  /// Manager rejects PTO request — transitions Submitted → Rejected.
  public func reject(
    state         : State,
    id            : Text,
    managerId     : Text,
    managerName   : Text,
    notes         : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : { #ok : PTORequest; #err : Text } {
    switch (state.requests.find(func(r) { r.id == id })) {
      case null { #err("PTO request not found: " # id) };
      case (?req) {
        switch (req.status) {
          case (#Submitted) {
            let updated : PTORequest = { req with status = #Rejected; managerId = ?managerId; managerName = ?managerName; notes };
            updateRequest(state, updated);
            recalcBalance(state, req.employeeId, 2026);
            addNotification(
              state,
              employeeEmail,
              employeeName,
              "PTO Request Declined: " # req.startDate # " to " # req.endDate,
              "Hi " # employeeName # ",\n\n" #
              "Your PTO request from " # req.startDate # " to " # req.endDate #
              " has been declined by " # managerName # ".\n\n" #
              (switch (notes) { case (?n) "Reason: " # n # "\n\n"; case null "" }) #
              "Please contact your manager to discuss alternative dates.",
              "pto",
              id,
            );
            #ok(updated)
          };
          case (#Rejected) { #err("PTO request has already been rejected.") };
          case (#Approved) { #err("PTO request has already been approved. Cannot reject an approved request.") };
        }
      };
    }
  };

  /// Get PTO balance for an employee in a given year.
  public func getBalance(state : State, employeeId : Text, year : Nat) : ?PTOBalance {
    state.balances.find(func(b) { b.employeeId == employeeId and b.year == year })
  };

  /// Upsert a PTO balance record (used by admin / seed data).
  public func setBalance(state : State, balance : PTOBalance) : () {
    let existing = state.balances.find(func(b) {
      b.employeeId == balance.employeeId and b.year == balance.year
    });
    switch (existing) {
      case null { state.balances.add(balance) };
      case (?_) { updateBalance(state, balance) };
    };
  };

  /// List all email notifications.
  public func listNotifications(state : State) : [EmailNotification] {
    state.notifications.toArray()
  };

  /// Check if an employee has approved PTO on a given date (ISO "YYYY-MM-DD").
  /// Used by resource planning to block capacity.
  public func hasApprovedPTOOnDate(state : State, employeeId : Text, date : Text) : Bool {
    switch (state.requests.find(func(r) {
      r.employeeId == employeeId and
      r.status == #Approved and
      r.startDate <= date and
      r.endDate >= date
    })) {
      case (?_) true;
      case null false;
    }
  };

  // ── Seed Data ──────────────────────────────────────────────────────────

  /// Seed demo PTO data.
  /// Users: user1=Alexandra Reid (admin), user2=Marcus Chen (manager), user3=Sofia Alvarez (staff)
  public func seedDemoData(state : State) : () {
    let t = Time.now();
    state.nextId := 21;
    state.nextNotifId := 21;

    // ── Sofia (user3) — 3 PTO requests ──────────────────────────────────

    // 1. Approved — past vacation
    let pto1 : PTORequest = {
      id           = "pto-1";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      startDate    = "2026-01-06";
      endDate      = "2026-01-10";
      days         = 5.0;
      ptoType      = #Vacation;
      status       = #Approved;
      managerId    = ?"user2";
      managerName  = ?"Marcus Chen";
      notes        = ?"Approved — happy new year travel.";
      createdAt    = t - 86_400_000_000_000 * 90;
    };

    // 2. Submitted — pending approval
    let pto2 : PTORequest = {
      id           = "pto-2";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      startDate    = "2026-04-20";
      endDate      = "2026-04-22";
      days         = 3.0;
      ptoType      = #PersonalDay;
      status       = #Submitted;
      managerId    = ?"user1";
      managerName  = ?"Alexandra Reid";
      notes        = null;
      createdAt    = t - 86_400_000_000_000 * 2;
    };

    // 3. Rejected
    let pto3 : PTORequest = {
      id           = "pto-3";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      startDate    = "2026-03-16";
      endDate      = "2026-03-20";
      days         = 5.0;
      ptoType      = #Vacation;
      status       = #Rejected;
      managerId    = ?"user2";
      managerName  = ?"Marcus Chen";
      notes        = ?"Project deadline conflict — please reschedule.";
      createdAt    = t - 86_400_000_000_000 * 30;
    };

    // ── Marcus (user2) — 2 PTO requests ─────────────────────────────────

    // 4. Approved — past sick leave
    let pto4 : PTORequest = {
      id           = "pto-4";
      firmId       = "firm1";
      employeeId   = "user2";
      employeeName = "Marcus Chen";
      startDate    = "2026-02-03";
      endDate      = "2026-02-04";
      days         = 2.0;
      ptoType      = #SickLeave;
      status       = #Approved;
      managerId    = ?"user1";
      managerName  = ?"Alexandra Reid";
      notes        = ?"Approved.";
      createdAt    = t - 86_400_000_000_000 * 65;
    };

    // 5. Submitted — pending
    let pto5 : PTORequest = {
      id           = "pto-5";
      firmId       = "firm1";
      employeeId   = "user2";
      employeeName = "Marcus Chen";
      startDate    = "2026-05-26";
      endDate      = "2026-05-30";
      days         = 5.0;
      ptoType      = #Vacation;
      status       = #Submitted;
      managerId    = ?"user1";
      managerName  = ?"Alexandra Reid";
      notes        = null;
      createdAt    = t - 86_400_000_000_000 * 1;
    };

    state.requests.add(pto1);
    state.requests.add(pto2);
    state.requests.add(pto3);
    state.requests.add(pto4);
    state.requests.add(pto5);

    // ── PTO Balances (year 2026, annualAllotment=15.0) ───────────────────

    // Sofia: 5 approved used, 3 pending
    state.balances.add({
      employeeId      = "user3";
      year            = 2026;
      annualAllotment = 15.0;
      usedDays        = 5.0;
      pendingDays     = 3.0;
      remainingDays   = 7.0;
    });

    // Marcus: 2 approved used, 5 pending
    state.balances.add({
      employeeId      = "user2";
      year            = 2026;
      annualAllotment = 15.0;
      usedDays        = 2.0;
      pendingDays     = 5.0;
      remainingDays   = 8.0;
    });

    // Alexandra (user1): no requests, full allotment
    state.balances.add({
      employeeId      = "user1";
      year            = 2026;
      annualAllotment = 15.0;
      usedDays        = 0.0;
      pendingDays     = 0.0;
      remainingDays   = 15.0;
    });
  };

}
