// ─────────────────────────────────────────────────────────────────────────────
// BQE CSV Parser & Validation Engine
// Handles import of all 5 BQE Core data domains from CSV/Excel exports
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BQEActivity,
  BQEActual,
  BQEAllocation,
  BQEBudget,
  BQEDataMart,
  BQEImportDomain,
  BQEPhase,
  BQEProject,
  BQEResource,
  BQETask,
  BQEValidationError,
} from "./bqeTypes";

// ── Field mapping dictionaries ────────────────────────────────────────────────
// Maps common BQE Core CSV column header variants → internal field names

export const FIELD_MAPPINGS: Record<BQEImportDomain, Record<string, string>> = {
  resources: {
    // Employee ID variants
    "employee id": "employeeId",
    "emp id": "employeeId",
    employeeid: "employeeId",
    "resource id": "employeeId",
    resourceid: "employeeId",
    "staff id": "employeeId",
    id: "employeeId",
    // Name variants
    "employee name": "name",
    name: "name",
    "full name": "name",
    "resource name": "name",
    "staff name": "name",
    "display name": "name",
    // Role variants
    role: "role",
    "job title": "role",
    title: "role",
    position: "role",
    "job role": "role",
    // Skills
    skills: "skills",
    "skill set": "skills",
    competencies: "skills",
    certifications: "skills",
    // Hours
    "standard hours per week": "standardHoursPerWeek",
    "standard hours": "standardHoursPerWeek",
    "weekly hours": "standardHoursPerWeek",
    "hours per week": "standardHoursPerWeek",
    "std hours": "standardHoursPerWeek",
    // Rates
    "cost rate": "costRate",
    cost: "costRate",
    "internal rate": "costRate",
    "bill rate": "billRate",
    "billing rate": "billRate",
    "charge rate": "billRate",
    rate: "billRate",
    // Calendar
    calendar: "calendar",
    "work calendar": "calendar",
    schedule: "calendar",
  },

  activities: {
    // Activity ID
    "activity id": "activityId",
    activityid: "activityId",
    "activity code": "activityId",
    code: "activityId",
    id: "activityId",
    // Name
    "activity name": "name",
    name: "name",
    description: "name",
    "activity description": "name",
    // Skill tags
    "skill tags": "skillTags",
    skills: "skillTags",
    tags: "skillTags",
    "required skills": "skillTags",
    // Rates
    "cost rate": "costRate",
    cost: "costRate",
    "bill rate": "billRate",
    "billing rate": "billRate",
    rate: "billRate",
    // Min hours
    "min hours": "minHours",
    "minimum hours": "minHours",
    "min hrs": "minHours",
  },

  allocations: {
    // Allocation ID
    "allocation id": "allocationId",
    allocationid: "allocationId",
    id: "allocationId",
    // Project
    "project id": "projectId",
    projectid: "projectId",
    project: "projectId",
    "project code": "projectId",
    // Activity
    "activity id": "activityId",
    activityid: "activityId",
    activity: "activityId",
    "activity code": "activityId",
    // Resource
    "resource id": "resourceId",
    resourceid: "resourceId",
    "employee id": "resourceId",
    employeeid: "resourceId",
    resource: "resourceId",
    // Dates
    "start date": "startDate",
    startdate: "startDate",
    "from date": "startDate",
    "end date": "endDate",
    enddate: "endDate",
    "to date": "endDate",
    // Hours
    "allocated hours": "allocatedHours",
    "alloc hours": "allocatedHours",
    hours: "allocatedHours",
    "remaining hours": "remainingHours",
    remaining: "remainingHours",
    "rem hours": "remainingHours",
    // PTO driven
    "pto driven": "ptoDriven",
    pto: "ptoDriven",
    "auto pto": "ptoDriven",
  },

  actuals: {
    // Time entry ID
    "time entry id": "timeEntryId",
    timeentryid: "timeEntryId",
    "entry id": "timeEntryId",
    id: "timeEntryId",
    // Resource
    "resource id": "resourceId",
    resourceid: "resourceId",
    "employee id": "resourceId",
    employeeid: "resourceId",
    // Project
    "project id": "projectId",
    projectid: "projectId",
    project: "projectId",
    "project code": "projectId",
    // Activity
    "activity id": "activityId",
    activityid: "activityId",
    activity: "activityId",
    "activity code": "activityId",
    // Date
    date: "date",
    "entry date": "date",
    "work date": "date",
    "time date": "date",
    // Hours
    "hours logged": "hoursLogged",
    hours: "hoursLogged",
    duration: "hoursLogged",
    "actual hours": "hoursLogged",
    // Billable
    billable: "billable",
    "is billable": "billable",
    bill: "billable",
    billed: "billable",
  },

  projects: {
    // Project ID
    "project id": "projectId",
    projectid: "projectId",
    "project code": "projectId",
    code: "projectId",
    id: "projectId",
    // Name
    "project name": "name",
    name: "name",
    "project title": "name",
    // Budget fields
    "total budget": "totalBudget",
    budget: "totalBudget",
    "contract amount": "totalBudget",
    "labor budget": "laborBudget",
    labor: "laborBudget",
    "expense budget": "expenseBudget",
    "expenses budget": "expenseBudget",
    "billed to date": "billedToDate",
    billed: "billedToDate",
    invoiced: "billedToDate",
    "remaining budget": "remainingBudget",
    remaining: "remainingBudget",
  },
};

