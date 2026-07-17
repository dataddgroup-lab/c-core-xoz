/**
 * useStoreHydration.ts
 *
 * Hydrates Zustand stores from the canister backend on app startup.
 * Called once in AppLayout so every page has fresh canister data on mount.
 *
 * Mapping notes:
 * - Stores use local useBackend.ts types (string unions, not enums).
 * - Backend returns backend.d.ts types (enum values — same runtime strings).
 * - We cast safely since enum values === their string equivalents.
 *
 * Rules:
 * - Runs once per authenticated session (hydratedRef guard).
 * - On success: replaces store contents with canister data.
 * - On failure: keeps existing store data (graceful degradation).
 * - Never clears a store on error.
 */

import { createActor } from "@/backend";
import type {
  Expense as StoreExpense,
  PTORequest as StorePTORequest,
  User as StoreUser,
} from "@/hooks/useBackend";
import {
  useEmployeesStore,
  useExpensesStore,
  usePTOStore,
} from "@/store/appStore";
import { useActor } from "@caffeineai/core-infrastructure";
import { useEffect, useRef } from "react";

export function useStoreHydration(
  userId: string,
  firmId: string,
  userRole: string,
) {
  const { actor, isFetching } = useActor(createActor);
  const expensesStore = useExpensesStore();
  const ptoStore = usePTOStore();
  const employeesStore = useEmployeesStore();

  // Extract stable setAll refs to avoid spurious re-runs
  const setAllExpenses = expensesStore.setAll;
  const setAllPTO = ptoStore.setAll;
  const setAllEmployees = employeesStore.setAll;

  // Guard: only hydrate once per authenticated mount
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!actor || isFetching || hydratedRef.current) return;
    if (!userId || !firmId) return;

    hydratedRef.current = true;

    async function hydrate() {
      if (!actor) return;

      // ── Expenses ──────────────────────────────────────────────────────────
      try {
        const raw = await actor.listExpensesByFirm(firmId, userRole, userId);
        if (raw && raw.length > 0) {
          // Map backend Expense (enum types) to store Expense (string union types)
          const expenses: StoreExpense[] = raw.map((e) => ({
            id: e.id,
            firmId: e.firmId,
            employeeId: e.employeeId,
            employeeName: e.employeeName,
            amount: e.amount,
            // ExpenseCategory enum values equal their string names at runtime
            category: String(e.category) as StoreExpense["category"],
            projectId: e.projectId ?? undefined,
            description: e.description,
            createdAt: e.createdAt,
            submittedAt: e.submittedAt ?? undefined,
            // ExpenseStatus enum values equal their string names at runtime
            status: String(e.status) as StoreExpense["status"],
          }));
          setAllExpenses(expenses);
        }
      } catch {
        // Graceful degradation — keep existing store data
      }

      // ── PTO Requests ──────────────────────────────────────────────────────
      try {
        const raw = await actor.listPTOByFirm(firmId, userRole, userId);
        if (raw && raw.length > 0) {
          const ptoRequests: StorePTORequest[] = raw.map((r) => ({
            id: r.id,
            employeeId: r.employeeId,
            employeeName: r.employeeName,
            startDate: r.startDate,
            endDate: r.endDate,
            // PTOType enum values equal their string names at runtime
            ptoType: String(r.ptoType) as StorePTORequest["ptoType"],
            // PTOStatus enum values equal their string names at runtime
            status: String(r.status) as StorePTORequest["status"],
            managerId: r.managerId ?? undefined,
            managerName: r.managerName ?? undefined,
            notes: r.notes ?? undefined,
            createdAt: r.createdAt,
            // firmId is not on the store type but won't cause issues being spread
          }));
          setAllPTO(ptoRequests);
        }
      } catch {
        // Graceful degradation
      }

      // ── Employees (Users) ─────────────────────────────────────────────────
      try {
        const raw = await actor.listUsersByFirm(firmId);
        if (raw && raw.length > 0) {
          const users: StoreUser[] = raw.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            title: u.jobTitle ?? u.role,
            firmId: u.firmId,
            billableRate: u.hourlyRate ?? 0,
            costRate: u.hourlyRate ?? 0,
            employmentType: "full_time" as StoreUser["employmentType"],
            weeklyHours: 40,
            availabilityPct: u.isActive ? 100 : 0,
            skills: u.skills ?? [],
          }));
          setAllEmployees(users);
        }
      } catch {
        // Graceful degradation
      }
    }

    hydrate();
  }, [
    actor,
    isFetching,
    userId,
    firmId,
    userRole,
    setAllExpenses,
    setAllPTO,
    setAllEmployees,
  ]);
}
