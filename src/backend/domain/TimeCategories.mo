import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Int "mo:core/Int";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type TimeCategory = {
    id              : Text;
    firmId          : Text;
    name            : Text;
    code            : Text;
    description     : Text;
    isBillable      : Bool;
    isSystemDefined : Bool;
    color           : Text;
    icon            : Text;
    isActive        : Bool;
    createdBy       : Text;
    createdAt       : Int;
    updatedAt       : Int;
  };

  public type TimeCategoryEntry = {
    id         : Text;
    categoryId : Text;
    userId     : Text;
    firmId     : Text;
    date       : Int;
    hours      : Float;
    notes      : Text;
    weekNumber : Int;
    year       : Int;
    createdAt  : Int;
    updatedAt  : Int;
  };

  public type CategorySummary = {
    categoryId       : Text;
    categoryName     : Text;
    totalHours       : Float;
    entryCount       : Nat;
    billableHours    : Float;
    nonBillableHours : Float;
  };

  public type State = {
    categories : Map.Map<Text, TimeCategory>;
    entries    : Map.Map<Text, TimeCategoryEntry>;
  };

  // ── Seed Data ──────────────────────────────────────────────────────────

  public func initState() : State {
    let s : State = {
      categories = Map.empty<Text, TimeCategory>();
      entries    = Map.empty<Text, TimeCategoryEntry>();
    };
    let now = Time.now();

    // System-defined categories for demo firm — industry-neutral defaults
    s.categories.add("cat-pm", {
      id              = "cat-pm";
      firmId          = "firm-1";
      name            = "Project Management";
      code            = "PM";
      description     = "Project planning, coordination, status reporting, and stakeholder management";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#3B82F6";
      icon            = "clipboard-list";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-meetings", {
      id              = "cat-meetings";
      firmId          = "firm-1";
      name            = "Client Meetings";
      code            = "MEET";
      description     = "Client calls, presentations, workshops, and site meetings";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#10B981";
      icon            = "users";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-research", {
      id              = "cat-research";
      firmId          = "firm-1";
      name            = "Research & Analysis";
      code            = "RES";
      description     = "Research, data analysis, benchmarking, and technical investigation";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#8B5CF6";
      icon            = "search";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-docs", {
      id              = "cat-docs";
      firmId          = "firm-1";
      name            = "Documentation";
      code            = "DOCS";
      description     = "Writing, editing, and managing project documents and reports";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#F59E0B";
      icon            = "document-text";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-qa", {
      id              = "cat-qa";
      firmId          = "firm-1";
      name            = "Review & Quality Assurance";
      code            = "QA";
      description     = "Peer reviews, quality checks, audits, and approval cycles";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#EF4444";
      icon            = "badge-check";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-internal", {
      id              = "cat-internal";
      firmId          = "firm-1";
      name            = "Internal Meetings";
      code            = "INTL";
      description     = "Team syncs, all-hands, internal standups, and firm-wide meetings";
      isBillable      = false;
      isSystemDefined = true;
      color           = "#6B7280";
      icon            = "office-building";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-training", {
      id              = "cat-training";
      firmId          = "firm-1";
      name            = "Training & Development";
      code            = "TRAIN";
      description     = "Professional development, certifications, and skills training";
      isBillable      = false;
      isSystemDefined = true;
      color           = "#6366F1";
      icon            = "academic-cap";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-bizdev", {
      id              = "cat-bizdev";
      firmId          = "firm-1";
      name            = "Business Development";
      code            = "BIZDEV";
      description     = "Proposals, client prospecting, RFPs, and business growth activities";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#10B981";
      icon            = "chart-bar";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-admin", {
      id              = "cat-admin";
      firmId          = "firm-1";
      name            = "Administrative";
      code            = "ADMIN";
      description     = "General administrative tasks, office management, and compliance activities";
      isBillable      = false;
      isSystemDefined = true;
      color           = "#9CA3AF";
      icon            = "briefcase";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-travel", {
      id              = "cat-travel";
      firmId          = "firm-1";
      name            = "Travel";
      code            = "TRAVEL";
      description     = "Travel time for client visits, site inspections, and business trips";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#0EA5E9";
      icon            = "paper-airplane";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-technical", {
      id              = "cat-technical";
      firmId          = "firm-1";
      name            = "Technical Work";
      code            = "TECH";
      description     = "Hands-on technical execution, analysis, design, or implementation work";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#D97706";
      icon            = "chip";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-deliverable", {
      id              = "cat-deliverable";
      firmId          = "firm-1";
      name            = "Deliverable Preparation";
      code            = "DELIV";
      description     = "Assembling, formatting, and finalizing client-facing deliverables";
      isBillable      = true;
      isSystemDefined = true;
      color           = "#EC4899";
      icon            = "inbox-in";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });
    s.categories.add("cat-other", {
      id              = "cat-other";
      firmId          = "firm-1";
      name            = "Other";
      code            = "OTHER";
      description     = "Miscellaneous work not covered by other categories";
      isBillable      = false;
      isSystemDefined = true;
      color           = "#6B7280";
      icon            = "dots-horizontal";
      isActive        = true;
      createdBy       = "system";
      createdAt       = now;
      updatedAt       = now;
    });

    // Demo category entries — current week (week 15 of 2026)
    s.entries.add("tce-1", {
      id         = "tce-1";
      categoryId = "cat-admin";
      userId     = "user-admin-1";
      firmId     = "firm-1";
      date       = now;
      hours      = 2.0;
      notes      = "Weekly team sync and email management";
      weekNumber = 15;
      year       = 2026;
      createdAt  = now;
      updatedAt  = now;
    });
    s.entries.add("tce-2", {
      id         = "tce-2";
      categoryId = "cat-bizdev";
      userId     = "user-admin-1";
      firmId     = "firm-1";
      date       = now;
      hours      = 3.5;
      notes      = "Prepared proposal for Riverside Medical expansion project";
      weekNumber = 15;
      year       = 2026;
      createdAt  = now;
      updatedAt  = now;
    });
    s.entries.add("tce-3", {
      id         = "tce-3";
      categoryId = "cat-training";
      userId     = "user-staff-1";
      firmId     = "firm-1";
      date       = now;
      hours      = 4.0;
      notes      = "LEED Green Associate certification study and practice exam";
      weekNumber = 15;
      year       = 2026;
      createdAt  = now;
      updatedAt  = now;
    });
    s.entries.add("tce-4", {
      id         = "tce-4";
      categoryId = "cat-admin";
      userId     = "user-staff-1";
      firmId     = "firm-1";
      date       = now;
      hours      = 1.0;
      notes      = "Timesheet submission and expense report preparation";
      weekNumber = 15;
      year       = 2026;
      createdAt  = now;
      updatedAt  = now;
    });
    s.entries.add("tce-5", {
      id         = "tce-5";
      categoryId = "cat-internal";
      userId     = "user-pm-1";
      firmId     = "firm-1";
      date       = now;
      hours      = 2.5;
      notes      = "Updated project management templates and onboarding docs";
      weekNumber = 15;
      year       = 2026;
      createdAt  = now;
      updatedAt  = now;
    });

    s
  };

  // ── Category CRUD ──────────────────────────────────────────────────────

  public func createCategory(
    state : State,
    req : {
      firmId      : Text;
      name        : Text;
      code        : Text;
      description : Text;
      isBillable  : Bool;
      color       : Text;
      icon        : Text;
      createdBy   : Text;
    },
  ) : { #ok : TimeCategory; #err : Text } {
    let id = "cat-" # req.firmId # "-" # req.code;
    switch (state.categories.get(id)) {
      case (?_) { #err("Category with code " # req.code # " already exists") };
      case null {
        let now = Time.now();
        let cat : TimeCategory = {
          id              = id;
          firmId          = req.firmId;
          name            = req.name;
          code            = req.code;
          description     = req.description;
          isBillable      = req.isBillable;
          isSystemDefined = false;
          color           = req.color;
          icon            = req.icon;
          isActive        = true;
          createdBy       = req.createdBy;
          createdAt       = now;
          updatedAt       = now;
        };
        state.categories.add(id, cat);
        #ok(cat)
      };
    }
  };

  public func updateCategory(
    state : State,
    id : Text,
    updates : {
      name        : ?Text;
      description : ?Text;
      isBillable  : ?Bool;
      color       : ?Text;
      icon        : ?Text;
      isActive    : ?Bool;
    },
  ) : { #ok : TimeCategory; #err : Text } {
    switch (state.categories.get(id)) {
      case null { #err("Category not found: " # id) };
      case (?cat) {
        let updated : TimeCategory = {
          cat with
          name        = switch (updates.name)        { case (?v) v; case null cat.name        };
          description = switch (updates.description) { case (?v) v; case null cat.description };
          isBillable  = switch (updates.isBillable)  { case (?v) v; case null cat.isBillable  };
          color       = switch (updates.color)       { case (?v) v; case null cat.color       };
          icon        = switch (updates.icon)        { case (?v) v; case null cat.icon        };
          isActive    = switch (updates.isActive)    { case (?v) v; case null cat.isActive    };
          updatedAt   = Time.now();
        };
        state.categories.add(id, updated);
        #ok(updated)
      };
    }
  };

  /// Deactivate a category — sets isActive = false instead of deleting.
  /// System-defined categories cannot be deactivated.
  public func deleteCategory(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.categories.get(id)) {
      case null { #err("Category not found: " # id) };
      case (?cat) {
        if (cat.isSystemDefined) {
          #err("Cannot delete system-defined category")
        } else {
          state.categories.add(id, { cat with isActive = false });
          #ok
        }
      };
    }
  };

  public func getCategory(state : State, id : Text) : ?TimeCategory {
    state.categories.get(id)
  };

  public func listCategoriesByFirm(state : State, firmId : Text) : [TimeCategory] {
    let result = List.empty<TimeCategory>();
    for ((_, cat) in state.categories.entries()) {
      if (cat.firmId == firmId) { result.add(cat) };
    };
    result.toArray()
  };

  public func listActiveCategories(state : State, firmId : Text) : [TimeCategory] {
    let result = List.empty<TimeCategory>();
    for ((_, cat) in state.categories.entries()) {
      if (cat.firmId == firmId and cat.isActive) { result.add(cat) };
    };
    result.toArray()
  };

  // ── Entry CRUD ─────────────────────────────────────────────────────────

  public func createCategoryEntry(
    state : State,
    req : {
      categoryId : Text;
      userId     : Text;
      firmId     : Text;
      date       : Int;
      hours      : Float;
      notes      : Text;
      weekNumber : Int;
      year       : Int;
    },
  ) : { #ok : TimeCategoryEntry; #err : Text } {
    if (req.notes == "") {
      return #err("Notes are required for non-project time entries");
    };
    if (req.hours <= 0.0) {
      return #err("Hours must be greater than zero");
    };
    switch (state.categories.get(req.categoryId)) {
      case null { #err("Category not found: " # req.categoryId) };
      case (?_) {
        let now = Time.now();
        let id = "tce-" # req.userId # "-" # req.categoryId # "-" # now.toText();
        let entry : TimeCategoryEntry = {
          id         = id;
          categoryId = req.categoryId;
          userId     = req.userId;
          firmId     = req.firmId;
          date       = req.date;
          hours      = req.hours;
          notes      = req.notes;
          weekNumber = req.weekNumber;
          year       = req.year;
          createdAt  = now;
          updatedAt  = now;
        };
        state.entries.add(id, entry);
        #ok(entry)
      };
    }
  };

  public func updateCategoryEntry(
    state : State,
    id : Text,
    updates : {
      hours : ?Float;
      notes : ?Text;
    },
  ) : { #ok : TimeCategoryEntry; #err : Text } {
    switch (state.entries.get(id)) {
      case null { #err("Entry not found: " # id) };
      case (?entry) {
        let newNotes = switch (updates.notes) { case (?v) v; case null entry.notes };
        if (newNotes == "") {
          return #err("Notes are required for non-project time entries");
        };
        let newHours = switch (updates.hours) { case (?v) v; case null entry.hours };
        if (newHours <= 0.0) {
          return #err("Hours must be greater than zero");
        };
        let updated : TimeCategoryEntry = {
          entry with
          hours     = newHours;
          notes     = newNotes;
          updatedAt = Time.now();
        };
        state.entries.add(id, updated);
        #ok(updated)
      };
    }
  };

  public func deleteCategoryEntry(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.entries.get(id)) {
      case null { #err("Entry not found: " # id) };
      case (?_) {
        state.entries.remove(id);
        #ok
      };
    }
  };

  public func getCategoryEntry(state : State, id : Text) : ?TimeCategoryEntry {
    state.entries.get(id)
  };

  public func listCategoryEntriesByUser(
    state : State,
    userId : Text,
    weekNumber : Int,
    year : Int,
  ) : [TimeCategoryEntry] {
    let result = List.empty<TimeCategoryEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.userId == userId and e.weekNumber == weekNumber and e.year == year) {
        result.add(e);
      };
    };
    result.toArray()
  };

  public func listCategoryEntriesByFirm(
    state : State,
    firmId : Text,
    weekNumber : Int,
    year : Int,
  ) : [TimeCategoryEntry] {
    let result = List.empty<TimeCategoryEntry>();
    for ((_, e) in state.entries.entries()) {
      if (e.firmId == firmId and e.weekNumber == weekNumber and e.year == year) {
        result.add(e);
      };
    };
    result.toArray()
  };

  public func getCategorySummary(
    state : State,
    firmId : Text,
    startDate : Int,
    endDate : Int,
  ) : [CategorySummary] {
    // Accumulate totals per categoryId
    let totals = Map.empty<Text, { hours : Float; count : Nat }>();
    for ((_, e) in state.entries.entries()) {
      if (e.firmId == firmId and e.date >= startDate and e.date <= endDate) {
        let prev = switch (totals.get(e.categoryId)) {
          case (?v) v;
          case null  (({ hours = 0.0; count = 0 } : { hours : Float; count : Nat }));
        };
        totals.add(e.categoryId, { hours = prev.hours + e.hours; count = prev.count + 1 });
      };
    };

    let result = List.empty<CategorySummary>();
    for ((catId, agg) in totals.entries()) {
      let (catName, isBillable) = switch (state.categories.get(catId)) {
        case (?cat) (cat.name, cat.isBillable);
        case null   (catId, false);
      };
      let billableHours    = if (isBillable) agg.hours else 0.0;
      let nonBillableHours = if (isBillable) 0.0 else agg.hours;
      result.add({
        categoryId    = catId;
        categoryName     = catName;
        totalHours       = agg.hours;
        entryCount       = agg.count;
        billableHours;
        nonBillableHours;
      });
    };
    result.toArray()
  };

}
