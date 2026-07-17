import { useAuth } from "@/contexts/AuthContext";
import AppLayout from "@/layouts/AppLayout";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  Clock,
  Shield,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { HRAnalyticsTab } from "./hr/HRAnalyticsTab";
import { HRComplianceTab } from "./hr/HRComplianceTab";
import { HREmployeesTab } from "./hr/HREmployeesTab";
import { HROnboardingTab } from "./hr/HROnboardingTab";
import { HROverviewTab } from "./hr/HROverviewTab";
import { HRPTOPoliciesTab } from "./hr/HRPTOPoliciesTab";

// ─── Tab Definitions ─────────────────────────────────────────────────────────────

type HRTab =
  | "overview"
  | "employees"
  | "policies"
  | "onboarding"
  | "compliance"
  | "analytics";

const TABS: Array<{ id: HRTab; label: string; icon: React.ElementType }> = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "employees", label: "Employees", icon: Users },
  { id: "policies", label: "PTO Policies", icon: Calendar },
  { id: "onboarding", label: "Onboarding", icon: BookOpen },
  { id: "compliance", label: "Compliance", icon: Shield },
  { id: "analytics", label: "Analytics", icon: Clock },
];

// ─── HRPage ───────────────────────────────────────────────────────────────────────

export default function HRPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<HRTab>("overview");
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setIsInitialLoading(false), 500);
    return () => clearTimeout(t);
  }, []);

  // Staff are redirected to their own profile in the employees tab
  const isStaff = user?.role === "staff";
  const visibleTabs = isStaff ? TABS.filter((t) => t.id === "employees") : TABS;

  // Auto-switch staff to employees tab
  const currentTab = isStaff ? "employees" : activeTab;

  return (
    <AppLayout>
      <div className="flex flex-col h-full min-h-screen bg-background">
        {/* Page Header */}
        <div className="bg-card border-b border-border px-4 md:px-6 pt-4 pb-0">
          {/* Back to Dashboard */}
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-3 min-h-[44px] -ml-1 px-1"
            data-ocid="btn-hr-back-dashboard"
          >
            <ChevronLeft className="size-3.5" />
            Back to Dashboard
          </Link>

          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <motion.h1
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-xl md:text-2xl font-bold font-display text-foreground"
              >
                HR Management
              </motion.h1>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.1 }}
                className="text-sm text-muted-foreground mt-0.5"
              >
                {isStaff
                  ? "Your employee profile and PTO records"
                  : user?.role === "project_manager"
                    ? "Your team's HR records, PTO policies, and compliance documents"
                    : "Manage employment records, PTO policies, onboarding checklists, compliance documents, and HR analytics"}
              </motion.p>
              {user?.role === "project_manager" && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15 }}
                  className="text-xs text-primary font-medium mt-1 flex items-center gap-1"
                >
                  <span className="size-1.5 rounded-full bg-blue-400 inline-block" />
                  You&apos;re viewing HR data for your team members only
                </motion.p>
              )}
              {user?.role === "admin" && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15 }}
                  className="text-xs text-muted-foreground mt-1 flex items-center gap-1"
                >
                  <span className="size-1.5 rounded-full bg-success inline-block" />
                  Admin view — firm-wide data
                </motion.p>
              )}
            </div>
          </div>

          {/* Tab Bar — horizontally scrollable on mobile */}
          <div
            className="flex gap-0 overflow-x-auto -mb-px scrollbar-none"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {visibleTabs.map(({ id, label, icon: Icon }) => {
              const isActive = currentTab === id;
              return (
                <button
                  type="button"
                  key={id}
                  onClick={() => {
                    if (!isStaff) setActiveTab(id);
                  }}
                  className={cn(
                    "flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-3 text-xs md:text-sm font-medium border-b-2 whitespace-nowrap transition-colors duration-150 min-h-[44px] shrink-0",
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-border",
                  )}
                  data-ocid={`tab-hr-${id}`}
                >
                  <Icon className="size-3.5 md:size-4 shrink-0" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-auto">
          {isInitialLoading ? (
            <div className="p-4 md:p-6 space-y-4 animate-fade-in-up">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {["a", "b", "c", "d"].map((k) => (
                  <div key={k} className="shimmer skeleton-card rounded-xl" />
                ))}
              </div>
              <div className="shimmer skeleton-chart rounded-xl" />
              <div className="space-y-2">
                {["r1", "r2", "r3"].map((k) => (
                  <div key={k} className="shimmer skeleton-row rounded-lg" />
                ))}
              </div>
            </div>
          ) : (
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {currentTab === "overview" && (
                <HROverviewTab
                  onGoToCompliance={() => setActiveTab("compliance")}
                />
              )}
              {currentTab === "employees" && <HREmployeesTab />}
              {currentTab === "policies" && <HRPTOPoliciesTab />}
              {currentTab === "onboarding" && <HROnboardingTab />}
              {currentTab === "compliance" && <HRComplianceTab />}
              {currentTab === "analytics" && <HRAnalyticsTab />}
            </motion.div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
