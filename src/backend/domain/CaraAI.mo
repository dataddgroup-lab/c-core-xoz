import Map  "mo:core/Map";
import List "mo:core/List";
import Time "mo:core/Time";
import Text "mo:core/Text";

module {

  // ── Types ─────────────────────────────────────────────────────────────────

  public type Message = {
    role      : Text;
    content   : Text;
    timestamp : Int;
  };

  public type Conversation = {
    userId    : Text;
    messages  : [Message];
    createdAt : Int;
    updatedAt : Int;
  };

  public type State = {
    conversations : Map.Map<Text, Conversation>;
  };

  let MAX_MESSAGES : Nat = 50;

  // ── State Init ────────────────────────────────────────────────────────────

  public func initState() : State {
    { conversations = Map.empty<Text, Conversation>() }
  };

  // ── Helpers ───────────────────────────────────────────────────────────────

  func appendAndTrim(arr : [Message], msg : Message) : [Message] {
    let buf = List.empty<Message>();
    for (m in arr.vals()) { buf.add(m) };
    buf.add(msg);
    let sz = buf.size();
    if (sz > MAX_MESSAGES) {
      let drop = sz - MAX_MESSAGES;
      let trimmed = List.empty<Message>();
      var i = drop;
      while (i < sz) {
        trimmed.add(buf.at(i));
        i += 1;
      };
      trimmed.toArray()
    } else {
      buf.toArray()
    }
  };

  func joinTexts(items : [Text], sep : Text) : Text {
    var result = "";
    var i = 0;
    while (i < items.size()) {
      if (i > 0) result := result # sep;
      result := result # items[i];
      i += 1;
    };
    result
  };

  func containsAny(haystack : Text, keywords : [Text]) : Bool {
    for (kw in keywords.vals()) {
      if (haystack.contains(#text kw)) return true;
    };
    false
  };

  // ── Conversation Memory ───────────────────────────────────────────────────

  public func addMessage(state : State, userId : Text, role : Text, content : Text) {
    let ts  = Time.now();
    let msg : Message = { role; content; timestamp = ts };
    let existing = state.conversations.get(userId);
    let conv : Conversation = switch (existing) {
      case null {
        {
          userId;
          messages  = [msg];
          createdAt = ts;
          updatedAt = ts;
        }
      };
      case (?c) {
        {
          userId    = c.userId;
          messages  = appendAndTrim(c.messages, msg);
          createdAt = c.createdAt;
          updatedAt = ts;
        }
      };
    };
    state.conversations.add(userId, conv);
  };

  public func getConversation(state : State, userId : Text) : [Message] {
    switch (state.conversations.get(userId)) {
      case null { [] };
      case (?c) { c.messages };
    }
  };

  public func clearConversation(state : State, userId : Text) {
    switch (state.conversations.get(userId)) {
      case null {};
      case (?c) {
        let ts = Time.now();
        state.conversations.add(userId, {
          userId    = c.userId;
          messages  = [];
          createdAt = c.createdAt;
          updatedAt = ts;
        });
      };
    }
  };

  // ── Skill Pack Context Builders ───────────────────────────────────────────

  public func buildResourceContext(
    totalResources    : Nat,
    overAllocated     : Nat,
    underUtilized     : Nat,
    avgUtilizationPct : Nat,
    topFlags          : Text,
  ) : Text {
    "RESOURCE UTILIZATION: " # Nat.toText(totalResources) # " total resources. "
    # Nat.toText(overAllocated) # " over-allocated (" # topFlags # "). "
    # Nat.toText(underUtilized) # " under-utilized. "
    # "Average utilization: " # Nat.toText(avgUtilizationPct) # "%."
  };

  public func buildBudgetContext(
    activeProjects    : Nat,
    overBudgetCount   : Nat,
    overBudgetNames   : Text,
    avgBurnRatePct    : Nat,
    atRiskDollars     : Text,
  ) : Text {
    "BUDGET HEALTH: " # Nat.toText(activeProjects) # " active projects. "
    # Nat.toText(overBudgetCount) # " over budget (" # overBudgetNames # "). "
    # "Average burn rate: " # Nat.toText(avgBurnRatePct) # "%. "
    # atRiskDollars # " at risk."
  };

  public func buildScenarioContext(
    savedCount    : Nat,
    bestScenario  : Text,
    pendingCount  : Nat,
  ) : Text {
    "SCENARIOS: " # Nat.toText(savedCount) # " saved scenarios. "
    # "Best performer: " # bestScenario # ". "
    # Nat.toText(pendingCount) # " scenario(s) not yet analyzed."
  };

  public func buildPendingActionsContext(
    unloggedHours    : Nat,
    pendingExpenses  : Nat,
    pendingPTO       : Nat,
    pendingApprovals : Nat,
  ) : Text {
    let parts = List.empty<Text>();
    if (unloggedHours > 0) {
      parts.add(Nat.toText(unloggedHours) # " unlogged hours this week");
    };
    if (pendingExpenses > 0) {
      parts.add(Nat.toText(pendingExpenses) # " expense report(s) awaiting approval");
    };
    if (pendingPTO > 0) {
      parts.add(Nat.toText(pendingPTO) # " PTO request(s) pending review");
    };
    if (pendingApprovals > 0) {
      parts.add(Nat.toText(pendingApprovals) # " item(s) awaiting your approval");
    };
    if (parts.isEmpty()) {
      "PENDING ACTIONS: None - you are all caught up!"
    } else {
      "PENDING ACTIONS: " # joinTexts(parts.toArray(), ", ") # "."
    }
  };

  // ── Rule-Based Response Engine ────────────────────────────────────────────

  func buildResponse(
    userMessage   : Text,
    userRole      : Text,
    currentScreen : Text,
    _dataContext  : Text,
  ) : Text {
    let msg = userMessage.toLower();

    if (containsAny(msg, ["hello", "hi cara", "hey cara", "good morning", "good afternoon"])) {
      return "Hi there! I am Cara, your C-CORE OS guide. I am here whenever you need help with workflows, data, or figuring out what to do next. What can I help you with today?";
    };

    if (containsAny(msg, ["what can you do", "help me", "how do you work", "capabilities"])) {
      return "I can help with anything in C-CORE OS. Ask about projects, time entries, expenses, team capacity, or scenarios. Just tell me what you are trying to accomplish and I will guide you step by step.";
    };

    if (currentScreen.contains(#text "time") or containsAny(msg, ["time entry", "log hours", "timesheet", "hours"])) {
      if (containsAny(msg, ["submit", "how to submit", "submission"])) {
        return "To submit your timesheet: select the week, make sure all hours are logged, then click Submit. Your manager is notified to review. Need help logging hours for a specific project?";
      };
      if (containsAny(msg, ["locked", "cannot edit"])) {
        return "A locked entry has been submitted and approved. If you need a correction, ask your manager to unlock it. What specifically needs fixing?";
      };
      return "On Time Entry, click any day to expand it and log hours by project and category. Use the weekly view to see your full week. What would you like help with?";
    };

    if (currentScreen.contains(#text "expense") or containsAny(msg, ["expense", "receipt", "reimbursement"])) {
      if (containsAny(msg, ["submit", "how to submit"])) {
        return "To submit an expense: click New Expense, fill in amount, category, date, description, attach the receipt, then click Submit for Approval. Your manager is notified automatically.";
      };
      if (containsAny(msg, ["approve", "approval", "pending"])) {
        return "Pending approvals are in Expenses under the Pending Approval tab. Click any expense to review, then approve or reject with an optional note. The employee is notified instantly.";
      };
      return "In Expenses you can create reports, track approval status, and review team expenses as a manager. What would you like to do?";
    };

    if (currentScreen.contains(#text "project") or containsAny(msg, ["project", "budget", "phase", "contract"])) {
      if (containsAny(msg, ["create", "new project", "add project"])) {
        return "To create a project: click the plus button, fill in name, client, contract type, budget, and dates. Then assign team members under Resources and set up phases. Want a walkthrough?";
      };
      if (containsAny(msg, ["over budget", "budget health", "burn rate"])) {
        return "If a project is over budget, check the Budget tab in project details for actual vs planned spend. Use the Scenario Builder to model corrective actions before committing.";
      };
      return "Projects is your portfolio view for budgets, phases, team assignments, and billing. Click any project for details. What are you trying to accomplish?";
    };

    if (containsAny(msg, ["scenario", "what-if", "compare scenarios", "apply scenario", "scenario builder"])) {
      if (containsAny(msg, ["create", "new scenario", "build scenario"])) {
        return "To create a scenario: go to Scenario Builder, click New Scenario, name it, then use the guided steps to adjust resources, timelines, and assumptions. You will see a risk score and comparison vs baseline. Ready to start?";
      };
      if (containsAny(msg, ["apply", "which scenario", "best scenario"])) {
        return "To apply a scenario: open it in Scenario Builder and click Apply. You will see a full impact preview for resources, projects, financials, and risk. Compare top scenarios side-by-side first, then confirm to apply.";
      };
      return "The Scenario Builder models what-if situations so you can see full impact before committing. Great for planning conversations. Want a walkthrough?";
    };

    if (containsAny(msg, ["resource", "allocation", "capacity", "utilization", "over-allocated"])) {
      if (containsAny(msg, ["over-allocated", "too much", "overload"])) {
        return "Over-allocation means assigned hours exceed available capacity. Fix it in Resource Planning by reducing allocation on one project or reassigning tasks to another team member.";
      };
      return "Resource Planning shows team capacity vs allocations. Green is healthy, yellow is a warning, red is over-allocated. Click any team member for their full breakdown.";
    };

    if (currentScreen.contains(#text "hr") or currentScreen.contains(#text "pto") or containsAny(msg, ["pto", "time off", "vacation", "hr", "employee"])) {
      if (containsAny(msg, ["request pto", "submit pto", "time off request"])) {
        return "To request PTO: go to PTO, click Request Time Off, select dates and type, add notes, then submit. Your manager is notified and you get an email when they respond.";
      };
      if (containsAny(msg, ["balance", "how many days", "remaining days"])) {
        return "Your PTO balance is on the PTO page showing total allocation, days used, and days remaining. If it looks off, check with your HR admin.";
      };
      return "HR covers employee management, PTO tracking, team structure, and org charts. What do you need help with?";
    };

    if (currentScreen.contains(#text "dashboard") or containsAny(msg, ["dashboard", "overview", "kpi", "health score"])) {
      return "The Dashboard is your firm command center with real-time KPIs for budget health, resource utilization, and pending approvals. All numbers update live. Click any KPI card to drill into the detail.";
    };

    if (currentScreen.contains(#text "analytics") or containsAny(msg, ["analytics", "report", "chart", "trend", "forecast"])) {
      return "Analytics gives deep visibility into firm performance including revenue trends, utilization rates, and project profitability. Use the date range picker and role filter to scope your view.";
    };

    if (containsAny(msg, ["team space", "collaboration", "channel", "shared list"])) {
      return "The Team Collaboration Space is your hub for channels, file sharing, task lists, and mentions. What are you trying to do?";
    };

    if (containsAny(msg, ["settings", "admin", "module", "master data", "configure"])) {
      if (containsAny(msg, ["module", "turn on", "turn off", "enable", "disable"])) {
        return "Module management is under Admin > Modules. The dependency graph shows which modules rely on each other. Navigation updates live when you make changes.";
      };
      if (containsAny(msg, ["master data", "dropdown", "categories", "types"])) {
        return "All dropdown data is managed under Admin > Master Data. Changes propagate instantly everywhere. Great for customizing terminology to match your firm.";
      };
      return "Settings and Admin is where you configure your firm, manage users, and control master data. Only Admins have full access. What are you trying to configure?";
    };

    if (containsAny(msg, ["what should i do", "next step", "where do i start", "getting started"])) {
      if (userRole == "admin" or userRole == "Admin") {
        return "As an admin, start here: confirm all team members are in HR, check active projects have budgets set, and review Master Data. Your Dashboard will show meaningful data once these are in order.";
      };
      if (userRole == "pm" or userRole == "PM" or userRole == "Project Manager") {
        return "As a PM, prioritize: check your Dashboard for budget health issues, review Resource Planning for over-allocations, and make sure this week's time entries are submitted.";
      };
      return "Check your Dashboard for pending items, make sure your time entries are up to date, and submit any expense reports you have. What specific task are you working on?";
    };

    if (containsAny(msg, ["thank", "thanks", "great", "helpful", "awesome", "perfect"])) {
      return "Happy to help! I am always here whenever you need guidance. Anything else you would like to work through?";
    };

    if (containsAny(msg, ["importer", "planner", "import data", "csv", "scenario planner"])) {
      return "The Scenario Data Importer and Planner lets you bring in external resource and project data, normalize it, and build planning scenarios. The wizard guides you through field mapping and validation. From there run what-if analyses and export for Power BI.";
    };

    if (containsAny(msg, ["billing", "invoice", "payment", "accounts receivable"])) {
      return "The Billing section handles invoicing from approved time and expenses, tracks payment status, and manages AR. Finance users have full access. What billing task do you need help with?";
    };

    let roleHint = if (userRole == "admin" or userRole == "Admin") {
      " As an admin, you have access to all modules including HR, Master Data, and Module Settings."
    } else if (userRole == "pm" or userRole == "PM") {
      " As a PM, your key areas are Projects, Resource Planning, and the Scenario Builder."
    } else if (userRole == "finance" or userRole == "Finance") {
      " As a Finance user, your primary areas are Billing, Accounting, and Expenses."
    } else {
      " Your key areas are Time Entry, Expenses, and PTO."
    };

    "I am here to help!" # roleHint # " You are on the " # currentScreen # " screen. Could you tell me more about what you are trying to accomplish?"
  };

  // ── Chat Function ─────────────────────────────────────────────────────────

  public func chat(
    state         : State,
    userId        : Text,
    userMessage   : Text,
    userRole      : Text,
    currentScreen : Text,
    dataContext   : Text,
  ) : async Text {
    addMessage(state, userId, "user", userMessage);
    let response = buildResponse(userMessage, userRole, currentScreen, dataContext);
    addMessage(state, userId, "assistant", response);
    response
  };

}
