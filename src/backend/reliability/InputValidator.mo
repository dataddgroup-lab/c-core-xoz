import Array "mo:core/Array";
import Float "mo:core/Float";
import Text  "mo:core/Text";

/// InputValidator — centralised pre-write validation layer for all CARA actions.
///
/// Every validated field is checked in order:
///   1. Required presence
///   2. Format / range
///   3. Business-rule warnings
///
/// Returns ValidationResult — isValid=false means the caller MUST NOT proceed with the write.
module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type ValidationError = {
    field   : Text;
    code    : Text;   // "REQUIRED" | "TOO_LONG" | "INVALID_FORMAT" | "OUT_OF_RANGE" | "PERMISSION_DENIED"
    message : Text;
  };

  public type ValidationResult = {
    isValid  : Bool;
    errors   : [ValidationError];
    warnings : [Text];
  };

  // ── Private helpers ────────────────────────────────────────────────────

  /// True when text is non-empty after stripping leading/trailing spaces.
  func notBlank(t : Text) : Bool {
    t.trim(#char ' ').size() > 0
  };

  /// Minimal ISO date check: exactly 10 chars with hyphens at positions 4 and 7.
  func isValidISODate(d : Text) : Bool {
    if (d.size() != 10) return false;
    let chars = d.toArray();
    chars[4] == '-' and chars[7] == '-'
  };

  /// Lexicographic date comparison — correct for YYYY-MM-DD strings.
  func dateLE(a : Text, b : Text) : Bool { a <= b };

  func charDigit(c : Char) : Nat {
    let n = c.toNat32();
    if (n >= 48 and n <= 57) (n - 48).toNat() else 0
  };

  /// Approximate calendar day count between two YYYY-MM-DD strings.
  /// Only used for the >30-day PTO warning — precision is sufficient.
  func daysBetween(start : Text, end_ : Text) : Nat {
    if (start.size() != 10 or end_.size() != 10) return 0;
    let sa = start.toArray();
    let ea = end_.toArray();
    let sy = charDigit(sa[0]) * 1000 + charDigit(sa[1]) * 100 + charDigit(sa[2]) * 10 + charDigit(sa[3]);
    let ey = charDigit(ea[0]) * 1000 + charDigit(ea[1]) * 100 + charDigit(ea[2]) * 10 + charDigit(ea[3]);
    let sm = charDigit(sa[5]) * 10 + charDigit(sa[6]);
    let em = charDigit(ea[5]) * 10 + charDigit(ea[6]);
    let sd = charDigit(sa[8]) * 10 + charDigit(sa[9]);
    let ed = charDigit(ea[8]) * 10 + charDigit(ea[9]);
    let startDays = sy * 365 + sm * 30 + sd;
    let endDays   = ey * 365 + em * 30 + ed;
    if (endDays >= startDays) endDays - startDays else 0
  };

  func mkErr(field : Text, code : Text, message : Text) : ValidationError {
    { field; code; message }
  };

  // ── Public validation functions ────────────────────────────────────────

  /// Validate a time entry.
  ///
  /// Rules:
  ///   hours     — > 0, ≤ 24, multiple of 0.25
  ///   date      — REQUIRED, valid ISO date
  ///   notes     — REQUIRED, non-whitespace
  ///   projectId — REQUIRED
  ///   activity  — REQUIRED
  public func validateTimeEntry(entry : {
    hours     : Float;
    date      : Text;
    notes     : Text;
    projectId : Text;
    activity  : Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (entry.hours <= 0.0) {
      errs := errs.concat([mkErr("hours", "OUT_OF_RANGE", "Hours must be greater than 0")]);
    } else if (entry.hours > 24.0) {
      errs := errs.concat([mkErr("hours", "OUT_OF_RANGE", "Hours cannot exceed 24 in a single entry")]);
    } else {
      let scaled  = entry.hours * 4.0;
      let rounded = Float.floor(scaled);
      if (Float.abs(scaled - rounded) > 0.001) {
        errs := errs.concat([mkErr("hours", "INVALID_FORMAT", "Hours must be in increments of 0.25 (e.g. 1.0, 1.25, 2.5)")]);
      };
    };

    if (entry.date.size() == 0) {
      errs := errs.concat([mkErr("date", "REQUIRED", "Date is required")]);
    } else if (not isValidISODate(entry.date)) {
      errs := errs.concat([mkErr("date", "INVALID_FORMAT", "Date must be in YYYY-MM-DD format")]);
    };

    if (not notBlank(entry.notes)) {
      errs := errs.concat([mkErr("notes", "REQUIRED", "Notes are required — describe what you worked on")]);
    };

    if (not notBlank(entry.projectId)) {
      errs := errs.concat([mkErr("projectId", "REQUIRED", "Project is required")]);
    };

    if (not notBlank(entry.activity)) {
      errs := errs.concat([mkErr("activity", "REQUIRED", "Activity type is required")]);
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  /// Validate a PTO request.
  ///
  /// Rules:
  ///   ptoType   — REQUIRED
  ///   startDate — REQUIRED, valid ISO date
  ///   endDate   — REQUIRED, valid ISO date, >= startDate
  ///   warn if duration > 30 days
  public func validatePTORequest(req : {
    ptoType   : Text;
    startDate : Text;
    endDate   : Text;
    notes     : ?Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (not notBlank(req.ptoType)) {
      errs := errs.concat([mkErr("ptoType", "REQUIRED", "PTO type is required")]);
    };

    if (req.startDate.size() == 0) {
      errs := errs.concat([mkErr("startDate", "REQUIRED", "Start date is required")]);
    } else if (not isValidISODate(req.startDate)) {
      errs := errs.concat([mkErr("startDate", "INVALID_FORMAT", "Start date must be in YYYY-MM-DD format")]);
    };

    if (req.endDate.size() == 0) {
      errs := errs.concat([mkErr("endDate", "REQUIRED", "End date is required")]);
    } else if (not isValidISODate(req.endDate)) {
      errs := errs.concat([mkErr("endDate", "INVALID_FORMAT", "End date must be in YYYY-MM-DD format")]);
    } else if (isValidISODate(req.startDate) and not dateLE(req.startDate, req.endDate)) {
      errs := errs.concat([mkErr("endDate", "OUT_OF_RANGE", "End date must be on or after start date")]);
    } else if (isValidISODate(req.startDate)) {
      let days = daysBetween(req.startDate, req.endDate);
      if (days > 30) {
        warns := warns.concat(["PTO duration exceeds 30 days — extended coverage planning may be required"]);
      };
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  /// Validate an expense.
  ///
  /// Rules:
  ///   amount      — > 0, ≤ 100000
  ///   category    — REQUIRED
  ///   description — REQUIRED
  ///   projectId   — REQUIRED
  public func validateExpense(exp : {
    amount      : Float;
    category    : Text;
    description : Text;
    projectId   : Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (exp.amount <= 0.0) {
      errs := errs.concat([mkErr("amount", "OUT_OF_RANGE", "Amount must be greater than 0")]);
    } else if (exp.amount > 100_000.0) {
      errs := errs.concat([mkErr("amount", "OUT_OF_RANGE", "Amount exceeds $100,000 — contact Finance directly for large reimbursements")]);
    };

    if (not notBlank(exp.category)) {
      errs := errs.concat([mkErr("category", "REQUIRED", "Expense category is required")]);
    };

    if (not notBlank(exp.description)) {
      errs := errs.concat([mkErr("description", "REQUIRED", "Description is required")]);
    };

    if (not notBlank(exp.projectId)) {
      errs := errs.concat([mkErr("projectId", "REQUIRED", "Project is required for expense attribution")]);
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  /// Validate a project.
  ///
  /// Rules:
  ///   name      — REQUIRED, max 100 chars
  ///   budget    — >= 0
  ///   startDate — REQUIRED, valid ISO date
  ///   endDate   — REQUIRED, valid ISO date, >= startDate
  public func validateProject(proj : {
    name      : Text;
    budget    : Float;
    startDate : Text;
    endDate   : Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (not notBlank(proj.name)) {
      errs := errs.concat([mkErr("name", "REQUIRED", "Project name is required")]);
    } else if (proj.name.size() > 100) {
      errs := errs.concat([mkErr("name", "TOO_LONG", "Project name must not exceed 100 characters")]);
    };

    if (proj.budget < 0.0) {
      errs := errs.concat([mkErr("budget", "OUT_OF_RANGE", "Budget must be zero or a positive number")]);
    };

    if (proj.startDate.size() == 0) {
      errs := errs.concat([mkErr("startDate", "REQUIRED", "Start date is required")]);
    } else if (not isValidISODate(proj.startDate)) {
      errs := errs.concat([mkErr("startDate", "INVALID_FORMAT", "Start date must be in YYYY-MM-DD format")]);
    };

    if (proj.endDate.size() == 0) {
      errs := errs.concat([mkErr("endDate", "REQUIRED", "End date is required")]);
    } else if (not isValidISODate(proj.endDate)) {
      errs := errs.concat([mkErr("endDate", "INVALID_FORMAT", "End date must be in YYYY-MM-DD format")]);
    } else if (isValidISODate(proj.startDate) and not dateLE(proj.startDate, proj.endDate)) {
      errs := errs.concat([mkErr("endDate", "OUT_OF_RANGE", "End date must be on or after start date")]);
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  /// Validate a scenario.
  ///
  /// Rules:
  ///   name        — REQUIRED, max 100 chars
  ///   description — REQUIRED, max 1000 chars
  ///   projectId   — REQUIRED
  public func validateScenario(scen : {
    name        : Text;
    description : Text;
    projectId   : Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (not notBlank(scen.name)) {
      errs := errs.concat([mkErr("name", "REQUIRED", "Scenario name is required")]);
    } else if (scen.name.size() > 100) {
      errs := errs.concat([mkErr("name", "TOO_LONG", "Scenario name must not exceed 100 characters")]);
    };

    if (not notBlank(scen.description)) {
      errs := errs.concat([mkErr("description", "REQUIRED", "Description is required — explain what this scenario models")]);
    } else if (scen.description.size() > 1000) {
      errs := errs.concat([mkErr("description", "TOO_LONG", "Description must not exceed 1000 characters")]);
    };

    if (not notBlank(scen.projectId)) {
      errs := errs.concat([mkErr("projectId", "REQUIRED", "Project is required for scenario context")]);
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  /// Validate a resource allocation.
  ///
  /// Rules:
  ///   userId       — REQUIRED
  ///   projectId    — REQUIRED
  ///   hoursPerWeek — > 0, ≤ 60; warn if > 40
  ///   startDate    — REQUIRED, valid ISO date
  ///   endDate      — REQUIRED, valid ISO date, >= startDate
  public func validateAllocation(alloc : {
    userId       : Text;
    projectId    : Text;
    hoursPerWeek : Float;
    startDate    : Text;
    endDate      : Text;
  }) : ValidationResult {
    var errs : [ValidationError] = [];
    var warns : [Text] = [];

    if (not notBlank(alloc.userId)) {
      errs := errs.concat([mkErr("userId", "REQUIRED", "User is required")]);
    };

    if (not notBlank(alloc.projectId)) {
      errs := errs.concat([mkErr("projectId", "REQUIRED", "Project is required")]);
    };

    if (alloc.hoursPerWeek <= 0.0) {
      errs := errs.concat([mkErr("hoursPerWeek", "OUT_OF_RANGE", "Hours per week must be greater than 0")]);
    } else if (alloc.hoursPerWeek > 60.0) {
      errs := errs.concat([mkErr("hoursPerWeek", "OUT_OF_RANGE", "Hours per week cannot exceed 60")]);
    } else if (alloc.hoursPerWeek > 40.0) {
      warns := warns.concat(["Allocation exceeds 40 hrs/week — this resource may be at over-capacity risk"]);
    };

    if (alloc.startDate.size() == 0) {
      errs := errs.concat([mkErr("startDate", "REQUIRED", "Start date is required")]);
    } else if (not isValidISODate(alloc.startDate)) {
      errs := errs.concat([mkErr("startDate", "INVALID_FORMAT", "Start date must be in YYYY-MM-DD format")]);
    };

    if (alloc.endDate.size() == 0) {
      errs := errs.concat([mkErr("endDate", "REQUIRED", "End date is required")]);
    } else if (not isValidISODate(alloc.endDate)) {
      errs := errs.concat([mkErr("endDate", "INVALID_FORMAT", "End date must be in YYYY-MM-DD format")]);
    } else if (isValidISODate(alloc.startDate) and not dateLE(alloc.startDate, alloc.endDate)) {
      errs := errs.concat([mkErr("endDate", "OUT_OF_RANGE", "End date must be on or after start date")]);
    };

    { isValid = errs.size() == 0; errors = errs; warnings = warns }
  };

  // ── Formatter ──────────────────────────────────────────────────────────

  /// Join all error messages into a single human-readable string for WriteResult.message.
  public func formatErrors(errors : [ValidationError]) : Text {
    var msg = "";
    errors.forEach(func(e) {
      if (msg.size() > 0) { msg := msg # "; " };
      msg := msg # e.field # ": " # e.message
    });
    msg
  };

}
