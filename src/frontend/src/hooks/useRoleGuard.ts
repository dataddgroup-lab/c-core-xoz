import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";

/**
 * Role guard utilities — determines what financial data the current user can access.
 * Staff and HR roles are restricted from all financial data.
 */
export function useRoleGuard() {
  const { user } = useAuth();
  const role: UserRole | undefined = user?.role;

  /**
   * True for admin, principal, project_manager, finance.
   * False for staff, hr.
   */
  function canViewFinancials(): boolean {
    return (
      role === "admin" ||
      role === "principal" ||
      role === "project_manager" ||
      role === "finance"
    );
  }

  /**
   * True for admin, principal, finance only.
   * Billing rates are more sensitive — not visible to project managers either.
   */
  function canViewRates(): boolean {
    return role === "admin" || role === "principal" || role === "finance";
  }

  /**
   * True for admin, principal, finance only.
   */
  function canViewInvoices(): boolean {
    return role === "admin" || role === "principal" || role === "finance";
  }

  /**
   * True only for the 'staff' role.
   */
  function isStaff(): boolean {
    return role === "staff";
  }

  /**
   * True for admin, principal, project_manager, finance.
   * False for staff, hr.
   */
  function canViewProjectBudgets(): boolean {
    return (
      role === "admin" ||
      role === "principal" ||
      role === "project_manager" ||
      role === "finance"
    );
  }

  return {
    canViewFinancials,
    canViewRates,
    canViewInvoices,
    isStaff,
    canViewProjectBudgets,
  };
}