// ── Core CSV parser ───────────────────────────────────────────────────────────

/** RFC 4180 compliant CSV parser supporting quoted fields with embedded commas/newlines */
export function parseCSVText(text: string): string[][] {
  const rows: string[][] = [];
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  let pos = 0;

  while (pos < lines.length) {
    const row: string[] = [];
    while (pos < lines.length) {
      if (lines[pos] === '"') {
        // Quoted field
        pos++; // skip opening quote
        let field = "";
        while (pos < lines.length) {
          if (lines[pos] === '"') {
            if (lines[pos + 1] === '"') {
              field += '"';
              pos += 2;
            } else {
              pos++; // skip closing quote
              break;
            }
          } else {
            field += lines[pos];
            pos++;
          }
        }
        row.push(field);
      } else {
        // Unquoted field — read until comma or newline
        let field = "";
        while (
          pos < lines.length &&
          lines[pos] !== "," &&
          lines[pos] !== "\n"
        ) {
          field += lines[pos];
          pos++;
        }
        row.push(field.trim());
      }

      if (pos < lines.length && lines[pos] === ",") {
        pos++; // skip comma, continue row
      } else {
        break; // newline or EOF
      }
    }

    if (pos < lines.length && lines[pos] === "\n") {
      pos++; // skip newline
    }

    if (row.length > 0 && !(row.length === 1 && row[0] === "")) {
      rows.push(row);
    }
  }

  return rows;
}

// ── Header auto-mapping ───────────────────────────────────────────────────────

/** Returns a map of { columnIndex (as string) → internalField } */
export function autoMapHeaders(
  headers: string[],
  domain: BQEImportDomain,
): Record<string, string> {
  const mapping = FIELD_MAPPINGS[domain];
  const result: Record<string, string> = {};

  headers.forEach((header, idx) => {
    const normalized = header.trim().toLowerCase();
    if (mapping[normalized]) {
      result[String(idx)] = mapping[normalized];
    }
  });

  return result;
}

// ── Row validation ────────────────────────────────────────────────────────────

