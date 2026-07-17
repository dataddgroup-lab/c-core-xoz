import List "mo:core/List";
import Time "mo:core/Time";
import Nat "mo:core/Nat";
import Float "mo:core/Float";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type ExpenseCategory = {
    #TravelTransportation;
    #AccommodationLodging;
    #MealsEntertainment;
    #SoftwareSubscriptions;
    #EquipmentSupplies;
    #ProfessionalDevelopment;
    #PrintingMaterials;
    #ConferenceEvents;
    #ClientEntertainment;
    #Communications;
    #Miscellaneous;
    // Legacy aliases kept for backward-compatibility with existing seeded records
    #Travel;
    #Meals;
    #Supplies;
    #Software;
    #Equipment;
    #Other;
  };

  public type ExpenseStatus = {
    #Draft;
    #Submitted;
    #ManagerApproved;
    #ManagerRejected;
    #FinanceRecorded;
  };

  public type ApprovalStepType = {
    #Submitted;
    #ManagerReview;
    #FinanceRecording;
  };

  public type ApprovalStepStatus = {
    #Pending;
    #Approved;
    #Rejected;
  };

  public type ExpenseApprovalStep = {
    id           : Text;
    expenseId    : Text;
    stepType     : ApprovalStepType;
    status       : ApprovalStepStatus;
    approver     : ?Text;
    approverName : ?Text;
    notes        : ?Text;
    timestamp    : Int;
  };

  public type Expense = {
    id           : Text;
    firmId       : Text;
    employeeId   : Text;
    employeeName : Text;
    amount       : Float;
    category     : ExpenseCategory;
    projectId    : ?Text;
    receiptUrl   : ?Text;
    description  : Text;
    createdAt    : Int;
    submittedAt  : ?Int;
    status       : ExpenseStatus;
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
    expenses      : List.List<Expense>;
    approvalSteps : List.List<ExpenseApprovalStep>;
    notifications : List.List<EmailNotification>;
    var nextId    : Nat;
    var nextStepId : Nat;
    var nextNotifId : Nat;
  };

  public func initState() : State {
    let s : State = {
      expenses      = List.empty<Expense>();
      approvalSteps = List.empty<ExpenseApprovalStep>();
      notifications = List.empty<EmailNotification>();
      var nextId      = 100;
      var nextStepId  = 100;
      var nextNotifId = 100;
    };
    seedDemoData(s);
    s
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func genStepId(state : State) : Text {
    let id = "estep-" # state.nextStepId.toText();
    state.nextStepId += 1;
    id
  };

  func genNotifId(state : State) : Text {
    let id = "enotif-" # state.nextNotifId.toText();
    state.nextNotifId += 1;
    id
  };

  func addStep(
    state    : State,
    expenseId : Text,
    stepType  : ApprovalStepType,
    status    : ApprovalStepStatus,
    approver  : ?Text,
    approverName : ?Text,
    notes    : ?Text,
  ) {
    let step : ExpenseApprovalStep = {
      id           = genStepId(state);
      expenseId;
      stepType;
      status;
      approver;
      approverName;
      notes;
      timestamp    = Time.now();
    };
    state.approvalSteps.add(step);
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

  func updateExpense(state : State, updated : Expense) {
    state.expenses.mapInPlace(func(e) {
      if (e.id == updated.id) { updated } else { e }
    });
  };

  // ── CRUD ───────────────────────────────────────────────────────────────

  /// Create a new expense in Draft status.
  public func create(state : State, expense : Expense) : { #ok : Expense; #err : Text } {
    let existing = state.expenses.find(func(e) { e.id == expense.id });
    switch (existing) {
      case (?_) { #err("Expense with id " # expense.id # " already exists") };
      case null {
        let newExpense : Expense = {
          expense with
          status      = #Draft;
          submittedAt = null;
          createdAt   = Time.now();
        };
        state.expenses.add(newExpense);
        #ok(newExpense)
      };
    }
  };

  /// Get an expense by id.
  public func get(state : State, id : Text) : ?Expense {
    state.expenses.find(func(e) { e.id == id })
  };

  /// List all expenses.
  public func list(state : State) : [Expense] {
    state.expenses.toArray()
  };

  /// List expenses by employee.
  public func listByEmployee(state : State, employeeId : Text) : [Expense] {
    state.expenses.filter(func(e) { e.employeeId == employeeId }).toArray()
  };

  /// List expenses by firm.
  public func listByFirm(state : State, firmId : Text) : [Expense] {
    state.expenses.filter(func(e) { e.firmId == firmId }).toArray()
  };

  /// List expenses pending manager approval (status = Submitted).
  public func listPendingManagerApproval(state : State, firmId : Text) : [Expense] {
    state.expenses.filter(func(e) {
      e.firmId == firmId and e.status == #Submitted
    }).toArray()
  };

  /// List expenses pending finance recording (status = ManagerApproved).
  public func listPendingFinanceRecording(state : State, firmId : Text) : [Expense] {
    state.expenses.filter(func(e) {
      e.firmId == firmId and e.status == #ManagerApproved
    }).toArray()
  };

  /// List expenses the given user can approve, based on their role.
  /// Admin / Principal / Finance: all Submitted + ManagerApproved expenses for firm.
  /// ProjectManager / HR: all Submitted expenses for firm (they are managers).
  /// Matches both lowercase and capitalized role strings.
  /// Other roles: empty list.
  public func listPendingApprovalForUser(state : State, firmId : Text, _userId : Text, userRole : Text) : [Expense] {
    let allPending = listPendingManagerApproval(state, firmId);
    let financeItems = listPendingFinanceRecording(state, firmId);
    switch (userRole) {
      case ("Admin")          { allPending.concat(financeItems) };
      case ("admin")          { allPending.concat(financeItems) };
      case ("Principal")      { allPending.concat(financeItems) };
      case ("principal")      { allPending.concat(financeItems) };
      case ("Finance")        { allPending.concat(financeItems) };
      case ("finance")        { allPending.concat(financeItems) };
      case ("ProjectManager") { allPending };
      case ("pm")             { allPending };
      case ("HR")             { allPending };
      case ("hr")             { allPending };
      case ("manager")        { allPending };
      case (_)                { [] };
    }
  };

  /// Submit a draft expense — transitions Draft → Submitted.
  public func submit(
    state           : State,
    id              : Text,
    _employeeEmail  : Text,
    employeeName    : Text,
    managerEmail    : Text,
    managerName     : Text,
  ) : { #ok : Expense; #err : Text } {
    switch (state.expenses.find(func(e) { e.id == id })) {
      case null { #err("Expense not found: " # id) };
      case (?expense) {
        switch (expense.status) {
          case (#Draft) {
            let now = Time.now();
            let updated : Expense = { expense with status = #Submitted; submittedAt = ?now };
            updateExpense(state, updated);
            addStep(state, id, #Submitted, #Approved, null, null, null);
            addNotification(
              state,
              managerEmail,
              managerName,
              "Expense Submitted for Approval: " # expense.description,
              "Hi " # managerName # ",\n\n" #
              employeeName # " has submitted an expense of $" # expense.amount.toText() #
              " (" # expense.description # ") for your approval.\n\nPlease log in to review.",
              "expense",
              id,
            );
            #ok(updated)
          };
          case (_) { #err("Expense must be in Draft status to submit. Current status is not Draft.") };
        }
      };
    }
  };

  /// Manager approves — transitions Submitted → ManagerApproved.
  /// callerRole: if "admin" or "principal" or "Admin" or "Principal", the manager-match
  /// check is skipped entirely, matching the same bypass pattern used in PTO.approve().
  public func approveByManager(
    state        : State,
    id           : Text,
    approverId   : Text,
    approverName : Text,
    notes        : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
    callerRole    : Text,
  ) : { #ok : Expense; #err : Text } {
    switch (state.expenses.find(func(e) { e.id == id })) {
      case null { #err("Expense not found: " # id) };
      case (?expense) {
        switch (expense.status) {
          case (#Submitted) {
            // Admin and Principal bypass any ownership/manager checks — same pattern as PTO.approve()
            let _roleBypass = callerRole == "admin" or callerRole == "Admin" or
                              callerRole == "principal" or callerRole == "Principal";
            // (No manager-id ownership check on Expense — any approved role may approve)
            let updated : Expense = { expense with status = #ManagerApproved };
            updateExpense(state, updated);
            addStep(state, id, #ManagerReview, #Approved, ?approverId, ?approverName, notes);
            addNotification(
              state,
              employeeEmail,
              employeeName,
              "Expense Approved by Manager: " # expense.description,
              "Hi " # employeeName # ",\n\n" #
              "Your expense of $" # expense.amount.toText() #
              " (" # expense.description # ") has been approved by " # approverName # ".\n\n" #
              "It has been forwarded to Finance for recording.",
              "expense",
              id,
            );
            #ok(updated)
          };
          case (#ManagerApproved) { #err("Expense has already been approved by manager.") };
          case (#ManagerRejected) { #err("Expense was already rejected. Cannot approve a rejected expense.") };
          case (#FinanceRecorded) { #err("Expense is already finance-recorded.") };
          case (#Draft) { #err("Expense must be submitted before manager approval.") };
        }
      };
    }
  };

  /// Manager rejects — transitions Submitted → ManagerRejected.
  public func rejectByManager(
    state        : State,
    id           : Text,
    approverId   : Text,
    approverName : Text,
    notes        : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : { #ok : Expense; #err : Text } {
    switch (state.expenses.find(func(e) { e.id == id })) {
      case null { #err("Expense not found: " # id) };
      case (?expense) {
        switch (expense.status) {
          case (#Submitted) {
            let updated : Expense = { expense with status = #ManagerRejected };
            updateExpense(state, updated);
            addStep(state, id, #ManagerReview, #Rejected, ?approverId, ?approverName, notes);
            addNotification(
              state,
              employeeEmail,
              employeeName,
              "Expense Rejected by Manager: " # expense.description,
              "Hi " # employeeName # ",\n\n" #
              "Your expense of $" # expense.amount.toText() #
              " (" # expense.description # ") has been rejected by " # approverName # ".\n\n" #
              (switch (notes) { case (?n) "Reason: " # n # "\n\n"; case null "" }) #
              "Please contact your manager if you have questions.",
              "expense",
              id,
            );
            #ok(updated)
          };
          case (#ManagerRejected) { #err("Expense has already been rejected.") };
          case (#ManagerApproved) { #err("Expense has already been approved. Cannot reject an approved expense.") };
          case (#FinanceRecorded) { #err("Expense is already finance-recorded.") };
          case (#Draft) { #err("Expense must be submitted before manager review.") };
        }
      };
    }
  };

  /// Finance records — transitions ManagerApproved → FinanceRecorded.
  public func recordByFinance(
    state        : State,
    id           : Text,
    approverId   : Text,
    approverName : Text,
    notes        : ?Text,
    employeeEmail : Text,
    employeeName  : Text,
  ) : { #ok : Expense; #err : Text } {
    switch (state.expenses.find(func(e) { e.id == id })) {
      case null { #err("Expense not found: " # id) };
      case (?expense) {
        switch (expense.status) {
          case (#ManagerApproved) {
            let updated : Expense = { expense with status = #FinanceRecorded };
            updateExpense(state, updated);
            addStep(state, id, #FinanceRecording, #Approved, ?approverId, ?approverName, notes);
            addNotification(
              state,
              employeeEmail,
              employeeName,
              "Expense Recorded by Finance: " # expense.description,
              "Hi " # employeeName # ",\n\n" #
              "Your expense of $" # expense.amount.toText() #
              " (" # expense.description # ") has been recorded by Finance (" # approverName # ").\n\n" #
              "Reimbursement will be processed per your firm's payment schedule.",
              "expense",
              id,
            );
            #ok(updated)
          };
          case (#Submitted) { #err("Expense must be manager-approved before finance recording.") };
          case (#Draft) { #err("Expense must be submitted and manager-approved before finance recording.") };
          case (#ManagerRejected) { #err("Cannot record a manager-rejected expense.") };
          case (#FinanceRecorded) { #err("Expense is already finance-recorded.") };
        }
      };
    }
  };

  /// Get all approval steps for an expense.
  public func getApprovalSteps(state : State, expenseId : Text) : [ExpenseApprovalStep] {
    state.approvalSteps.filter(func(s) { s.expenseId == expenseId }).toArray()
  };

  /// List all email notifications (for admin/debugging).
  public func listNotifications(state : State) : [EmailNotification] {
    state.notifications.toArray()
  };

  // ── Seed Data ──────────────────────────────────────────────────────────

  /// Seed demo expenses for development/testing.
  /// Users: user1=Alexandra Reid (admin), user2=Marcus Chen (manager), user3=Sofia Alvarez (staff)
  /// firmId = firm1, projects: proj1, proj2, proj3
  public func seedDemoData(state : State) : () {
    let t = Time.now();
    // Reserve IDs 1-20 for seed data
    state.nextId := 21;
    state.nextStepId := 21;
    state.nextNotifId := 21;

    // ── Sofia (user3) — 5 expenses in various states ────────────────────

    // 1. Draft
    let e1 : Expense = {
      id           = "exp-1";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      amount       = 47.50;
      category     = #Meals;
      projectId    = ?"proj1";
      receiptUrl   = null;
      description  = "Team lunch — City Hall Renovation kickoff";
      createdAt    = t - 86_400_000_000_000 * 5;
      submittedAt  = null;
      status       = #Draft;
    };

    // 2. Submitted
    let e2 : Expense = {
      id           = "exp-2";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      amount       = 312.00;
      category     = #Travel;
      projectId    = ?"proj2";
      receiptUrl   = ?"https://receipts.example.com/exp-2.pdf";
      description  = "Airfare — Riverside Tower site visit";
      createdAt    = t - 86_400_000_000_000 * 4;
      submittedAt  = ?(t - 86_400_000_000_000 * 3);
      status       = #Submitted;
    };

    // 3. ManagerApproved
    let e3 : Expense = {
      id           = "exp-3";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      amount       = 89.99;
      category     = #Software;
      projectId    = null;
      receiptUrl   = ?"https://receipts.example.com/exp-3.pdf";
      description  = "AutoCAD subscription — monthly";
      createdAt    = t - 86_400_000_000_000 * 10;
      submittedAt  = ?(t - 86_400_000_000_000 * 9);
      status       = #ManagerApproved;
    };

    // 4. ManagerRejected
    let e4 : Expense = {
      id           = "exp-4";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      amount       = 250.00;
      category     = #Equipment;
      projectId    = ?"proj3";
      receiptUrl   = null;
      description  = "Standing desk for home office";
      createdAt    = t - 86_400_000_000_000 * 8;
      submittedAt  = ?(t - 86_400_000_000_000 * 7);
      status       = #ManagerRejected;
    };

    // 5. FinanceRecorded
    let e5 : Expense = {
      id           = "exp-5";
      firmId       = "firm1";
      employeeId   = "user3";
      employeeName = "Sofia Alvarez";
      amount       = 62.40;
      category     = #Supplies;
      projectId    = ?"proj1";
      receiptUrl   = ?"https://receipts.example.com/exp-5.pdf";
      description  = "Drafting supplies — blueprints and pens";
      createdAt    = t - 86_400_000_000_000 * 15;
      submittedAt  = ?(t - 86_400_000_000_000 * 14);
      status       = #FinanceRecorded;
    };

    // ── Marcus (user2) — 2 expenses ──────────────────────────────────────

    // 6. Submitted
    let e6 : Expense = {
      id           = "exp-6";
      firmId       = "firm1";
      employeeId   = "user2";
      employeeName = "Marcus Chen";
      amount       = 540.00;
      category     = #Travel;
      projectId    = ?"proj2";
      receiptUrl   = ?"https://receipts.example.com/exp-6.pdf";
      description  = "Hotel — Riverside Tower client presentation";
      createdAt    = t - 86_400_000_000_000 * 3;
      submittedAt  = ?(t - 86_400_000_000_000 * 2);
      status       = #Submitted;
    };

    // 7. FinanceRecorded
    let e7 : Expense = {
      id           = "exp-7";
      firmId       = "firm1";
      employeeId   = "user2";
      employeeName = "Marcus Chen";
      amount       = 1_200.00;
      category     = #Equipment;
      projectId    = null;
      receiptUrl   = ?"https://receipts.example.com/exp-7.pdf";
      description  = "Laptop upgrade — new MacBook Pro";
      createdAt    = t - 86_400_000_000_000 * 20;
      submittedAt  = ?(t - 86_400_000_000_000 * 19);
      status       = #FinanceRecorded;
    };

    state.expenses.add(e1);
    state.expenses.add(e2);
    state.expenses.add(e3);
    state.expenses.add(e4);
    state.expenses.add(e5);
    state.expenses.add(e6);
    state.expenses.add(e7);

    // ── Approval steps for seeded expenses ───────────────────────────────

    // e2: Submitted step
    state.approvalSteps.add({
      id = "estep-1"; expenseId = "exp-2"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 3;
    });

    // e3: Submitted + ManagerReview Approved
    state.approvalSteps.add({
      id = "estep-2"; expenseId = "exp-3"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 9;
    });
    state.approvalSteps.add({
      id = "estep-3"; expenseId = "exp-3"; stepType = #ManagerReview;
      status = #Approved; approver = ?"user2"; approverName = ?"Marcus Chen";
      notes = ?"Approved — required tool for architectural work.";
      timestamp = t - 86_400_000_000_000 * 8;
    });

    // e4: Submitted + ManagerReview Rejected
    state.approvalSteps.add({
      id = "estep-4"; expenseId = "exp-4"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 7;
    });
    state.approvalSteps.add({
      id = "estep-5"; expenseId = "exp-4"; stepType = #ManagerReview;
      status = #Rejected; approver = ?"user2"; approverName = ?"Marcus Chen";
      notes = ?"Personal furniture not covered by firm policy.";
      timestamp = t - 86_400_000_000_000 * 6;
    });

    // e5: Full 3-step flow
    state.approvalSteps.add({
      id = "estep-6"; expenseId = "exp-5"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 14;
    });
    state.approvalSteps.add({
      id = "estep-7"; expenseId = "exp-5"; stepType = #ManagerReview;
      status = #Approved; approver = ?"user2"; approverName = ?"Marcus Chen";
      notes = ?"Supplies for ongoing project.";
      timestamp = t - 86_400_000_000_000 * 13;
    });
    state.approvalSteps.add({
      id = "estep-8"; expenseId = "exp-5"; stepType = #FinanceRecording;
      status = #Approved; approver = ?"user1"; approverName = ?"Alexandra Reid";
      notes = ?"Recorded in GL account 5100.";
      timestamp = t - 86_400_000_000_000 * 12;
    });

    // e6: Submitted step
    state.approvalSteps.add({
      id = "estep-9"; expenseId = "exp-6"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 2;
    });

    // e7: Full 3-step flow
    state.approvalSteps.add({
      id = "estep-10"; expenseId = "exp-7"; stepType = #Submitted;
      status = #Approved; approver = null; approverName = null; notes = null;
      timestamp = t - 86_400_000_000_000 * 19;
    });
    state.approvalSteps.add({
      id = "estep-11"; expenseId = "exp-7"; stepType = #ManagerReview;
      status = #Approved; approver = ?"user1"; approverName = ?"Alexandra Reid";
      notes = ?"Approved — capital equipment within budget.";
      timestamp = t - 86_400_000_000_000 * 18;
    });
    state.approvalSteps.add({
      id = "estep-12"; expenseId = "exp-7"; stepType = #FinanceRecording;
      status = #Approved; approver = ?"user1"; approverName = ?"Alexandra Reid";
      notes = ?"Capitalized — asset register updated.";
      timestamp = t - 86_400_000_000_000 * 17;
    });
  };

}
