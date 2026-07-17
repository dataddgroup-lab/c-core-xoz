import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Time "mo:core/Time";

module {

  public type User = {
    id          : Text;
    principalId : Text;
    name        : Text;
    email       : Text;
    role        : Text; // "admin" | "principal" | "manager" | "pm" | "staff" | "hr" | "accountant"
    firmId      : Text;
    jobTitle    : ?Text;
    department  : ?Text;
    phone       : ?Text;
    hourlyRate  : ?Float; // hidden from staff/hr roles
    salary      : ?Float; // hidden from staff/hr roles
    startDate   : ?Text;
    skills      : [Text];
    teamIds     : [Text];
    isActive    : Bool;
    createdAt   : Int;
    isArchived  : Bool;
  };

  /// Fields that a given role is allowed to update on another user's record.
  /// Returns #ok if allowed, #err with reason if not.
  public type FieldUpdateRequest = {
    targetUserId   : Text;
    requestingRole : Text;
    fields         : UserFieldUpdates;
  };

  /// Partial update record — all fields optional.
  public type UserFieldUpdates = {
    name       : ?Text;
    email      : ?Text;
    role       : ?Text;
    jobTitle   : ?Text;
    department : ?Text;
    phone      : ?Text;
    hourlyRate : ??Float;
    salary     : ??Float;
    startDate  : ?Text;
    skills     : ?[Text];
    teamIds    : ?[Text];
    isActive   : ?Bool;
  };

  /// Safe public view — financial fields stripped for roles that cannot see them.
  public type UserView = {
    id          : Text;
    principalId : Text;
    name        : Text;
    email       : Text;
    role        : Text;
    firmId      : Text;
    jobTitle    : ?Text;
    department  : ?Text;
    phone       : ?Text;
    hourlyRate  : ?Float;
    salary      : ?Float;
    startDate   : ?Text;
    skills      : [Text];
    teamIds     : [Text];
    isActive    : Bool;
    createdAt   : Int;
    isArchived  : Bool;
  };

  public type State = {
    users : Map.Map<Text, User>;
  };

  // ── Role permission helpers ────────────────────────────────────────────

  /// Returns true if the role can read financial fields (hourlyRate, salary).
  public func canReadFinancials(role : Text) : Bool {
    role == "admin" or role == "principal" or role == "accountant"
  };

  /// Returns true if the role can edit the given set of field names.
  /// Admin can edit everything. Principal can edit project assignments and rates.
  /// PM can edit teamIds, skills, jobTitle, department, phone on their own staff.
  /// HR can edit jobTitle, department, phone, startDate, isActive.
  /// Staff/accountant can only edit their own name, phone.
  func canEditField(requestingRole : Text, isSelf : Bool, fieldName : Text) : Bool {
    switch (requestingRole) {
      case "admin" true;
      case "principal" {
        switch (fieldName) {
          case "hourlyRate" true;
          case "salary" true;
          case "role" true;
          case "teamIds" true;
          case "skills" true;
          case "name" true;
          case "email" true;
          case "jobTitle" true;
          case "department" true;
          case "phone" true;
          case "startDate" true;
          case "isActive" true;
          case _ false;
        }
      };
      case "manager" {
        switch (fieldName) {
          case "teamIds" true;
          case "skills" true;
          case "jobTitle" true;
          case "department" true;
          case "name" isSelf;
          case "phone" isSelf;
          case _ false;
        }
      };
      case "pm" {
        switch (fieldName) {
          case "teamIds" true;
          case "skills" true;
          case "jobTitle" true;
          case "department" true;
          case "name" isSelf;
          case "phone" isSelf;
          case _ false;
        }
      };
      case "hr" {
        switch (fieldName) {
          case "jobTitle" true;
          case "department" true;
          case "phone" true;
          case "startDate" true;
          case "isActive" true;
          case "name" isSelf;
          case _ false;
        }
      };
      case _ {
        // staff, accountant — can only edit their own name/phone
        isSelf and (fieldName == "name" or fieldName == "phone")
      };
    }
  };

  // ── Seed data & init ──────────────────────────────────────────────────

  public func initState() : State {
    let s : State = { users = Map.empty<Text, User>() };
    let now = Time.now();
    // ── Demo firm (firm-1) — standard internal demo users ─────────────────
    s.users.add("user-admin-1", {
      id          = "user-admin-1";
      principalId = "demo-principal-admin";
      name        = "Alice Admin";
      email       = "admin@demo.ccore.io";
      role        = "admin";
      firmId      = "firm-1";
      jobTitle    = ?"Firm Administrator";
      department  = ?"Management";
      phone       = ?"+1-555-0100";
      hourlyRate  = ?150.0;
      salary      = ?120000.0;
      startDate   = ?"2020-01-15";
      skills      = ["Management", "Finance", "Operations"];
      teamIds     = [];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user-principal-1", {
      id          = "user-principal-1";
      principalId = "demo-principal-principal";
      name        = "Patricia Principal";
      email       = "principal@demo.ccore.io";
      role        = "principal";
      firmId      = "firm-1";
      jobTitle    = ?"Managing Principal";
      department  = ?"Executive";
      phone       = ?"+1-555-0105";
      hourlyRate  = ?200.0;
      salary      = ?185000.0;
      startDate   = ?"2018-03-01";
      skills      = ["Leadership", "Business Development", "Strategic Planning"];
      teamIds     = [];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user-pm-1", {
      id          = "user-pm-1";
      principalId = "demo-principal-pm";
      name        = "Bob Manager";
      email       = "pm@demo.ccore.io";
      role        = "pm";
      firmId      = "firm-1";
      jobTitle    = ?"Senior Project Manager";
      department  = ?"Projects";
      phone       = ?"+1-555-0101";
      hourlyRate  = ?120.0;
      salary      = ?95000.0;
      startDate   = ?"2021-03-01";
      skills      = ["Project Management", "AutoCAD", "Client Relations"];
      teamIds     = ["team-1"];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user-staff-1", {
      id          = "user-staff-1";
      principalId = "demo-principal-staff";
      name        = "Carol Staff";
      email       = "staff@demo.ccore.io";
      role        = "staff";
      firmId      = "firm-1";
      jobTitle    = ?"Architectural Designer";
      department  = ?"Design";
      phone       = ?"+1-555-0102";
      hourlyRate  = null;
      salary      = null;
      startDate   = ?"2022-06-01";
      skills      = ["Revit", "AutoCAD", "3D Modeling", "Rendering"];
      teamIds     = ["team-1"];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user-hr-1", {
      id          = "user-hr-1";
      principalId = "demo-principal-hr";
      name        = "Helen HR";
      email       = "hr@demo.ccore.io";
      role        = "hr";
      firmId      = "firm-1";
      jobTitle    = ?"HR Manager";
      department  = ?"Human Resources";
      phone       = ?"+1-555-0103";
      hourlyRate  = null;
      salary      = ?85000.0;
      startDate   = ?"2019-09-01";
      skills      = ["HRIS", "Recruiting", "Benefits Administration", "Employment Law"];
      teamIds     = [];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user-accountant-1", {
      id          = "user-accountant-1";
      principalId = "demo-principal-accountant";
      name        = "Adam Accountant";
      email       = "accountant@demo.ccore.io";
      role        = "accountant";
      firmId      = "firm-1";
      jobTitle    = ?"Senior Accountant";
      department  = ?"Finance";
      phone       = ?"+1-555-0104";
      hourlyRate  = null;
      salary      = ?92000.0;
      startDate   = ?"2020-07-15";
      skills      = ["QuickBooks", "Financial Reporting", "Budget Analysis", "Invoicing"];
      teamIds     = [];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    // Legacy alias users (user1/user2/user3 referenced in Expenses/PTO seed data)
    s.users.add("user1", {
      id          = "user1";
      principalId = "demo-legacy-user1";
      name        = "Alexandra Reid";
      email       = "alexandra@demoarch.com";
      role        = "admin";
      firmId      = "firm1";
      jobTitle    = ?"Firm Administrator";
      department  = ?"Management";
      phone       = ?"+1-555-0200";
      hourlyRate  = ?160.0;
      salary      = ?130000.0;
      startDate   = ?"2019-01-01";
      skills      = ["Management", "Finance", "Operations"];
      teamIds     = [];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user2", {
      id          = "user2";
      principalId = "demo-legacy-user2";
      name        = "Marcus Chen";
      email       = "marcus@demoarch.com";
      role        = "manager";
      firmId      = "firm1";
      jobTitle    = ?"Project Manager";
      department  = ?"Projects";
      phone       = ?"+1-555-0201";
      hourlyRate  = ?110.0;
      salary      = ?90000.0;
      startDate   = ?"2020-06-01";
      skills      = ["Project Management", "Client Relations"];
      teamIds     = ["team-2"];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s.users.add("user3", {
      id          = "user3";
      principalId = "demo-legacy-user3";
      name        = "Sofia Alvarez";
      email       = "sofia@demoarch.com";
      role        = "staff";
      firmId      = "firm1";
      jobTitle    = ?"Architectural Designer";
      department  = ?"Design";
      phone       = ?"+1-555-0202";
      hourlyRate  = null;
      salary      = null;
      startDate   = ?"2022-01-10";
      skills      = ["Revit", "AutoCAD", "Rendering"];
      teamIds     = ["team-2"];
      isActive    = true;
      createdAt   = now;
      isArchived  = false;
    });
    s
  };

  // ── CRUD ───────────────────────────────────────────────────────────────

  public func create(state : State, user : User) : { #ok : User; #err : Text } {
    switch (state.users.get(user.id)) {
      case (?_) { #err("User with id " # user.id # " already exists") };
      case null {
        let u : User = { user with isArchived = false };
        state.users.add(u.id, u);
        #ok(u)
      };
    }
  };

  public func get(state : State, id : Text) : ?User {
    state.users.get(id)
  };

  public func list(state : State) : [User] {
    let result = List.empty<User>();
    for ((_, u) in state.users.entries()) {
      if (not u.isArchived) { result.add(u) };
    };
    result.toArray()
  };

  public func listByFirm(state : State, firmId : Text) : [User] {
    let result = List.empty<User>();
    for ((_, u) in state.users.entries()) {
      if (u.firmId == firmId and not u.isArchived) { result.add(u) };
    };
    result.toArray()
  };

  public func update(state : State, user : User) : { #ok : User; #err : Text } {
    switch (state.users.get(user.id)) {
      case null { #err("User not found: " # user.id) };
      case (?_) {
        state.users.add(user.id, user);
        #ok(user)
      };
    }
  };

  /// Archive a user — sets isArchived = true. Records are never deleted.
  public func archive(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.users.get(id)) {
      case null { #err("User not found: " # id) };
      case (?existing) {
        state.users.add(id, { existing with isArchived = true; isActive = false });
        #ok
      };
    }
  };

  /// Returns a role-scoped view of a user — strips financials for roles that cannot see them.
  public func getView(state : State, id : Text, requestingRole : Text) : ?UserView {
    switch (state.users.get(id)) {
      case null null;
      case (?u) {
        let showFinancials = canReadFinancials(requestingRole);
        ?{
          id          = u.id;
          principalId = u.principalId;
          name        = u.name;
          email       = u.email;
          role        = u.role;
          firmId      = u.firmId;
          jobTitle    = u.jobTitle;
          department  = u.department;
          phone       = u.phone;
          hourlyRate  = if (showFinancials) u.hourlyRate else null;
          salary      = if (showFinancials) u.salary else null;
          startDate   = u.startDate;
          skills      = u.skills;
          teamIds     = u.teamIds;
          isActive    = u.isActive;
          createdAt   = u.createdAt;
          isArchived  = u.isArchived;
        }
      };
    }
  };

  /// Role-scoped field update. Validates that the requesting role is allowed
  /// to write each non-null field before applying. Returns the updated user.
  public func updateFields(
    state          : State,
    targetUserId   : Text,
    requestorId    : Text,
    requestingRole : Text,
    upd            : UserFieldUpdates,
  ) : { #ok : User; #err : Text } {
    switch (state.users.get(targetUserId)) {
      case null { #err("User not found: " # targetUserId) };
      case (?existing) {
        let isSelf = requestorId == targetUserId;
        // Validate each provided field
        let checks : [(Text, Bool)] = [
          ("name",       upd.name       != null),
          ("email",      upd.email      != null),
          ("role",       upd.role       != null),
          ("jobTitle",   upd.jobTitle   != null),
          ("department", upd.department != null),
          ("phone",      upd.phone      != null),
          ("hourlyRate", upd.hourlyRate != null),
          ("salary",     upd.salary     != null),
          ("startDate",  upd.startDate  != null),
          ("skills",     upd.skills     != null),
          ("teamIds",    upd.teamIds    != null),
          ("isActive",   upd.isActive   != null),
        ];
        for ((field, provided) in checks.values()) {
          if (provided and not canEditField(requestingRole, isSelf, field)) {
            return #err("Role '" # requestingRole # "' is not permitted to update field '" # field # "'");
          };
        };
        // Apply updates
        let updated : User = {
          existing with
          name       = switch (upd.name)       { case (?v) v;  case null existing.name };
          email      = switch (upd.email)      { case (?v) v;  case null existing.email };
          role       = switch (upd.role)       { case (?v) v;  case null existing.role };
          jobTitle   = switch (upd.jobTitle)   { case (?v) ?v; case null existing.jobTitle };
          department = switch (upd.department) { case (?v) ?v; case null existing.department };
          phone      = switch (upd.phone)      { case (?v) ?v; case null existing.phone };
          hourlyRate = switch (upd.hourlyRate) { case (?v) v;  case null existing.hourlyRate };
          salary     = switch (upd.salary)     { case (?v) v;  case null existing.salary };
          startDate  = switch (upd.startDate)  { case (?v) ?v; case null existing.startDate };
          skills     = switch (upd.skills)     { case (?v) v;  case null existing.skills };
          teamIds    = switch (upd.teamIds)    { case (?v) v;  case null existing.teamIds };
          isActive   = switch (upd.isActive)   { case (?v) v;  case null existing.isActive };
        };
        state.users.add(targetUserId, updated);
        #ok(updated)
      };
    }
  };

  /// Returns all fields the requesting role is allowed to edit for a given target user.
  public func getEditableFields(requestingRole : Text, isSelf : Bool) : [Text] {
    let allFields = [
      "name", "email", "role", "jobTitle", "department", "phone",
      "hourlyRate", "salary", "startDate", "skills", "teamIds", "isActive",
    ];
    allFields.filter(func(f) { canEditField(requestingRole, isSelf, f) })
  };

  /// Role-checked update — thin wrapper around updateFields that returns a UserView.
  /// Enforces that the caller is allowed to modify the target user before applying changes.
  public func updateUserWithRole(
    state            : State,
    targetUserId     : Text,
    upd              : UserFieldUpdates,
    requestingRole   : Text,
    requestingUserId : Text,
  ) : { #ok : UserView; #err : Text } {
    switch (updateFields(state, targetUserId, requestingUserId, requestingRole, upd)) {
      case (#err(e)) { #err(e) };
      case (#ok(_)) {
        switch (getView(state, targetUserId, requestingRole)) {
          case (?view) { #ok(view) };
          case null    { #err("User not found after update") };
        }
      };
    }
  };

}