const REQUIRED_FIELDS: Record<BQEImportDomain, string[]> = {
  resources: ["employeeId", "name", "role", "standardHoursPerWeek", "billRate"],
  activities: ["activityId", "name", "billRate"],
  allocations: [
    "allocationId",
    "projectId",
    "resourceId",
    "startDate",
    "endDate",
    "allocatedHours",
  ],
  actuals: ["timeEntryId", "resourceId", "projectId", "date", "hoursLogged"],
  projects: ["projectId", "name"],
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOOSE_DATE_RE = /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/;

function normalizeDate(raw: string): string | null {
  if (!raw) return null;
  if (ISO_DATE_RE.test(raw)) return raw;
  // Try MM/DD/YYYY or MM-DD-YYYY
  if (LOOSE_DATE_RE.test(raw)) {
    const parts = raw.split(/[\/\-]/);
    if (parts.length === 3) {
      const [m, d, y] = parts;
      const year = y.length === 2 ? `20${y}` : y;
      return `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }
  return null;
}

export function validateRow(
  row: Record<string, string>,
  domain: BQEImportDomain,
  rowIndex: number,
): BQEValidationError[] {
  const errors: BQEValidationError[] = [];
  const required = REQUIRED_FIELDS[domain] ?? [];

  for (const field of required) {
    if (!row[field] || row[field].trim() === "") {
      errors.push({
        domain,
        row: rowIndex,
        field,
        message: `Required field "${field}" is missing or empty`,
        severity: "error",
      });
    }
  }

  // Type checks
  const numericFields: Partial<Record<BQEImportDomain, string[]>> = {
    resources: ["standardHoursPerWeek", "costRate", "billRate"],
    activities: ["costRate", "billRate", "minHours"],
    allocations: ["allocatedHours", "remainingHours"],
    actuals: ["hoursLogged"],
    projects: [
      "totalBudget",
      "laborBudget",
      "expenseBudget",
      "billedToDate",
      "remainingBudget",
    ],
  };

  const dateFields: Partial<Record<BQEImportDomain, string[]>> = {
    allocations: ["startDate", "endDate"],
    actuals: ["date"],
  };

  for (const field of numericFields[domain] ?? []) {
    if (row[field] !== undefined && row[field] !== "") {
      const val = Number.parseFloat(row[field]);
      if (Number.isNaN(val)) {
        errors.push({
          domain,
          row: rowIndex,
          field,
          message: `"${field}" must be a number, got "${row[field]}"`,
          severity: "error",
        });
      } else if (val < 0) {
        errors.push({
          domain,
          row: rowIndex,
          field,
          message: `"${field}" must be non-negative`,
          severity: "warning",
        });
      }
    }
  }

  for (const field of dateFields[domain] ?? []) {
    if (row[field] !== undefined && row[field] !== "") {
      const normalized = normalizeDate(row[field]);
      if (!normalized) {
        errors.push({
          domain,
          row: rowIndex,
          field,
          message: `"${field}" is not a valid date. Use YYYY-MM-DD format`,
          severity: "error",
        });
      }
    }
  }

  return errors;
}

// ── Snapshot ID generator ─────────────────────────────────────────────────────

export function generateSnapshotId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `BQE-${ts}-${rand}`;
}

// ── Rollback helper ───────────────────────────────────────────────────────────

export function rollbackImport(
  snapshot: BQEDataMart | null,
): BQEDataMart | null {
  return snapshot;
}

// ── Domain parsers ────────────────────────────────────────────────────────────

function rowToRecord(
  headers: string[],
  values: string[],
  headerMap: Record<string, string>,
): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((_, idx) => {
    const internalField = headerMap[String(idx)];
    if (internalField) {
      record[internalField] = values[idx] ?? "";
    }
  });
  return record;
}

export function parseResourcesCSV(text: string): {
  resources: BQEResource[];
  errors: BQEValidationError[];
} {
  const rows = parseCSVText(text);
  if (rows.length < 2) return { resources: [], errors: [] };

  const [headerRow, ...dataRows] = rows;
  const headerMap = autoMapHeaders(headerRow, "resources");
  const resources: BQEResource[] = [];
  const allErrors: BQEValidationError[] = [];

  dataRows.forEach((values, i) => {
    const rowIndex = i + 2; // 1-indexed, +1 for header
    const record = rowToRecord(headerRow, values, headerMap);
    const errs = validateRow(record, "resources", rowIndex);
    allErrors.push(...errs);

    if (errs.filter((e) => e.severity === "error").length === 0) {
      resources.push({
        employeeId: record.employeeId ?? `res_${rowIndex}`,
        name: record.name ?? "Unknown",
        role: record.role ?? "Staff",
        skills: record.skills
          ? record.skills
              .split(/[;,|]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        standardHoursPerWeek:
          Number.parseFloat(record.standardHoursPerWeek) || 40,
        costRate: Number.parseFloat(record.costRate) || 0,
        billRate: Number.parseFloat(record.billRate) || 0,
        calendar: record.calendar || "US Standard",
        ptoBlocks: [],
        importedAt: new Date().toISOString(),
      });
    }
  });

  return { resources, errors: allErrors };
}

export function parseActivitiesCSV(text: string): {
  activities: BQEActivity[];
  errors: BQEValidationError[];
} {
  const rows = parseCSVText(text);
  if (rows.length < 2) return { activities: [], errors: [] };

  const [headerRow, ...dataRows] = rows;
  const headerMap = autoMapHeaders(headerRow, "activities");
  const activities: BQEActivity[] = [];
  const allErrors: BQEValidationError[] = [];

  dataRows.forEach((values, i) => {
    const rowIndex = i + 2;
    const record = rowToRecord(headerRow, values, headerMap);
    const errs = validateRow(record, "activities", rowIndex);
    allErrors.push(...errs);

    if (errs.filter((e) => e.severity === "error").length === 0) {
      activities.push({
        activityId: record.activityId ?? `act_${rowIndex}`,
        name: record.name ?? "Unknown Activity",
        skillTags: record.skillTags
          ? record.skillTags
              .split(/[;,|]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        costRate: Number.parseFloat(record.costRate) || 0,
        billRate: Number.parseFloat(record.billRate) || 0,
        minHours: Number.parseFloat(record.minHours) || 0,
        customFields: {},
      });
    }
  });

  return { activities, errors: allErrors };
}

export function parseAllocationsCSV(text: string): {
  allocations: BQEAllocation[];
  errors: BQEValidationError[];
} {
  const rows = parseCSVText(text);
  if (rows.length < 2) return { allocations: [], errors: [] };

  const [headerRow, ...dataRows] = rows;
  const headerMap = autoMapHeaders(headerRow, "allocations");
  const allocations: BQEAllocation[] = [];
  const allErrors: BQEValidationError[] = [];

  dataRows.forEach((values, i) => {
    const rowIndex = i + 2;
    const record = rowToRecord(headerRow, values, headerMap);
    const errs = validateRow(record, "allocations", rowIndex);
    allErrors.push(...errs);

    if (errs.filter((e) => e.severity === "error").length === 0) {
      const startDate = normalizeDate(record.startDate) ?? record.startDate;
      const endDate = normalizeDate(record.endDate) ?? record.endDate;
      allocations.push({
        allocationId: record.allocationId ?? `alloc_${rowIndex}`,
        projectId: record.projectId ?? "",
        activityId: record.activityId ?? "",
        resourceId: record.resourceId ?? "",
        startDate,
        endDate,
        allocatedHours: Number.parseFloat(record.allocatedHours) || 0,
        remainingHours: Number.parseFloat(record.remainingHours) || 0,
        ptoDriven:
          record.ptoDriven?.toLowerCase() === "true" ||
          record.ptoDriven === "1",
      });
    }
  });

  return { allocations, errors: allErrors };
}

export function parseActualsCSV(text: string): {
  actuals: BQEActual[];
  errors: BQEValidationError[];
} {
  const rows = parseCSVText(text);
  if (rows.length < 2) return { actuals: [], errors: [] };

  const [headerRow, ...dataRows] = rows;
  const headerMap = autoMapHeaders(headerRow, "actuals");
  const actuals: BQEActual[] = [];
  const allErrors: BQEValidationError[] = [];

  dataRows.forEach((values, i) => {
    const rowIndex = i + 2;
    const record = rowToRecord(headerRow, values, headerMap);
    const errs = validateRow(record, "actuals", rowIndex);
    allErrors.push(...errs);

    if (errs.filter((e) => e.severity === "error").length === 0) {
      const date = normalizeDate(record.date) ?? record.date;
      actuals.push({
        timeEntryId: record.timeEntryId ?? `te_${rowIndex}`,
        resourceId: record.resourceId ?? "",
        projectId: record.projectId ?? "",
        activityId: record.activityId ?? "",
        date,
        hoursLogged: Number.parseFloat(record.hoursLogged) || 0,
        billable:
          record.billable?.toLowerCase() === "true" ||
          record.billable === "1" ||
          record.billable?.toLowerCase() === "yes",
      });
    }
  });

  return { actuals, errors: allErrors };
}

export function parseProjectsCSV(text: string): {
  projects: BQEProject[];
  errors: BQEValidationError[];
} {
  const rows = parseCSVText(text);
  if (rows.length < 2) return { projects: [], errors: [] };

  const [headerRow, ...dataRows] = rows;
  const headerMap = autoMapHeaders(headerRow, "projects");
  const projects: BQEProject[] = [];
  const allErrors: BQEValidationError[] = [];

  dataRows.forEach((values, i) => {
    const rowIndex = i + 2;
    const record = rowToRecord(headerRow, values, headerMap);
    const errs = validateRow(record, "projects", rowIndex);
    allErrors.push(...errs);

    if (errs.filter((e) => e.severity === "error").length === 0) {
      const totalBudget = Number.parseFloat(record.totalBudget) || 0;
      const laborBudget =
        Number.parseFloat(record.laborBudget) || totalBudget * 0.8;
      const expenseBudget =
        Number.parseFloat(record.expenseBudget) || totalBudget * 0.2;
      const billedToDate = Number.parseFloat(record.billedToDate) || 0;
      const budgets: BQEBudget = {
        totalBudget,
        laborBudget,
        expenseBudget,
        billedToDate,
        remainingBudget:
          Number.parseFloat(record.remainingBudget) ||
          totalBudget - billedToDate,
      };

      projects.push({
        projectId: record.projectId ?? `proj_${rowIndex}`,
        name: record.name ?? "Unnamed Project",
        phases: [],
        tasks: [],
        budgets,
        importedAt: new Date().toISOString(),
      });
    }
  });

  return { projects, errors: allErrors };
}

// Re-export normalizeDate for use in parsers that need it
export { normalizeDate };

// ── Template CSV generators (for download) ────────────────────────────────────

export const CSV_TEMPLATES: Record<BQEImportDomain, string> = {
  resources: [
    "Employee ID,Employee Name,Role,Skills,Standard Hours Per Week,Cost Rate,Bill Rate,Calendar",
    "EMP001,Jane Smith,Architect,AutoCAD;Revit;BIM,40,85,150,US Standard",
    "EMP002,John Lee,Senior Engineer,Structural;ETABS,40,90,165,US Standard",
  ].join("\n"),

  activities: [
    "Activity ID,Activity Name,Skill Tags,Cost Rate,Bill Rate,Min Hours",
    "SD,Schematic Design,AutoCAD;Revit,85,145,8",
    "DD,Design Development,Revit;BIM,90,155,8",
  ].join("\n"),

  allocations: [
    "Allocation ID,Project ID,Activity ID,Resource ID,Start Date,End Date,Allocated Hours,Remaining Hours",
    "ALLOC001,PROJ001,SD,EMP001,2025-01-06,2025-03-28,320,120",
  ].join("\n"),

  actuals: [
    "Time Entry ID,Resource ID,Project ID,Activity ID,Date,Hours Logged,Billable",
    "TE001,EMP001,PROJ001,SD,2025-01-06,8,true",
  ].join("\n"),

  projects: [
    "Project ID,Project Name,Total Budget,Labor Budget,Expense Budget,Billed To Date,Remaining Budget",
    "PROJ001,Office Renovation,250000,200000,50000,75000,175000",
  ].join("\n"),
};
