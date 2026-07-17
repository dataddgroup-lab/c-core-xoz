/**
 * useBackendService.ts
 *
 * The ONLY place that calls the real ICP canister backend.
 * All write operations in the app MUST go through this hook.
 *
 * Pattern for every function:
 *   1. Call backend actor method
 *   2. If result.__kind__ === "err", throw with the error message
 *   3. Return the ok value
 *
 * The UI store (appStore) is updated optimistically by the caller AFTER
 * the backend confirms success — never before.
 *
 * Phase 14-15: All backend calls wrapped in try/catch with typed errors.
 * Error codes: CANISTER_ERROR, VALIDATION_FAILED, PERMISSION_DENIED, PRECONDITION_FAILED
 */

import { createActor } from "@/backend";
import type {
  ApprovalRequest,
  DemoAnalyticsSummary,
  DemoSession,
  Expense,
  FirmPattern,
  FirmSettings,
  MemoryEvolutionPhase,
  PTORequest,
  PlaybookEntry,
  Project,
  ResourceAllocation,
  RollbackToken,
  SystemHealth,
  TimeEntry,
  User,
  UserPreferences,
  WorkflowBinding,
  WorkflowIntentObject,
  WorkflowIntentObject__1,
  WriteResult,
} from "@/backend";
import { ExpenseCategory, ExpenseStatus, PTOStatus, PTOType } from "@/backend";
import { useActor } from "@caffeineai/core-infrastructure";

// ── Re-export backend types for consumers ─────────────────────────────────────
export type {
  ApprovalRequest,
  DemoAnalyticsSummary,
  DemoSession,
  Expense,
  FirmPattern,
  FirmSettings,
  MemoryEvolutionPhase,
  PTORequest,
  PlaybookEntry,
  Project,
  ResourceAllocation,
  RollbackToken,
  SystemHealth,
  TimeEntry,
  User,
  UserPreferences,
  WorkflowBinding,
  WorkflowIntentObject,
  WriteResult,
};
export { ExpenseCategory, ExpenseStatus, PTOStatus, PTOType };

// ── Error types ────────────────────────────────────────────────────────────────

export type BackendErrorCode =
  | "CANISTER_ERROR"
  | "VALIDATION_FAILED"
  | "PERMISSION_DENIED"
  | "PRECONDITION_FAILED"
  | "NOT_FOUND";

export class BackendError extends Error {
  code: BackendErrorCode;
  canRetry: boolean;
  constructor(code: BackendErrorCode, message: string, canRetry = false) {
    super(message);
    this.code = code;
    this.canRetry = canRetry;
    this.name = "BackendError";
  }
}

// Universal error handler — works with WriteResult or simple { __kind__: "err"; err: string }
function throwFromResult(
  result: { __kind__: "err"; err: unknown } | { __kind__: "ok"; ok: unknown },
): never {
  const rawErr = (result as { __kind__: "err"; err: unknown }).err;
  if (typeof rawErr === "string") {
    throw new BackendError("CANISTER_ERROR", rawErr, true);
  }
  // Structured WriteResult error
  const err = rawErr as { code: string; canRetry: boolean; message: string };
  const code = (err.code ?? "").toUpperCase();
  if (code.includes("PERMISSION") || code.includes("FORBIDDEN")) {
    throw new BackendError("PERMISSION_DENIED", err.message, false);
  }
  if (code.includes("VALIDATION") || code.includes("INVALID")) {
    throw new BackendError("VALIDATION_FAILED", err.message, false);
  }
  if (code.includes("PRECONDITION") || code.includes("NOT_FOUND")) {
    throw new BackendError("PRECONDITION_FAILED", err.message, false);
  }
  throw new BackendError("CANISTER_ERROR", err.message, err.canRetry);
}

// ── Input shapes (simplified for Cara / page callers) ─────────────────────────

export interface TimeEntryInput {
  id?: string;
  projectId: string;
  userId: string;
  firmId: string;
  date: string;
  hours: number;
  billable: boolean;
  description: string; // mandatory notes field
  status?: string;
}

export interface ExpenseInput {
  id?: string;
  firmId: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  projectId?: string;
  status?: ExpenseStatus;
}

export interface PTOInput {
  id?: string;
  firmId: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  days: number;
  ptoType: PTOType;
  notes?: string;
}

export interface AllocationInput {
  firmId: string;
  projectId: string;
  userId: string;
  createdBy: string;
  allocatedHours: number;
  weeklyCapHours: number;
  role: string;
  notes: string;
  startDate: number;
  endDate?: number;
}

// ── Frontend validation helpers (Phase 14-15) ─────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateTimeEntryClient(input: {
  projectId?: string;
  hours?: number;
  date?: string;
  description?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.projectId?.trim()) errors.projectId = "Project is required.";
  if (!input.hours || input.hours <= 0)
    errors.hours = "Hours must be greater than 0.";
  if (input.hours && input.hours > 24)
    errors.hours = "Hours cannot exceed 24 in a single day.";
  if (!input.date?.trim()) errors.date = "Date is required.";
  if (!input.description?.trim())
    errors.description =
      "Notes are required — what did you work on? (PM uses this for billing)";
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateExpenseClient(input: {
  amount?: number;
  description?: string;
  category?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.amount || input.amount <= 0)
    errors.amount = "Amount must be greater than $0.";
  if (input.amount && input.amount > 50000)
    errors.amount = "Amount exceeds $50,000 — contact your Finance Controller.";
  if (!input.description?.trim())
    errors.description = "Description is required.";
  if (!input.category?.trim()) errors.category = "Category is required.";
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validatePTOClient(input: {
  ptoType?: string;
  startDate?: string;
  endDate?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.ptoType?.trim()) errors.ptoType = "PTO type is required.";
  if (!input.startDate?.trim()) errors.startDate = "Start date is required.";
  if (!input.endDate?.trim()) errors.endDate = "End date is required.";
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    errors.endDate = "End date must be on or after the start date.";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Thresholds for approval-gated workflows ───────────────────────────────────

export const APPROVAL_THRESHOLDS = {
  EXPENSE_HIGH_VALUE: 500, // > $500 triggers approval request
  PTO_LONG_LEAVE: 5, // > 5 days triggers approval request
  RESOURCE_HIGH_UTILIZATION: 80, // > 80% utilization triggers notice
};

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useBackendService() {
  const { actor, isFetching } = useActor(createActor);

  // ── Time Entries ──────────────────────────────────────────────────────────

  async function createTimeEntry(input: TimeEntryInput): Promise<TimeEntry> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const entry: TimeEntry = {
        id:
          input.id ?? `te-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        projectId: input.projectId,
        userId: input.userId,
        firmId: input.firmId,
        date: input.date,
        hours: input.hours,
        billable: input.billable,
        description: input.description,
        status: input.status ?? "draft",
        isArchived: false,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      };
      const result = await actor.createTimeEntry(entry);
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to create time entry — please try again.",
        true,
      );
    }
  }

  async function updateTimeEntry(entry: TimeEntry): Promise<TimeEntry> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.updateTimeEntry(entry);
      if (result.__kind__ === "err") throw new Error(result.err);
      return result.ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to update time entry.",
        true,
      );
    }
  }

  async function submitTimeEntry(entry: TimeEntry): Promise<TimeEntry> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.submitAndSyncTimeEntry(entry, entry.firmId);
      if (result.__kind__ === "err") throw new Error(result.err);
      return result.ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to submit time entry.",
        true,
      );
    }
  }

  async function getTimeEntriesByUser(userId: string): Promise<TimeEntry[]> {
    if (!actor) return [];
    return actor.getTimeEntriesByUser(userId);
  }

  async function getTimeEntriesByFirm(firmId: string): Promise<TimeEntry[]> {
    if (!actor) return [];
    return actor.getTimeEntriesByFirm(firmId);
  }

  // Cara-specific: create a time entry directly on behalf of a user
  async function caraCreateTimeEntry(
    input: TimeEntryInput,
  ): Promise<TimeEntry> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const entry: TimeEntry = {
        id:
          input.id ??
          `te-cara-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        projectId: input.projectId,
        userId: input.userId,
        firmId: input.firmId,
        date: input.date,
        hours: input.hours,
        billable: input.billable,
        description: input.description,
        status: input.status ?? "draft",
        isArchived: false,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      };
      const result = await actor.caraCreateTimeEntry(entry);
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to save time entry — please try again.",
        true,
      );
    }
  }

  // ── Expenses ──────────────────────────────────────────────────────────────

  async function createExpense(input: ExpenseInput): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const expense: Expense = {
        id:
          input.id ??
          `exp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        firmId: input.firmId,
        employeeId: input.employeeId,
        employeeName: input.employeeName,
        amount: input.amount,
        category: input.category,
        description: input.description,
        projectId: input.projectId,
        status: input.status ?? ExpenseStatus.Draft,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      };
      const result = await actor.createExpense(expense);
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to save expense — please try again.",
        true,
      );
    }
  }

  async function submitExpense(
    id: string,
    employeeEmail: string,
    employeeName: string,
    managerEmail: string,
    managerName: string,
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.submitExpense(
        id,
        employeeEmail,
        employeeName,
        managerEmail,
        managerName,
      );
      if (result.__kind__ === "err") throw new Error(result.err);
      return result.ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to submit expense.",
        true,
      );
    }
  }

  async function approveExpense(
    id: string,
    approverId: string,
    approverName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    callerRole = "admin",
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.approveExpenseByManager(
        id,
        approverId,
        approverName,
        notes,
        employeeEmail,
        employeeName,
        callerRole,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to approve expense.",
        true,
      );
    }
  }

  async function rejectExpense(
    id: string,
    approverId: string,
    approverName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    _callerRole = "admin",
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.rejectExpenseByManager(
        id,
        approverId,
        approverName,
        notes,
        employeeEmail,
        employeeName,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to reject expense.",
        true,
      );
    }
  }

  async function listExpensesByFirm(
    firmId: string,
    requestingRole?: string,
    requestingUserId?: string,
  ): Promise<Expense[]> {
    if (!actor) return [];
    try {
      return await actor.listExpensesByFirm(
        firmId,
        requestingRole ?? "admin",
        requestingUserId ?? "",
      );
    } catch {
      // Fallback to basic firm-wide list if new endpoint fails
      try {
        return await actor.listExpenses();
      } catch {
        return [];
      }
    }
  }

  async function listExpensesPendingApproval(
    firmId: string,
  ): Promise<Expense[]> {
    if (!actor) return [];
    try {
      return await actor.listExpensesPendingManagerApproval(firmId);
    } catch {
      // Fallback to filtering all firm expenses
      const all = await actor.listExpensesByFirm(firmId, "admin", "");
      return all.filter(
        (e) =>
          String(e.status) === "Submitted" ||
          String(e.status) === "ManagerApproved",
      );
    }
  }

  async function listPTOPendingApproval(firmId: string): Promise<PTORequest[]> {
    if (!actor) return [];
    try {
      return await actor.listPTOPendingApproval(firmId);
    } catch {
      // Fallback to filtering all firm PTO
      const all = await actor.listPTOByFirm(firmId, "admin", "");
      return all.filter((r) => String(r.status) === "Submitted");
    }
  }

  /**
   * User-scoped: returns only the expenses that THIS user (by role) can approve.
   * Admin/Principal see all; PM sees their managed team's; Finance sees all expenses.
   */
  async function listExpensesPendingApprovalForUser(
    firmId: string,
    userId: string,
    userRole: string,
  ): Promise<Expense[]> {
    if (!actor) return [];
    try {
      return await actor.listExpensesPendingApprovalForUser(
        firmId,
        userId,
        userRole,
      );
    } catch {
      // Fallback: use firm-wide list (same as current behaviour)
      return listExpensesPendingApproval(firmId);
    }
  }

  /**
   * User-scoped: returns only the PTO requests that THIS user (by role) can approve.
   */
  async function listPTOPendingApprovalForUser(
    firmId: string,
    userId: string,
    userRole: string,
  ): Promise<PTORequest[]> {
    if (!actor) return [];
    try {
      return await actor.listPTOPendingApprovalForUser(
        firmId,
        userId,
        userRole,
      );
    } catch {
      // Fallback: use firm-wide list
      return listPTOPendingApproval(firmId);
    }
  }

  // ── PTO ───────────────────────────────────────────────────────────────────

  async function submitPTORequest(
    input: PTOInput,
    managerEmail: string,
    managerName: string,
  ): Promise<PTORequest> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const request: PTORequest = {
        id:
          input.id ??
          `pto-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        firmId: input.firmId,
        employeeId: input.employeeId,
        employeeName: input.employeeName,
        startDate: input.startDate,
        endDate: input.endDate,
        days: input.days,
        ptoType: input.ptoType,
        notes: input.notes,
        status: PTOStatus.Submitted,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      };
      const result = await actor.submitPTORequest(
        request,
        managerEmail,
        managerName,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to submit PTO request — please try again.",
        true,
      );
    }
  }

  async function approvePTO(
    id: string,
    managerId: string,
    managerName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    callerRole = "admin",
  ): Promise<PTORequest> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.approvePTO(
        id,
        managerId,
        managerName,
        notes,
        employeeEmail,
        employeeName,
        callerRole,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to approve PTO — please try again.",
        true,
      );
    }
  }

  async function rejectPTO(
    id: string,
    managerId: string,
    managerName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    _callerRole = "admin",
  ): Promise<PTORequest> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.rejectPTO(
        id,
        managerId,
        managerName,
        notes,
        employeeEmail,
        employeeName,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to decline PTO — please try again.",
        true,
      );
    }
  }

  async function listPTOByFirm(
    firmId: string,
    requestingRole?: string,
    requestingUserId?: string,
  ): Promise<PTORequest[]> {
    if (!actor) return [];
    try {
      return await actor.listPTOByFirm(
        firmId,
        requestingRole ?? "admin",
        requestingUserId ?? "",
      );
    } catch {
      return [];
    }
  }

  // ── Projects ──────────────────────────────────────────────────────────────

  async function createProject(project: Project): Promise<Project> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.createProject(project);
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to create project — please try again.",
        true,
      );
    }
  }

  async function updateProject(project: Project): Promise<Project> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.updateProject(project);
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to update project — please try again.",
        true,
      );
    }
  }

  async function archiveProject(id: string): Promise<void> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.deleteProject(id);
      if (result.__kind__ === "err") throw new Error(result.err);
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to archive project.",
        true,
      );
    }
  }

  async function listProjectsByFirm(firmId: string): Promise<Project[]> {
    if (!actor) return [];
    return actor.listProjectsByFirm(firmId);
  }

  // ── Employees ─────────────────────────────────────────────────────────────

  async function updateEmployee(
    employeeId: string,
    firmId: string,
    fields: {
      name?: string;
      role?: string;
      email?: string;
      jobTitle?: string;
      department?: string;
      phone?: string;
      skills?: string[];
      isActive?: boolean;
      hourlyRate?: number | null;
      salary?: number | null;
      startDate?: string;
      teamIds?: string[];
    },
    requestingRole: string,
    requestorId: string,
  ): Promise<User> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.updateEmployeeWithRoleCheck(
        employeeId,
        firmId,
        fields,
        requestingRole,
        requestorId,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to update employee — please try again.",
        true,
      );
    }
  }

  async function listUsersByFirm(firmId: string): Promise<User[]> {
    if (!actor) return [];
    return actor.listUsersByFirm(firmId);
  }

  // ── Resource Allocations ──────────────────────────────────────────────────

  async function createAllocation(
    input: AllocationInput,
  ): Promise<ResourceAllocation> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.createAllocation({
        firmId: input.firmId,
        projectId: input.projectId,
        userId: input.userId,
        createdBy: input.createdBy,
        allocatedHours: input.allocatedHours,
        weeklyCapHours: input.weeklyCapHours,
        role: input.role,
        notes: input.notes,
        startDate: BigInt(input.startDate),
        endDate: input.endDate ? BigInt(input.endDate) : undefined,
      });
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to create allocation.",
        true,
      );
    }
  }

  async function updateAllocation(
    id: string,
    updates: {
      allocatedHours?: number;
      weeklyCapHours?: number;
      role?: string;
      notes?: string;
      endDate?: bigint | null;
    },
  ): Promise<ResourceAllocation> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.updateAllocation(id, updates);
      if (result.__kind__ === "err") throw new Error(result.err);
      return result.ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to update allocation.",
        true,
      );
    }
  }

  async function listAllocationsByFirm(
    firmId: string,
  ): Promise<ResourceAllocation[]> {
    if (!actor) return [];
    return actor.listAllocationsByFirm(firmId);
  }

  async function archiveAllocation(id: string): Promise<void> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.deleteAllocation(id);
      if (result.__kind__ === "err") throw new Error(result.err);
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to archive allocation.",
        true,
      );
    }
  }

  // ── WIO (Workflow Intent Object) functions ────────────────────────────────

  async function wioGet(userId: string): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      return await actor.wio_get(userId);
    } catch {
      return null;
    }
  }

  async function wioCreate(
    userId: string,
    workflowId: string,
    userRole: string,
    firmId: string,
    firstStepId: string,
    expectedInput: string,
    nextActions: string[],
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_create(
        userId,
        workflowId,
        userRole,
        firmId,
        firstStepId,
        expectedInput,
        nextActions,
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function wioUpdateInput(
    userId: string,
    key: string,
    value: string,
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_update_input(userId, key, value);
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function wioAdvanceStep(
    userId: string,
    nextStepId: string,
    expectedInput: string,
    nextActions: string[],
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_advance_step(
        userId,
        nextStepId,
        expectedInput,
        nextActions,
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function wioSetAwaiting(
    userId: string,
    confirmationType: string,
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_set_awaiting_confirmation(
        userId,
        confirmationType,
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function wioSetReadyToCommit(
    userId: string,
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_set_ready_to_commit(userId);
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function wioClear(userId: string): Promise<void> {
    if (!actor) return;
    try {
      await actor.wio_clear(userId);
    } catch {
      /* non-critical */
    }
  }

  async function wioSetItemIndex(
    userId: string,
    index: number,
    total: number,
  ): Promise<WorkflowIntentObject | null> {
    if (!actor) return null;
    try {
      const result = await actor.wio_set_item_index(
        userId,
        BigInt(index),
        BigInt(total),
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function getPendingApprovals(
    userId: string,
    firmId: string,
    callerRole: string,
  ): Promise<{ ptoRequests: PTORequest[]; expenses: Expense[] }> {
    if (!actor) return { ptoRequests: [], expenses: [] };
    try {
      const result = await actor.getPendingApprovals(
        userId,
        firmId,
        callerRole,
      );
      return {
        ptoRequests: result.ptoRequests ?? [],
        expenses: result.expenses ?? [],
      };
    } catch {
      // Fallback: try individual list functions
      try {
        const [pto, exp] = await Promise.all([
          actor.listPTOPendingApproval(firmId),
          actor.listExpensesPendingManagerApproval(firmId),
        ]);
        return { ptoRequests: pto ?? [], expenses: exp ?? [] };
      } catch {
        return { ptoRequests: [], expenses: [] };
      }
    }
  }

  async function caraSubmitExpense(
    id: string,
    employeeEmail: string,
    employeeName: string,
    managerEmail: string,
    managerName: string,
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.caraSubmitExpense(
        id,
        employeeEmail,
        employeeName,
        managerEmail,
        managerName,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to submit expense via Cara.",
        true,
      );
    }
  }

  async function caraApprovePTO(
    id: string,
    managerId: string,
    managerName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    callerRole = "admin",
  ): Promise<PTORequest> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.caraApprovePTO(
        id,
        managerId,
        managerName,
        notes,
        employeeEmail,
        employeeName,
        callerRole,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to approve PTO via Cara.",
        true,
      );
    }
  }

  // ── Phase 12: Governance / Approval Request ───────────────────────────────

  async function createApprovalRequest(
    req: ApprovalRequest,
  ): Promise<WriteResult> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      return await actor.createApprovalRequest(req);
    } catch {
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to create approval request.",
        true,
      );
    }
  }

  async function submitApproval(
    requestId: string,
    approverId: string,
    approved: boolean,
    reason: string | null,
  ): Promise<WriteResult> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      return await actor.submitApproval(
        requestId,
        approverId,
        approved,
        reason,
      );
    } catch {
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to submit approval decision.",
        true,
      );
    }
  }

  async function getApprovalChainStatus(requestId: string) {
    if (!actor) return null;
    try {
      return await actor.getApprovalChainStatus(requestId);
    } catch {
      return null;
    }
  }

  async function listPendingApprovals(
    firmId: string,
    role: string,
  ): Promise<ApprovalRequest[]> {
    if (!actor) return [];
    try {
      return await actor.listPendingApprovals(firmId, role);
    } catch {
      return [];
    }
  }

  // ── Phase 13: Workflow Binding ────────────────────────────────────────────

  async function bindWorkflowToSession(
    userId: string,
    sessionId: string,
    intent: WorkflowIntentObject__1,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.bindWorkflowToSession(userId, sessionId, intent);
    } catch {
      /* non-critical — workflow binding is best-effort */
    }
  }

  async function getWorkflowBinding(
    sessionId: string,
  ): Promise<WorkflowBinding | null> {
    if (!actor) return null;
    try {
      return await actor.getWorkflowBinding(sessionId);
    } catch {
      return null;
    }
  }

  async function touchWorkflowBinding(sessionId: string): Promise<void> {
    if (!actor) return;
    try {
      await actor.touchWorkflowBinding(sessionId);
    } catch {
      /* non-critical */
    }
  }

  async function unbindWorkflow(sessionId: string): Promise<void> {
    if (!actor) return;
    try {
      await actor.unbindWorkflow(sessionId);
    } catch {
      /* non-critical */
    }
  }

  async function getActiveWorkflowIntent(
    userId: string,
  ): Promise<WorkflowIntentObject__1 | null> {
    if (!actor) return null;
    try {
      return await actor.getActiveWorkflowIntent(userId);
    } catch {
      return null;
    }
  }

  async function abandonWorkflow(userId: string): Promise<void> {
    if (!actor) return;
    try {
      await actor.abandonWorkflow(userId);
    } catch {
      /* non-critical */
    }
  }

  async function recordLastUsedPill(
    userId: string,
    pillId: string,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.recordLastUsedPill(userId, pillId);
    } catch {
      /* non-critical */
    }
  }

  // ── Phase 16-17: Memory / Analytics ──────────────────────────────────────

  async function generatePredictiveBriefing(
    userId: string,
    firmId: string,
    role: string,
  ) {
    if (!actor) return null;
    try {
      return await actor.generatePredictiveBriefing(userId, firmId, role);
    } catch {
      return null;
    }
  }

  async function recordFirmActivity(
    firmId: string,
    workflowId: string,
    role: string,
    completedAt: bigint,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.recordFirmActivity(firmId, workflowId, role, completedAt);
    } catch {
      /* non-critical analytics */
    }
  }

  async function getFirmPatterns(firmId: string): Promise<FirmPattern | null> {
    if (!actor) return null;
    try {
      return await actor.getFirmPatterns(firmId);
    } catch {
      return null;
    }
  }

  async function getFullAuditTrail(firmId: string, limit: number) {
    if (!actor) return [];
    try {
      return await actor.getFullAuditTrail(firmId, BigInt(limit));
    } catch {
      return [];
    }
  }

  async function getCurrentMemoryPhase(): Promise<bigint> {
    if (!actor) return BigInt(0);
    try {
      return await actor.getCurrentMemoryPhase();
    } catch {
      return BigInt(0);
    }
  }

  async function getMemoryEvolutionPhases(): Promise<MemoryEvolutionPhase[]> {
    if (!actor) return [];
    try {
      return await actor.getMemoryEvolutionPhases();
    } catch {
      return [];
    }
  }

  async function getSystemHealth(): Promise<SystemHealth | null> {
    if (!actor) return null;
    try {
      return await actor.getSystemHealth();
    } catch {
      return null;
    }
  }

  // ── Phase 17: Rollback ────────────────────────────────────────────────────

  async function listRollbackTokens(
    actorId: string,
  ): Promise<import("@/backend").RollbackToken[]> {
    if (!actor) return [];
    try {
      return await actor.listRollbackTokens(actorId);
    } catch {
      return [];
    }
  }

  async function executeRollback(
    tokenId: string,
    requesterId: string,
  ): Promise<WriteResult> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.executeRollback(tokenId, requesterId);
      return result;
    } catch {
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to execute rollback — please try again.",
        true,
      );
    }
  }

  // ── CARA Expense Approval (admin-bypass) ──────────────────────────────────

  async function caraApproveExpense(
    id: string,
    approverId: string,
    approverName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    callerRole = "admin",
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.caraApproveExpense(
        id,
        approverId,
        approverName,
        notes,
        employeeEmail,
        employeeName,
        callerRole,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to approve expense via Cara.",
        true,
      );
    }
  }

  async function caraRejectExpense(
    id: string,
    approverId: string,
    approverName: string,
    notes: string | null,
    employeeEmail: string,
    employeeName: string,
    callerRole = "admin",
  ): Promise<Expense> {
    if (!actor)
      throw new BackendError(
        "CANISTER_ERROR",
        "Backend not available — please refresh",
        true,
      );
    try {
      const result = await actor.caraRejectExpense(
        id,
        approverId,
        approverName,
        notes,
        employeeEmail,
        employeeName,
        callerRole,
      );
      if (result.__kind__ === "err") throwFromResult(result);
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch (e) {
      if (e instanceof BackendError) throw e;
      throw new BackendError(
        "CANISTER_ERROR",
        "Failed to reject expense via Cara.",
        true,
      );
    }
  }

  /**
   * Load expenses pending approval scoped to the current approver.
   * Admins and Principals see firm-wide; PMs see their team's expenses.
   */
  async function getPendingExpensesForApprover(
    firmId: string,
    approverId: string,
    approverRole: string,
  ): Promise<Expense[]> {
    if (!actor) return [];
    try {
      return await actor.listExpensesPendingApprovalForUser(
        firmId,
        approverId,
        approverRole,
      );
    } catch {
      return listExpensesPendingApproval(firmId);
    }
  }

  // ── Firm Playbook ─────────────────────────────────────────────────────────

  async function getFirmPlaybook(firmId: string): Promise<PlaybookEntry[]> {
    if (!actor) return [];
    try {
      return await actor.getPlaybookEntriesForFirm(firmId);
    } catch {
      return [];
    }
  }

  async function getFirmPlaybookForWorkflow(
    firmId: string,
    workflowId: string,
  ): Promise<PlaybookEntry | null> {
    if (!actor) return null;
    try {
      return await actor.getPlaybookEntryForWorkflow(firmId, workflowId);
    } catch {
      return null;
    }
  }

  async function createPlaybookEntry(
    firmId: string,
    workflowId: string,
    workflowName: string,
    action: string,
    riskFlags: string[],
    approverRole: string | null,
    createdBy: string,
    createdByName: string,
    callerRole: string,
  ): Promise<PlaybookEntry | null> {
    if (!actor) return null;
    try {
      const result = await actor.createPlaybookEntry(
        firmId,
        workflowId,
        workflowName,
        action,
        riskFlags,
        approverRole,
        createdBy,
        createdByName,
        callerRole,
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function updatePlaybookEntry(
    entryId: string,
    newAction: string,
    riskFlags: string[],
    approverRole: string | null,
    updatedBy: string,
    callerRole: string,
  ): Promise<PlaybookEntry | null> {
    if (!actor) return null;
    try {
      const result = await actor.updatePlaybookEntry(
        entryId,
        newAction,
        riskFlags,
        approverRole,
        updatedBy,
        callerRole,
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function archivePlaybookEntry(
    entryId: string,
    archivedBy: string,
    callerRole: string,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.archivePlaybookEntry(entryId, archivedBy, callerRole);
    } catch {
      /* non-critical */
    }
  }

  async function shouldShowSOPPrompt(
    firmId: string,
    workflowId: string,
  ): Promise<boolean> {
    if (!actor) return false;
    try {
      return await actor.shouldPromptForSOP(firmId, workflowId);
    } catch {
      return false;
    }
  }

  async function markSOPPrompted(
    firmId: string,
    workflowId: string,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.markSOPPrompted(firmId, workflowId);
    } catch {
      /* non-critical */
    }
  }

  // ── User Preferences ──────────────────────────────────────────────────────

  async function getUserPreferences(
    userId: string,
  ): Promise<UserPreferences | null> {
    if (!actor) return null;
    try {
      return await actor.getUserPreferences(userId);
    } catch {
      return null;
    }
  }

  async function setUserPreferences(
    userId: string,
    firmId: string,
    prefs: Partial<UserPreferences>,
  ): Promise<UserPreferences | null> {
    if (!actor) return null;
    try {
      const result = await actor.setUserPreferences(
        userId,
        firmId,
        prefs as Parameters<typeof actor.setUserPreferences>[2],
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  // ── Firm Settings ─────────────────────────────────────────────────────────

  async function getFirmSettings(firmId: string): Promise<FirmSettings | null> {
    if (!actor) return null;
    try {
      return await actor.getFirmSettings(firmId);
    } catch {
      return null;
    }
  }

  async function updateFirmSettings(
    firmId: string,
    callerRole: string,
    updatedBy: string,
    incoming: Partial<FirmSettings>,
  ): Promise<FirmSettings | null> {
    if (!actor) return null;
    try {
      const result = await actor.updateFirmSettings(
        firmId,
        callerRole,
        updatedBy,
        incoming as Parameters<typeof actor.updateFirmSettings>[3],
      );
      if (result.__kind__ === "err") return null;
      return (result as Extract<typeof result, { __kind__: "ok" }>).ok;
    } catch {
      return null;
    }
  }

  async function getEnabledModules(firmId: string): Promise<string[]> {
    if (!actor) return [];
    try {
      return await actor.getEnabledModules(firmId);
    } catch {
      return [];
    }
  }

  async function toggleModule(
    firmId: string,
    moduleId: string,
    enabled: boolean,
    callerRole: string,
    updatedBy: string,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.toggleFirmModule(
        firmId,
        moduleId,
        enabled,
        callerRole,
        updatedBy,
      );
    } catch {
      /* non-critical */
    }
  }

  // ── Demo Analytics ────────────────────────────────────────────────────────

  async function recordDemoEvent(
    userId: string,
    sessionId: string,
    firmId: string,
    eventType: string,
    pagePath: string,
    action: string,
    result: string,
    durationSeconds: bigint,
  ): Promise<void> {
    if (!actor) return;
    try {
      await actor.recordDemoEvent(
        userId,
        sessionId,
        firmId,
        eventType,
        pagePath,
        action,
        result,
        durationSeconds,
      );
    } catch {
      /* non-critical, fire-and-forget */
    }
  }

  async function getDemoAnalyticsSummary(
    firmId: string,
  ): Promise<DemoAnalyticsSummary | null> {
    if (!actor) return null;
    try {
      return await actor.getDemoAnalyticsSummary(firmId);
    } catch {
      return null;
    }
  }

  async function listDemoSessions(firmId: string): Promise<DemoSession[]> {
    if (!actor) return [];
    try {
      return await actor.listDemoSessions(firmId);
    } catch {
      return [];
    }
  }

  async function nukeAllDemoData(
    firmId: string,
    requestingRole: string,
  ): Promise<{ success: boolean; message: string }> {
    if (!actor) return { success: false, message: "Backend not available" };
    try {
      const result = await actor.nukeAllDemoData(firmId, requestingRole);
      if (result.__kind__ === "err")
        return { success: false, message: String(result.err) };
      return { success: true, message: "Demo data cleared" };
    } catch {
      return { success: false, message: "Failed to clear demo data" };
    }
  }

  return {
    isReady: !!actor && !isFetching,
    // Time
    createTimeEntry,
    updateTimeEntry,
    submitTimeEntry,
    caraCreateTimeEntry,
    getTimeEntriesByUser,
    getTimeEntriesByFirm,
    // Expenses
    createExpense,
    submitExpense,
    approveExpense,
    rejectExpense,
    caraSubmitExpense,
    listExpensesByFirm,
    listExpensesPendingApproval,
    listExpensesPendingApprovalForUser,
    // PTO
    submitPTORequest,
    approvePTO,
    rejectPTO,
    listPTOByFirm,
    listPTOPendingApproval,
    listPTOPendingApprovalForUser,
    // Projects
    createProject,
    updateProject,
    archiveProject,
    listProjectsByFirm,
    // Employees
    updateEmployee,
    listUsersByFirm,
    // Allocations
    createAllocation,
    updateAllocation,
    archiveAllocation,
    listAllocationsByFirm,
    // Cara PTO
    caraApprovePTO,
    // WIO
    wioGet,
    wioCreate,
    wioUpdateInput,
    wioAdvanceStep,
    wioSetAwaiting,
    wioSetReadyToCommit,
    wioClear,
    wioSetItemIndex,
    getPendingApprovals,
    // Governance
    createApprovalRequest,
    submitApproval,
    getApprovalChainStatus,
    listPendingApprovals,
    // Workflow binding
    bindWorkflowToSession,
    getWorkflowBinding,
    touchWorkflowBinding,
    unbindWorkflow,
    getActiveWorkflowIntent,
    abandonWorkflow,
    recordLastUsedPill,
    // Memory / analytics
    generatePredictiveBriefing,
    recordFirmActivity,
    getFirmPatterns,
    getFullAuditTrail,
    getCurrentMemoryPhase,
    getMemoryEvolutionPhases,
    getSystemHealth,
    // Rollback
    listRollbackTokens,
    executeRollback,
    // Cara expense approval (admin-bypass)
    caraApproveExpense,
    caraRejectExpense,
    getPendingExpensesForApprover,
    // Firm Playbook
    getFirmPlaybook,
    getFirmPlaybookForWorkflow,
    createPlaybookEntry,
    updatePlaybookEntry,
    archivePlaybookEntry,
    shouldShowSOPPrompt,
    markSOPPrompted,
    // User Preferences
    getUserPreferences,
    setUserPreferences,
    // Firm Settings
    getFirmSettings,
    updateFirmSettings,
    getEnabledModules,
    toggleModule,
    // Demo Analytics
    recordDemoEvent,
    getDemoAnalyticsSummary,
    listDemoSessions,
    nukeAllDemoData,
  };
}
