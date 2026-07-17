import { ALL_USER_IDS, EMPLOYEE_DISPLAY_MAP } from "@/constants/employees";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { useAudit } from "./AuditContext";
import { type UserRole, useAuth } from "./AuthContext";

// ─── Types ────────────────────────────────────────────────────────────────────

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "subcontractor"
  | "contractor";

export type AccrualMethod = "lump_sum" | "per_pay_period" | "anniversary";
export type PayPeriod = "weekly" | "biweekly" | "monthly";
export type PTOLedgerEntryType =
  | "accrual"
  | "request"
  | "manager_grant"
  | "adjustment"
  | "carryover";
export type EmploymentStatus =
  | "active"
  | "on_leave"
  | "offboarding"
  | "terminated";
export type RateType = "hourly" | "salary" | "contract";
export type ChecklistAssignee = "hr" | "manager" | "employee";
export type ChecklistTaskStatus = "todo" | "in_progress" | "completed";
export type PerformanceCategory =
  | "positive"
  | "constructive"
  | "disciplinary"
  | "general";
export type PerformanceVisibility = "manager_only" | "hr_visible";
export type ComplianceDocType =
  | "w4"
  | "i9"
  | "nda"
  | "certification"
  | "contract"
  | "handbook_ack"
  | "other";
export type ComplianceDocStatus = "active" | "expired" | "expiring_soon";

export interface PTOPolicy {
  id: string;
  name: string;
  description: string;
  accrualMethod: AccrualMethod;
  accrualRateHours: number;
  payPeriod: PayPeriod;
  annualAllotmentHours: number;
  carryOverMaxHours: number;
  carryOverExpiryMonth: number; // 1-12
  negativePtoAllowed: boolean;
  ptoTypes: string[];
  employmentTypes: EmploymentType[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PTOLedgerEntry {
  id: string;
  employeeId: string;
  type: PTOLedgerEntryType;
  hours: number;
  balanceAfter: number;
  date: string;
  description: string;
  grantedBy?: string;
  requestId?: string;
  policyId?: string;
  createdAt: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
  email: string;
}

export interface CompensationRecord {
  id: string;
  employeeId: string;
  rateType: RateType;
  rate: number;
  effectiveDate: string;
  endDate?: string;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

export interface ChecklistTask {
  id: string;
  title: string;
  description: string;
  assignedTo: ChecklistAssignee;
  status: ChecklistTaskStatus;
  dueDate?: string;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
}

export interface OnboardingChecklist {
  id: string;
  employeeId: string;
  templateName: string;
  tasks: ChecklistTask[];
  completionPct: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeHRProfile {
  id: string;
  userId: string;
  employeeId: string;
  hireDate: string;
  terminationDate?: string;
  employmentStatus: EmploymentStatus;
  jobTitle: string;
  department: string;
  managerId: string;
  costCenter: string;
  ptoPolicy: string; // policyId
  currentPTOBalance: number;
  ytdAccrued: number;
  ytdUsed: number;
  carryOverHours: number;
  compensationHistory: CompensationRecord[];
  onboardingChecklistId?: string;
  offboardingChecklistId?: string;
  emergencyContact: EmergencyContact;
  updatedAt: string;
}

export interface PerformanceNote {
  id: string;
  employeeId: string;
  authorId: string;
  authorName: string;
  date: string;
  category: PerformanceCategory;
  content: string;
  visibility: PerformanceVisibility;
  reviewCycleId?: string;
  createdAt: string;
}

export interface ComplianceDocument {
  id: string;
  employeeId: string;
  docType: ComplianceDocType;
  fileName: string;
  uploadedBy: string;
  uploadedAt: string;
  expiryDate?: string;
  expiryAlertDays: number;
  status: ComplianceDocStatus;
}

export interface HRAnalyticsSummary {
  headcountByRole: Record<UserRole, number>;
  headcountByStatus: Record<EmploymentStatus, number>;
  ptoDistribution: {
    totalAllocated: number;
    totalUsedYtd: number;
    totalRemaining: number;
    avgBalanceHours: number;
    employeesAbove80Pct: number;
    employeesBelow20Pct: number;
  };
  upcomingExpirations: ComplianceDocument[];
  compensationTotals: {
    totalAnnualPayroll: number;
    avgHourlyRate: number;
    byEmploymentType: Record<EmploymentType, number>;
  };
  onboardingProgress: {
    total: number;
    complete: number;
    inProgress: number;
  };
}

interface HRContextValue {
  // State
  policies: PTOPolicy[];
  employeeProfiles: EmployeeHRProfile[];
  ptoLedger: PTOLedgerEntry[];
  onboardingChecklists: OnboardingChecklist[];
  performanceNotes: PerformanceNote[];
  complianceDocuments: ComplianceDocument[];

  // Policy CRUD
  createPolicy: (
    policy: Omit<PTOPolicy, "id" | "createdAt" | "updatedAt">,
  ) => PTOPolicy;
  updatePolicy: (id: string, updates: Partial<PTOPolicy>) => void;
  deletePolicy: (id: string) => void;
  assignPolicyToEmployee: (employeeId: string, policyId: string) => void;

  // PTO Operations
  grantPTOHours: (
    employeeId: string,
    hours: number,
    reason: string,
    grantedBy: string,
  ) => void;
  adjustPTOBalance: (
    employeeId: string,
    hours: number,
    reason: string,
    adjustedBy: string,
  ) => void;
  getLedgerForEmployee: (employeeId: string) => PTOLedgerEntry[];

  // Checklist Operations
  completeChecklistTask: (
    checklistId: string,
    taskId: string,
    completedBy: string,
  ) => void;

  // Compensation
  addCompensationRecord: (
    record: Omit<CompensationRecord, "id" | "createdAt">,
  ) => void;
  getCompensationHistory: (employeeId: string) => CompensationRecord[];

  // Performance
  addPerformanceNote: (note: Omit<PerformanceNote, "id" | "createdAt">) => void;
  editPerformanceNote: (
    noteId: string,
    updates: Partial<Pick<PerformanceNote, "content" | "category">>,
  ) => void;

  // Compliance
  addComplianceDoc: (doc: Omit<ComplianceDocument, "id" | "status">) => void;
  updateDocStatus: (docId: string, status: ComplianceDocStatus) => void;
  getExpiringDocuments: (withinDays: number) => ComplianceDocument[];

  // Analytics
  getHRAnalytics: () => HRAnalyticsSummary;

  // Profile access
  getProfileForUser: (userId: string) => EmployeeHRProfile | undefined;

  // Employee CRUD
  updateEmployeeProfile: (
    id: string,
    updates: Partial<EmployeeHRProfile>,
  ) => void;
  addEmployeeProfile: (
    profile: Omit<EmployeeHRProfile, "id" | "updatedAt">,
  ) => EmployeeHRProfile;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now()}`;
}

function isoDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function isoDateTime(daysAgo: number, hour = 9): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function computeChecklistPct(tasks: ChecklistTask[]): number {
  if (tasks.length === 0) return 0;
  const done = tasks.filter((t) => t.status === "completed").length;
  return Math.round((done / tasks.length) * 100);
}

// ─── Seed Data ────────────────────────────────────────────────────────────────

const SEED_POLICIES: PTOPolicy[] = [
  {
    id: "policy-standard-ft",
    name: "Standard Full-Time",
    description:
      "160 hours annual PTO for full-time employees, accrued monthly at 13.33 hours/month with 40-hour carryover.",
    accrualMethod: "per_pay_period",
    accrualRateHours: 13.33,
    payPeriod: "monthly",
    annualAllotmentHours: 160,
    carryOverMaxHours: 40,
    carryOverExpiryMonth: 3,
    negativePtoAllowed: false,
    ptoTypes: ["Vacation", "Sick", "Personal", "Bereavement"],
    employmentTypes: ["full_time"],
    createdBy: "user-1",
    createdAt: isoDateTime(365),
    updatedAt: isoDateTime(30),
  },
  {
    id: "policy-parttime-20",
    name: "Part-Time 20hr",
    description:
      "80 hours annual PTO for part-time employees (20h/week), accrued biweekly at 3.08 hours per period with 20-hour carryover.",
    accrualMethod: "per_pay_period",
    accrualRateHours: 3.08,
    payPeriod: "biweekly",
    annualAllotmentHours: 80,
    carryOverMaxHours: 20,
    carryOverExpiryMonth: 3,
    negativePtoAllowed: false,
    ptoTypes: ["Vacation", "Sick", "Personal"],
    employmentTypes: ["part_time"],
    createdBy: "user-1",
    createdAt: isoDateTime(365),
    updatedAt: isoDateTime(60),
  },
  {
    id: "policy-contractor",
    name: "Contractor",
    description:
      "40-hour lump sum PTO granted annually at the start of the year. No carryover.",
    accrualMethod: "lump_sum",
    accrualRateHours: 40,
    payPeriod: "monthly",
    annualAllotmentHours: 40,
    carryOverMaxHours: 0,
    carryOverExpiryMonth: 1,
    negativePtoAllowed: false,
    ptoTypes: ["Vacation", "Sick"],
    employmentTypes: ["contractor", "subcontractor"],
    createdBy: "user-1",
    createdAt: isoDateTime(365),
    updatedAt: isoDateTime(90),
  },
];

const SEED_COMPENSATION: CompensationRecord[] = [
  // Alexandra Reid (user-1) — admin
  {
    id: "comp-001",
    employeeId: "emp-user-1",
    rateType: "salary",
    rate: 145000,
    effectiveDate: isoDate(1095),
    reason: "Initial hire — System Administrator",
    approvedBy: "Board",
    createdAt: isoDateTime(1095),
  },
  {
    id: "comp-002",
    employeeId: "emp-user-1",
    rateType: "salary",
    rate: 165000,
    effectiveDate: isoDate(365),
    reason: "Annual merit increase + expanded ownership responsibilities",
    approvedBy: "Board",
    createdAt: isoDateTime(365),
  },
  // Jordan Ellis (user-p) — principal
  {
    id: "comp-p01",
    employeeId: "emp-user-p",
    rateType: "salary",
    rate: 195000,
    effectiveDate: isoDate(1460),
    reason: "Initial hire — Principal & Owner",
    approvedBy: "Board",
    createdAt: isoDateTime(1460),
  },
  {
    id: "comp-p02",
    employeeId: "emp-user-p",
    rateType: "salary",
    rate: 215000,
    effectiveDate: isoDate(730),
    reason: "Annual review — firm growth performance",
    approvedBy: "Board",
    createdAt: isoDateTime(730),
  },
  // Marcus Chen (user-2) — project_manager
  {
    id: "comp-003",
    employeeId: "emp-user-2",
    rateType: "salary",
    rate: 105000,
    effectiveDate: isoDate(730),
    reason: "Initial hire — Project Manager",
    approvedBy: "user-1",
    createdAt: isoDateTime(730),
  },
  {
    id: "comp-004",
    employeeId: "emp-user-2",
    rateType: "salary",
    rate: 118000,
    effectiveDate: isoDate(180),
    reason: "Promotion to Senior PM + project excellence bonus",
    approvedBy: "user-1",
    createdAt: isoDateTime(180),
  },
  // Sofia Alvarez (user-3) — staff
  {
    id: "comp-005",
    employeeId: "emp-user-3",
    rateType: "hourly",
    rate: 88,
    effectiveDate: isoDate(548),
    reason: "Initial hire — Senior Architect",
    approvedBy: "user-1",
    createdAt: isoDateTime(548),
  },
  {
    id: "comp-006",
    employeeId: "emp-user-3",
    rateType: "hourly",
    rate: 97,
    effectiveDate: isoDate(120),
    reason: "Annual review — market rate adjustment",
    approvedBy: "user-2",
    createdAt: isoDateTime(120),
  },
  // Rachel Torres (user-f) — finance
  {
    id: "comp-f01",
    employeeId: "emp-user-f",
    rateType: "salary",
    rate: 112000,
    effectiveDate: isoDate(900),
    reason: "Initial hire — Finance Director",
    approvedBy: "user-1",
    createdAt: isoDateTime(900),
  },
  {
    id: "comp-f02",
    employeeId: "emp-user-f",
    rateType: "salary",
    rate: 125000,
    effectiveDate: isoDate(270),
    reason: "Annual merit increase",
    approvedBy: "user-1",
    createdAt: isoDateTime(270),
  },
  // Devon Park (user-h) — hr
  {
    id: "comp-h01",
    employeeId: "emp-user-h",
    rateType: "salary",
    rate: 92000,
    effectiveDate: isoDate(800),
    reason: "Initial hire — HR Manager",
    approvedBy: "user-1",
    createdAt: isoDateTime(800),
  },
  {
    id: "comp-h02",
    employeeId: "emp-user-h",
    rateType: "salary",
    rate: 102000,
    effectiveDate: isoDate(200),
    reason: "Annual review — process improvement impact",
    approvedBy: "user-1",
    createdAt: isoDateTime(200),
  },
  // Naomi Walsh (user-4) — staff / part_time
  {
    id: "comp-401",
    employeeId: "emp-user-4",
    rateType: "hourly",
    rate: 72,
    effectiveDate: isoDate(400),
    reason: "Initial hire — Project Architect (part-time)",
    approvedBy: "user-1",
    createdAt: isoDateTime(400),
  },
  {
    id: "comp-402",
    employeeId: "emp-user-4",
    rateType: "hourly",
    rate: 80,
    effectiveDate: isoDate(90),
    reason: "Annual review rate adjustment",
    approvedBy: "user-2",
    createdAt: isoDateTime(90),
  },
  // Priya Sharma (user-5) — subcontractor
  {
    id: "comp-501",
    employeeId: "emp-user-5",
    rateType: "contract",
    rate: 130,
    effectiveDate: isoDate(300),
    reason: "Subcontractor agreement — Technical Consultant",
    approvedBy: "user-1",
    createdAt: isoDateTime(300),
  },
  // Tyler Brooks (user-6) — contractor
  {
    id: "comp-601",
    employeeId: "emp-user-6",
    rateType: "hourly",
    rate: 55,
    effectiveDate: isoDate(250),
    reason: "Initial hire — CAD Technician (contractor)",
    approvedBy: "user-2",
    createdAt: isoDateTime(250),
  },
  {
    id: "comp-602",
    employeeId: "emp-user-6",
    rateType: "hourly",
    rate: 62,
    effectiveDate: isoDate(60),
    reason: "Contract renewal — rate increase",
    approvedBy: "user-2",
    createdAt: isoDateTime(60),
  },
];

const SEED_ONBOARDING_CHECKLISTS: OnboardingChecklist[] = [
  {
    id: "ob-user-1",
    employeeId: "emp-user-1",
    templateName: "Executive Onboarding",
    tasks: [
      {
        id: "ob-task-1-1",
        title: "Sign Employment Agreement",
        description: "Review and sign the principal employment agreement.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(1090),
        completedAt: isoDateTime(1090),
        completedBy: "Alexandra Reid",
      },
      {
        id: "ob-task-1-2",
        title: "Complete W-4 & I-9 Forms",
        description:
          "Submit federal tax withholding and employment eligibility forms.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(1088),
        completedAt: isoDateTime(1088),
        completedBy: "Alexandra Reid",
      },
      {
        id: "ob-task-1-3",
        title: "Set Up Benefits Enrollment",
        description: "Enroll in health, dental, vision, and 401k plans.",
        assignedTo: "hr",
        status: "completed",
        dueDate: isoDate(1080),
        completedAt: isoDateTime(1080),
        completedBy: "HR Admin",
      },
      {
        id: "ob-task-1-4",
        title: "Review Firm Handbook",
        description:
          "Read and acknowledge the firm policies and procedures handbook.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(1085),
        completedAt: isoDateTime(1085),
        completedBy: "Alexandra Reid",
      },
    ],
    completionPct: 100,
    createdAt: isoDateTime(1095),
    updatedAt: isoDateTime(1080),
  },
  {
    id: "ob-user-2",
    employeeId: "emp-user-2",
    templateName: "Management Onboarding",
    tasks: [
      {
        id: "ob-task-2-1",
        title: "Sign Employment Agreement",
        description: "Review and sign the project manager employment contract.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(726),
        completedAt: isoDateTime(726),
        completedBy: "Marcus Chen",
      },
      {
        id: "ob-task-2-2",
        title: "Complete W-4 & I-9 Forms",
        description:
          "Submit federal tax withholding and employment eligibility forms.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(724),
        completedAt: isoDateTime(724),
        completedBy: "Marcus Chen",
      },
      {
        id: "ob-task-2-3",
        title: "Project Management System Training",
        description:
          "Complete onboarding training for C-CORE OS project modules.",
        assignedTo: "manager",
        status: "completed",
        dueDate: isoDate(720),
        completedAt: isoDateTime(718),
        completedBy: "HR Admin",
      },
      {
        id: "ob-task-2-4",
        title: "Meet with Direct Reports",
        description:
          "Schedule and hold 1:1 intro meetings with each direct report.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(714),
        completedAt: isoDateTime(710),
        completedBy: "Marcus Chen",
      },
    ],
    completionPct: 100,
    createdAt: isoDateTime(730),
    updatedAt: isoDateTime(710),
  },
  {
    id: "ob-user-3",
    employeeId: "emp-user-3",
    templateName: "Staff Onboarding",
    tasks: [
      {
        id: "ob-task-3-1",
        title: "Sign Employment Agreement",
        description: "Review and sign the staff employment contract.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(544),
        completedAt: isoDateTime(544),
        completedBy: "Sofia Alvarez",
      },
      {
        id: "ob-task-3-2",
        title: "Complete W-4 & I-9 Forms",
        description:
          "Submit federal tax withholding and employment eligibility forms.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(542),
        completedAt: isoDateTime(542),
        completedBy: "Sofia Alvarez",
      },
      {
        id: "ob-task-3-3",
        title: "Obtain AIA Membership Verification",
        description:
          "Provide documentation of current AIA membership or licensure status.",
        assignedTo: "employee",
        status: "completed",
        dueDate: isoDate(540),
        completedAt: isoDateTime(539),
        completedBy: "Sofia Alvarez",
      },
      {
        id: "ob-task-3-4",
        title: "Software Access & Credential Setup",
        description: "Set up access to C-CORE OS, AutoCAD, and Revit with IT.",
        assignedTo: "hr",
        status: "completed",
        dueDate: isoDate(543),
        completedAt: isoDateTime(541),
        completedBy: "IT Admin",
      },
      {
        id: "ob-task-3-5",
        title: "Professional Certification Renewal Reminder Setup",
        description:
          "Configure automatic renewal reminder for professional certification.",
        assignedTo: "employee",
        status: "in_progress",
        dueDate: isoDate(-14), // future
        notes:
          "Certification expires in 8 months — reminder set for 60 days prior.",
      },
    ],
    completionPct: 80,
    createdAt: isoDateTime(548),
    updatedAt: isoDateTime(30),
  },
];

const SEED_PROFILES: EmployeeHRProfile[] = [
  // ── user-1: Alexandra Reid — Admin ─────────────────────────────────────────
  {
    id: "emp-user-1",
    userId: "user-1",
    employeeId: "EMP-001",
    hireDate: isoDate(1095),
    employmentStatus: "active",
    jobTitle: "System Administrator",
    department: "Executive",
    managerId: "",
    costCenter: "CC-EXEC",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 68,
    ytdAccrued: 80,
    ytdUsed: 12,
    carryOverHours: 40,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-1",
    ),
    onboardingChecklistId: "ob-user-1",
    emergencyContact: {
      name: "James Reid",
      relationship: "Spouse",
      phone: "+1 (617) 555-0142",
      email: "james.reid@email.com",
    },
    updatedAt: isoDateTime(5),
  },
  // ── user-p: Jordan Ellis — Principal ───────────────────────────────────────
  {
    id: "emp-user-p",
    userId: "user-p",
    employeeId: "EMP-002",
    hireDate: isoDate(1460),
    employmentStatus: "active",
    jobTitle: "Principal & Owner",
    department: "Executive",
    managerId: "",
    costCenter: "CC-EXEC",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 92,
    ytdAccrued: 93.31,
    ytdUsed: 16,
    carryOverHours: 40,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-p",
    ),
    emergencyContact: {
      name: "Morgan Ellis",
      relationship: "Spouse",
      phone: "+1 (206) 555-0193",
      email: "m.ellis@email.com",
    },
    updatedAt: isoDateTime(3),
  },
  // ── user-2: Marcus Chen — Project Manager ──────────────────────────────────
  {
    id: "emp-user-2",
    userId: "user-2",
    employeeId: "EMP-003",
    hireDate: isoDate(730),
    employmentStatus: "active",
    jobTitle: "Senior Project Manager",
    department: "Project Management",
    managerId: "user-1",
    costCenter: "CC-PM",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 32,
    ytdAccrued: 66.65,
    ytdUsed: 40,
    carryOverHours: 0,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-2",
    ),
    onboardingChecklistId: "ob-user-2",
    emergencyContact: {
      name: "Linda Chen",
      relationship: "Parent",
      phone: "+1 (415) 555-0219",
      email: "linda.chen@email.com",
    },
    updatedAt: isoDateTime(10),
  },
  // ── user-3: Sofia Alvarez — Staff ──────────────────────────────────────────
  {
    id: "emp-user-3",
    userId: "user-3",
    employeeId: "EMP-004",
    hireDate: isoDate(548),
    employmentStatus: "active",
    jobTitle: "Senior Consultant",
    department: "Strategy & Advisory",
    managerId: "user-2",
    costCenter: "CC-STRAT",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 12,
    ytdAccrued: 53.32,
    ytdUsed: 61,
    carryOverHours: 0,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-3",
    ),
    onboardingChecklistId: "ob-user-3",
    emergencyContact: {
      name: "Carlos Alvarez",
      relationship: "Sibling",
      phone: "+1 (305) 555-0377",
      email: "c.alvarez@email.com",
    },
    updatedAt: isoDateTime(2),
  },
  // ── user-f: Rachel Torres — Finance ───────────────────────────────────────
  {
    id: "emp-user-f",
    userId: "user-f",
    employeeId: "EMP-005",
    hireDate: isoDate(900),
    employmentStatus: "active",
    jobTitle: "Finance Director",
    department: "Finance",
    managerId: "user-1",
    costCenter: "CC-FIN",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 56,
    ytdAccrued: 53.32,
    ytdUsed: 8,
    carryOverHours: 40,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-f",
    ),
    emergencyContact: {
      name: "Miguel Torres",
      relationship: "Spouse",
      phone: "+1 (512) 555-0481",
      email: "m.torres@email.com",
    },
    updatedAt: isoDateTime(7),
  },
  // ── user-h: Devon Park — HR ────────────────────────────────────────────────
  {
    id: "emp-user-h",
    userId: "user-h",
    employeeId: "EMP-006",
    hireDate: isoDate(800),
    employmentStatus: "active",
    jobTitle: "HR Manager",
    department: "Human Resources",
    managerId: "user-1",
    costCenter: "CC-HR",
    ptoPolicy: "policy-standard-ft",
    currentPTOBalance: 60,
    ytdAccrued: 53.32,
    ytdUsed: 0,
    carryOverHours: 40,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-h",
    ),
    emergencyContact: {
      name: "Casey Park",
      relationship: "Sibling",
      phone: "+1 (503) 555-0529",
      email: "casey.park@email.com",
    },
    updatedAt: isoDateTime(14),
  },
  // ── user-4: Naomi Walsh — Staff (part-time) ────────────────────────────────
  {
    id: "emp-user-4",
    userId: "user-4",
    employeeId: "EMP-007",
    hireDate: isoDate(400),
    employmentStatus: "active",
    jobTitle: "Project Lead",
    department: "Strategy & Advisory",
    managerId: "user-2",
    costCenter: "CC-STRAT",
    ptoPolicy: "policy-parttime-20",
    currentPTOBalance: 24,
    ytdAccrued: 24.64,
    ytdUsed: 0,
    carryOverHours: 0,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-4",
    ),
    emergencyContact: {
      name: "Patrick Walsh",
      relationship: "Parent",
      phone: "+1 (617) 555-0614",
      email: "p.walsh@email.com",
    },
    updatedAt: isoDateTime(20),
  },
  // ── user-5: Priya Sharma — Subcontractor ──────────────────────────────────
  {
    id: "emp-user-5",
    userId: "user-5",
    employeeId: "EMP-008",
    hireDate: isoDate(300),
    employmentStatus: "active",
    jobTitle: "Technical Consultant",
    department: "Research & Development",
    managerId: "user-2",
    costCenter: "CC-RD",
    ptoPolicy: "policy-contractor",
    currentPTOBalance: 32,
    ytdAccrued: 40,
    ytdUsed: 8,
    carryOverHours: 0,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-5",
    ),
    emergencyContact: {
      name: "Raj Sharma",
      relationship: "Spouse",
      phone: "+1 (408) 555-0723",
      email: "raj.sharma@email.com",
    },
    updatedAt: isoDateTime(30),
  },
  // ── user-6: Tyler Brooks — Contractor ─────────────────────────────────────
  {
    id: "emp-user-6",
    userId: "user-6",
    employeeId: "EMP-009",
    hireDate: isoDate(250),
    employmentStatus: "active",
    jobTitle: "Implementation Specialist",
    department: "Delivery & Operations",
    managerId: "user-2",
    costCenter: "CC-OPS",
    ptoPolicy: "policy-contractor",
    currentPTOBalance: 32,
    ytdAccrued: 40,
    ytdUsed: 0,
    carryOverHours: 0,
    compensationHistory: SEED_COMPENSATION.filter(
      (c) => c.employeeId === "emp-user-6",
    ),
    emergencyContact: {
      name: "Dana Brooks",
      relationship: "Parent",
      phone: "+1 (720) 555-0836",
      email: "d.brooks@email.com",
    },
    updatedAt: isoDateTime(45),
  },
];

const SEED_PTO_LEDGER: PTOLedgerEntry[] = [
  // Alexandra Reid
  {
    id: "ledger-001",
    employeeId: "emp-user-1",
    type: "carryover",
    hours: 40,
    balanceAfter: 40,
    date: isoDate(90),
    description: "Annual carryover from prior year (max 40h)",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(90),
  },
  {
    id: "ledger-002",
    employeeId: "emp-user-1",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 53.33,
    date: isoDate(60),
    description: "Monthly accrual — February",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(60),
  },
  {
    id: "ledger-003",
    employeeId: "emp-user-1",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 66.66,
    date: isoDate(30),
    description: "Monthly accrual — March",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(30),
  },
  {
    id: "ledger-004",
    employeeId: "emp-user-1",
    type: "request",
    hours: -8,
    balanceAfter: 58.66,
    date: isoDate(20),
    description: "PTO used — Personal day (Apr 3)",
    requestId: "pto-req-001",
    createdAt: isoDateTime(20),
  },
  {
    id: "ledger-005",
    employeeId: "emp-user-1",
    type: "manager_grant",
    hours: 9.34,
    balanceAfter: 68,
    date: isoDate(5),
    description: "Manager bonus grant — Q1 performance recognition",
    grantedBy: "Board",
    createdAt: isoDateTime(5),
  },
  // Marcus Chen
  {
    id: "ledger-006",
    employeeId: "emp-user-2",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 13.33,
    date: isoDate(120),
    description: "Monthly accrual — December",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(120),
  },
  {
    id: "ledger-007",
    employeeId: "emp-user-2",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 26.66,
    date: isoDate(90),
    description: "Monthly accrual — January",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(90),
  },
  {
    id: "ledger-008",
    employeeId: "emp-user-2",
    type: "request",
    hours: -40,
    balanceAfter: -13.34,
    date: isoDate(70),
    description: "PTO used — Winter vacation (Jan 6–10, rejected — see note)",
    requestId: "pto-002",
    createdAt: isoDateTime(70),
  },
  {
    id: "ledger-009",
    employeeId: "emp-user-2",
    type: "adjustment",
    hours: 13.34,
    balanceAfter: 0,
    date: isoDate(68),
    description: "Admin correction — reversal of rejected PTO deduction",
    grantedBy: "user-1",
    createdAt: isoDateTime(68),
  },
  {
    id: "ledger-010",
    employeeId: "emp-user-2",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 13.33,
    date: isoDate(60),
    description: "Monthly accrual — February",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(60),
  },
  {
    id: "ledger-011",
    employeeId: "emp-user-2",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 26.66,
    date: isoDate(30),
    description: "Monthly accrual — March",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(30),
  },
  {
    id: "ledger-012",
    employeeId: "emp-user-2",
    type: "manager_grant",
    hours: 5.34,
    balanceAfter: 32,
    date: isoDate(3),
    description: "Manager grant — project milestone bonus",
    grantedBy: "user-1",
    createdAt: isoDateTime(3),
  },
  // Sofia Alvarez
  {
    id: "ledger-013",
    employeeId: "emp-user-3",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 13.33,
    date: isoDate(150),
    description: "Monthly accrual — November",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(150),
  },
  {
    id: "ledger-014",
    employeeId: "emp-user-3",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 26.66,
    date: isoDate(120),
    description: "Monthly accrual — December",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(120),
  },
  {
    id: "ledger-015",
    employeeId: "emp-user-3",
    type: "request",
    hours: -32,
    balanceAfter: -5.34,
    date: isoDate(95),
    description:
      "PTO used — Holiday vacation (Dec 23–27, approved by Marcus Chen)",
    requestId: "pto-004",
    createdAt: isoDateTime(95),
  },
  {
    id: "ledger-016",
    employeeId: "emp-user-3",
    type: "adjustment",
    hours: 5.34,
    balanceAfter: 0,
    date: isoDate(94),
    description: "Admin balance correction post-holiday",
    grantedBy: "user-1",
    createdAt: isoDateTime(94),
  },
  {
    id: "ledger-017",
    employeeId: "emp-user-3",
    type: "accrual",
    hours: 13.33,
    balanceAfter: 13.33,
    date: isoDate(60),
    description: "Monthly accrual — February",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(60),
  },
  {
    id: "ledger-018",
    employeeId: "emp-user-3",
    type: "request",
    hours: -8,
    balanceAfter: 5.33,
    date: isoDate(40),
    description: "PTO used — Sick day (Mar 14)",
    requestId: "pto-req-003",
    createdAt: isoDateTime(40),
  },
  {
    id: "ledger-019",
    employeeId: "emp-user-3",
    type: "accrual",
    hours: 6.67,
    balanceAfter: 12,
    date: isoDate(14),
    description: "Monthly accrual — March (partial)",
    policyId: "policy-standard-ft",
    createdAt: isoDateTime(14),
  },
];

const SEED_PERFORMANCE_NOTES: PerformanceNote[] = [
  {
    id: "perf-001",
    employeeId: "emp-user-2",
    authorId: "user-1",
    authorName: "Alexandra Reid",
    date: isoDate(45),
    category: "positive",
    content:
      "Marcus delivered the Riverside Tower milestone on time despite a 3-week scope change mid-sprint. Client feedback was excellent. Recommend recognizing at the firm-wide Q1 review.",
    visibility: "hr_visible",
    reviewCycleId: "review-2025-q1",
    createdAt: isoDateTime(45),
  },
  {
    id: "perf-002",
    employeeId: "emp-user-2",
    authorId: "user-1",
    authorName: "Alexandra Reid",
    date: isoDate(15),
    category: "constructive",
    content:
      "Resource allocation documentation for Harbor Bridge was incomplete at handoff. Recommend establishing a project close-out checklist Marcus follows for all future handoffs. Not a blocker — just a quality improvement.",
    visibility: "manager_only",
    createdAt: isoDateTime(15),
  },
  {
    id: "perf-003",
    employeeId: "emp-user-3",
    authorId: "user-2",
    authorName: "Marcus Chen",
    date: isoDate(22),
    category: "positive",
    content:
      "Sofia's work on the Civic Center engagement has been outstanding. The technical deliverables were submitted two days early and required zero revision from the client team. This kind of ownership is exactly what we need on complex projects.",
    visibility: "hr_visible",
    reviewCycleId: "review-2025-q1",
    createdAt: isoDateTime(22),
  },
  {
    id: "perf-004",
    employeeId: "emp-user-1",
    authorId: "user-1",
    authorName: "Alexandra Reid",
    date: isoDate(10),
    category: "general",
    content:
      "Annual self-assessment complete. Key goals for FY2026: expand the firm's public sector project portfolio by 20%, implement the new resource forecasting system firm-wide, and mentor two junior consultants toward senior certification.",
    visibility: "hr_visible",
    reviewCycleId: "review-2025-annual",
    createdAt: isoDateTime(10),
  },
];

const SEED_COMPLIANCE_DOCS: ComplianceDocument[] = [
  {
    id: "cdoc-001",
    employeeId: "emp-user-1",
    docType: "i9",
    fileName: "Alexandra_Reid_I9.pdf",
    uploadedBy: "HR Admin",
    uploadedAt: isoDateTime(1090),
    expiryDate: isoDate(-90), // expired 3 months ago
    expiryAlertDays: 30,
    status: "expired",
  },
  {
    id: "cdoc-002",
    employeeId: "emp-user-1",
    docType: "nda",
    fileName: "Alexandra_Reid_NDA_2023.pdf",
    uploadedBy: "user-1",
    uploadedAt: isoDateTime(730),
    expiryDate: isoDate(275), // expires in ~9 months
    expiryAlertDays: 60,
    status: "active",
  },
  {
    id: "cdoc-003",
    employeeId: "emp-user-2",
    docType: "certification",
    fileName: "Marcus_Chen_PMP_Cert.pdf",
    uploadedBy: "user-2",
    uploadedAt: isoDateTime(400),
    expiryDate: isoDate(25), // expires very soon
    expiryAlertDays: 30,
    status: "expiring_soon",
  },
  {
    id: "cdoc-004",
    employeeId: "emp-user-2",
    docType: "handbook_ack",
    fileName: "Marcus_Chen_Handbook_Ack_2024.pdf",
    uploadedBy: "HR Admin",
    uploadedAt: isoDateTime(200),
    expiryAlertDays: 30,
    status: "active",
  },
  {
    id: "cdoc-005",
    employeeId: "emp-user-3",
    docType: "certification",
    fileName: "Sofia_Alvarez_AIA_License.pdf",
    uploadedBy: "user-3",
    uploadedAt: isoDateTime(300),
    expiryDate: isoDate(240), // expires in ~8 months
    expiryAlertDays: 60,
    status: "active",
  },
  {
    id: "cdoc-006",
    employeeId: "emp-user-3",
    docType: "w4",
    fileName: "Sofia_Alvarez_W4_2025.pdf",
    uploadedBy: "HR Admin",
    uploadedAt: isoDateTime(90),
    expiryAlertDays: 30,
    status: "active",
  },
];

// ─── Context ──────────────────────────────────────────────────────────────────

const HRContext = createContext<HRContextValue | null>(null);

export function HRProvider({ children }: { children: ReactNode }) {
  const { logUpdate, logAction } = useAudit();
  const { user } = useAuth();

  const [policies, setPolicies] = useState<PTOPolicy[]>(SEED_POLICIES);
  const [employeeProfiles, setEmployeeProfiles] =
    useState<EmployeeHRProfile[]>(SEED_PROFILES);
  const [ptoLedger, setPtoLedger] = useState<PTOLedgerEntry[]>(SEED_PTO_LEDGER);
  const [onboardingChecklists, setOnboardingChecklists] = useState<
    OnboardingChecklist[]
  >(SEED_ONBOARDING_CHECKLISTS);
  const [performanceNotes, setPerformanceNotes] = useState<PerformanceNote[]>(
    SEED_PERFORMANCE_NOTES,
  );
  const [complianceDocuments, setComplianceDocuments] =
    useState<ComplianceDocument[]>(SEED_COMPLIANCE_DOCS);

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const actorFromUser = useCallback(
    () => ({
      id: user?.id ?? "system",
      name: user?.name ?? "System",
      role: user?.role ?? "admin",
    }),
    [user],
  );

  const firmId = user?.firmId ?? "firm-1";

  // ─── Policy CRUD ────────────────────────────────────────────────────────────

  const createPolicy = useCallback(
    (data: Omit<PTOPolicy, "id" | "createdAt" | "updatedAt">): PTOPolicy => {
      const now = new Date().toISOString();
      const policy: PTOPolicy = {
        ...data,
        id: uid("policy"),
        createdAt: now,
        updatedAt: now,
      };
      setPolicies((prev) => [...prev, policy]);
      logAction(
        "pto_policy" as Parameters<typeof logAction>[0],
        policy.id,
        policy.name,
        "created",
        actorFromUser(),
        firmId,
      );
      return policy;
    },
    [logAction, actorFromUser, firmId],
  );

  const updatePolicy = useCallback(
    (id: string, updates: Partial<PTOPolicy>) => {
      setPolicies((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const changes = (Object.keys(updates) as (keyof PTOPolicy)[])
            .filter((k) => k !== "updatedAt" && p[k] !== updates[k])
            .map((k) => ({
              field: String(k),
              oldValue: String(p[k] ?? ""),
              newValue: String(updates[k] ?? ""),
            }));
          logUpdate(
            "pto_policy" as Parameters<typeof logUpdate>[0],
            id,
            p.name,
            changes,
            actorFromUser(),
            firmId,
          );
          return { ...p, ...updates, updatedAt: new Date().toISOString() };
        }),
      );
    },
    [logUpdate, actorFromUser, firmId],
  );

  const deletePolicy = useCallback(
    (id: string) => {
      const policy = policies.find((p) => p.id === id);
      if (!policy) return;
      logAction(
        "pto_policy" as Parameters<typeof logAction>[0],
        id,
        policy.name,
        "archived",
        actorFromUser(),
        firmId,
        "Policy archived — not deleted.",
      );
      setPolicies((prev) => prev.filter((p) => p.id !== id));
    },
    [policies, logAction, actorFromUser, firmId],
  );

  const assignPolicyToEmployee = useCallback(
    (employeeId: string, policyId: string) => {
      setEmployeeProfiles((prev) =>
        prev.map((ep) => {
          if (ep.id !== employeeId) return ep;
          const oldPolicyId = ep.ptoPolicy;
          logUpdate(
            "employee_hr_profile" as Parameters<typeof logUpdate>[0],
            employeeId,
            ep.jobTitle,
            [
              {
                field: "PTO Policy",
                oldValue: oldPolicyId,
                newValue: policyId,
              },
            ],
            actorFromUser(),
            firmId,
          );
          return {
            ...ep,
            ptoPolicy: policyId,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
    },
    [logUpdate, actorFromUser, firmId],
  );

  // ─── PTO Operations ─────────────────────────────────────────────────────────

  const grantPTOHours = useCallback(
    (employeeId: string, hours: number, reason: string, grantedBy: string) => {
      let newBalance = 0;
      setEmployeeProfiles((prev) =>
        prev.map((ep) => {
          if (ep.id !== employeeId) return ep;
          newBalance = ep.currentPTOBalance + hours;
          return {
            ...ep,
            currentPTOBalance: newBalance,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
      const entry: PTOLedgerEntry = {
        id: uid("ledger"),
        employeeId,
        type: "manager_grant",
        hours,
        balanceAfter: newBalance,
        date: new Date().toISOString().slice(0, 10),
        description: reason,
        grantedBy,
        createdAt: new Date().toISOString(),
      };
      setPtoLedger((prev) => [entry, ...prev]);
      logAction(
        "pto_ledger" as Parameters<typeof logAction>[0],
        entry.id,
        `PTO Grant — ${hours}h to ${employeeId}`,
        "created",
        actorFromUser(),
        firmId,
        reason,
      );
    },
    [logAction, actorFromUser, firmId],
  );

  const adjustPTOBalance = useCallback(
    (employeeId: string, hours: number, reason: string, adjustedBy: string) => {
      let newBalance = 0;
      setEmployeeProfiles((prev) =>
        prev.map((ep) => {
          if (ep.id !== employeeId) return ep;
          newBalance = ep.currentPTOBalance + hours;
          return {
            ...ep,
            currentPTOBalance: newBalance,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
      const entry: PTOLedgerEntry = {
        id: uid("ledger"),
        employeeId,
        type: "adjustment",
        hours,
        balanceAfter: newBalance,
        date: new Date().toISOString().slice(0, 10),
        description: reason,
        grantedBy: adjustedBy,
        createdAt: new Date().toISOString(),
      };
      setPtoLedger((prev) => [entry, ...prev]);
      logAction(
        "pto_ledger" as Parameters<typeof logAction>[0],
        entry.id,
        `PTO Adjustment — ${hours >= 0 ? "+" : ""}${hours}h for ${employeeId}`,
        "updated",
        actorFromUser(),
        firmId,
        reason,
      );
    },
    [logAction, actorFromUser, firmId],
  );

  const getLedgerForEmployee = useCallback(
    (employeeId: string): PTOLedgerEntry[] =>
      [...ptoLedger]
        .filter((e) => e.employeeId === employeeId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [ptoLedger],
  );

  // ─── Checklist Operations ────────────────────────────────────────────────────

  const completeChecklistTask = useCallback(
    (checklistId: string, taskId: string, completedBy: string) => {
      setOnboardingChecklists((prev) =>
        prev.map((cl) => {
          if (cl.id !== checklistId) return cl;
          const updatedTasks = cl.tasks.map((t) => {
            if (t.id !== taskId) return t;
            return {
              ...t,
              status: "completed" as ChecklistTaskStatus,
              completedAt: new Date().toISOString(),
              completedBy,
            };
          });
          const pct = computeChecklistPct(updatedTasks);
          logAction(
            "onboarding_task" as Parameters<typeof logAction>[0],
            taskId,
            updatedTasks.find((t) => t.id === taskId)?.title ?? taskId,
            "updated",
            actorFromUser(),
            firmId,
            `Marked complete by ${completedBy}`,
          );
          return {
            ...cl,
            tasks: updatedTasks,
            completionPct: pct,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
    },
    [logAction, actorFromUser, firmId],
  );

  // ─── Compensation ────────────────────────────────────────────────────────────

  const addCompensationRecord = useCallback(
    (record: Omit<CompensationRecord, "id" | "createdAt">) => {
      const full: CompensationRecord = {
        ...record,
        id: uid("comp"),
        createdAt: new Date().toISOString(),
      };
      setEmployeeProfiles((prev) =>
        prev.map((ep) => {
          if (ep.id !== record.employeeId) return ep;
          return {
            ...ep,
            compensationHistory: [full, ...ep.compensationHistory],
            updatedAt: new Date().toISOString(),
          };
        }),
      );
      logAction(
        "compensation" as Parameters<typeof logAction>[0],
        full.id,
        `Compensation update — ${record.employeeId}`,
        "created",
        actorFromUser(),
        firmId,
        record.reason,
      );
    },
    [logAction, actorFromUser, firmId],
  );

  const getCompensationHistory = useCallback(
    (employeeId: string): CompensationRecord[] => {
      const profile = employeeProfiles.find((ep) => ep.id === employeeId);
      return profile
        ? [...profile.compensationHistory].sort(
            (a, b) =>
              new Date(b.effectiveDate).getTime() -
              new Date(a.effectiveDate).getTime(),
          )
        : [];
    },
    [employeeProfiles],
  );

  // ─── Performance Notes ────────────────────────────────────────────────────────

  const addPerformanceNote = useCallback(
    (note: Omit<PerformanceNote, "id" | "createdAt">) => {
      const full: PerformanceNote = {
        ...note,
        id: uid("perf"),
        createdAt: new Date().toISOString(),
      };
      setPerformanceNotes((prev) => [full, ...prev]);
      logAction(
        "performance_note" as Parameters<typeof logAction>[0],
        full.id,
        `Performance note — ${note.category} by ${note.authorName}`,
        "created",
        actorFromUser(),
        firmId,
      );
    },
    [logAction, actorFromUser, firmId],
  );

  const editPerformanceNote = useCallback(
    (
      noteId: string,
      updates: Partial<Pick<PerformanceNote, "content" | "category">>,
    ) => {
      setPerformanceNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId) return n;
          const changes = (Object.keys(updates) as (keyof typeof updates)[])
            .filter((k) => n[k] !== updates[k])
            .map((k) => ({
              field: String(k),
              oldValue: String(n[k] ?? ""),
              newValue: String(updates[k] ?? ""),
            }));
          logUpdate(
            "performance_note" as Parameters<typeof logUpdate>[0],
            noteId,
            `Performance note — ${n.category}`,
            changes,
            actorFromUser(),
            firmId,
          );
          return { ...n, ...updates };
        }),
      );
    },
    [logUpdate, actorFromUser, firmId],
  );

  // ─── Compliance Documents ─────────────────────────────────────────────────────

  const addComplianceDoc = useCallback(
    (doc: Omit<ComplianceDocument, "id" | "status">) => {
      const now = new Date();
      let status: ComplianceDocStatus = "active";
      if (doc.expiryDate) {
        const expiry = new Date(doc.expiryDate);
        const diffDays = Math.ceil(
          (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        );
        if (diffDays < 0) status = "expired";
        else if (diffDays <= doc.expiryAlertDays) status = "expiring_soon";
      }
      const full: ComplianceDocument = { ...doc, id: uid("cdoc"), status };
      setComplianceDocuments((prev) => [full, ...prev]);
      logAction(
        "compliance_doc" as Parameters<typeof logAction>[0],
        full.id,
        doc.fileName,
        "created",
        actorFromUser(),
        firmId,
      );
    },
    [logAction, actorFromUser, firmId],
  );

  const updateDocStatus = useCallback(
    (docId: string, status: ComplianceDocStatus) => {
      setComplianceDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== docId) return d;
          logUpdate(
            "compliance_doc" as Parameters<typeof logUpdate>[0],
            docId,
            d.fileName,
            [{ field: "status", oldValue: d.status, newValue: status }],
            actorFromUser(),
            firmId,
          );
          return { ...d, status };
        }),
      );
    },
    [logUpdate, actorFromUser, firmId],
  );

  const getExpiringDocuments = useCallback(
    (withinDays: number): ComplianceDocument[] => {
      const now = new Date();
      return complianceDocuments.filter((d) => {
        if (!d.expiryDate) return false;
        const expiry = new Date(d.expiryDate);
        const diffDays = Math.ceil(
          (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        );
        return diffDays >= 0 && diffDays <= withinDays;
      });
    },
    [complianceDocuments],
  );

  // ─── Profile Access ──────────────────────────────────────────────────────────

  const getProfileForUser = useCallback(
    (userId: string): EmployeeHRProfile | undefined =>
      employeeProfiles.find((ep) => ep.userId === userId),
    [employeeProfiles],
  );

  // ─── Employee CRUD ────────────────────────────────────────────────────────────

  const updateEmployeeProfile = useCallback(
    (id: string, updates: Partial<EmployeeHRProfile>) => {
      setEmployeeProfiles((prev) =>
        prev.map((ep) => {
          if (ep.id !== id) return ep;
          const changes = (Object.keys(updates) as (keyof EmployeeHRProfile)[])
            .filter((k) => k !== "updatedAt" && ep[k] !== updates[k])
            .map((k) => ({
              field: String(k),
              oldValue: String(ep[k] ?? ""),
              newValue: String(updates[k] ?? ""),
            }));
          if (changes.length > 0) {
            logUpdate(
              "employee_hr_profile" as Parameters<typeof logUpdate>[0],
              id,
              ep.jobTitle,
              changes,
              actorFromUser(),
              firmId,
            );
          }
          return { ...ep, ...updates, updatedAt: new Date().toISOString() };
        }),
      );
    },
    [logUpdate, actorFromUser, firmId],
  );

  const addEmployeeProfile = useCallback(
    (
      profile: Omit<EmployeeHRProfile, "id" | "updatedAt">,
    ): EmployeeHRProfile => {
      const newProfile: EmployeeHRProfile = {
        ...profile,
        id: uid("emp"),
        updatedAt: new Date().toISOString(),
      };
      setEmployeeProfiles((prev) => [...prev, newProfile]);
      logAction(
        "employee_hr_profile" as Parameters<typeof logAction>[0],
        newProfile.id,
        profile.jobTitle,
        "created",
        actorFromUser(),
        firmId,
        `New employee profile created: ${profile.jobTitle}`,
      );
      return newProfile;
    },
    [logAction, actorFromUser, firmId],
  );

  // ─── Analytics ───────────────────────────────────────────────────────────────

  const getHRAnalytics = useCallback((): HRAnalyticsSummary => {
    const headcountByRole: Record<UserRole, number> = {
      admin: 0,
      principal: 0,
      project_manager: 0,
      staff: 0,
      finance: 0,
      hr: 0,
    };
    const headcountByStatus: Record<EmploymentStatus, number> = {
      active: 0,
      on_leave: 0,
      offboarding: 0,
      terminated: 0,
    };

    // We use employeeProfiles as the headcount source
    for (const ep of employeeProfiles) {
      headcountByStatus[ep.employmentStatus] =
        (headcountByStatus[ep.employmentStatus] ?? 0) + 1;
    }

    // Role headcount — derive dynamically from EMPLOYEE_DISPLAY_MAP keyed by userId
    for (const ep of employeeProfiles) {
      const role = EMPLOYEE_DISPLAY_MAP[ep.userId]?.role ?? "staff";
      headcountByRole[role] = (headcountByRole[role] ?? 0) + 1;
    }

    const activeProfiles = employeeProfiles.filter(
      (ep) => ep.employmentStatus === "active",
    );
    const totalAllocated = activeProfiles.reduce(
      (sum, ep) =>
        sum +
        (policies.find((p) => p.id === ep.ptoPolicy)?.annualAllotmentHours ??
          0),
      0,
    );
    const totalUsedYtd = activeProfiles.reduce(
      (sum, ep) => sum + ep.ytdUsed,
      0,
    );
    const totalRemaining = activeProfiles.reduce(
      (sum, ep) => sum + ep.currentPTOBalance,
      0,
    );
    const avgBalanceHours =
      activeProfiles.length > 0 ? totalRemaining / activeProfiles.length : 0;

    const employeesAbove80Pct = activeProfiles.filter((ep) => {
      const policy = policies.find((p) => p.id === ep.ptoPolicy);
      if (!policy) return false;
      return ep.ytdUsed / policy.annualAllotmentHours >= 0.8;
    }).length;

    const employeesBelow20Pct = activeProfiles.filter((ep) => {
      const policy = policies.find((p) => p.id === ep.ptoPolicy);
      if (!policy) return false;
      return ep.currentPTOBalance / policy.annualAllotmentHours <= 0.2;
    }).length;

    const allCompensation = employeeProfiles.flatMap(
      (ep) => ep.compensationHistory,
    );
    const latestComp = employeeProfiles.map(
      (ep) =>
        ep.compensationHistory.sort(
          (a, b) =>
            new Date(b.effectiveDate).getTime() -
            new Date(a.effectiveDate).getTime(),
        )[0],
    );

    const totalAnnualPayroll = latestComp.reduce((sum, c) => {
      if (!c) return sum;
      if (c.rateType === "salary") return sum + c.rate;
      if (c.rateType === "hourly") return sum + c.rate * 2080;
      return sum + c.rate * 1040;
    }, 0);

    const hourlyRates = allCompensation
      .filter((c) => c.rateType === "hourly")
      .map((c) => c.rate);
    const avgHourlyRate =
      hourlyRates.length > 0
        ? hourlyRates.reduce((s, r) => s + r, 0) / hourlyRates.length
        : 0;

    const byEmploymentType: Record<EmploymentType, number> = {
      full_time: 0,
      part_time: 0,
      subcontractor: 0,
      contractor: 0,
    };

    const now = new Date();
    const upcomingExpirations = complianceDocuments.filter((d) => {
      if (!d.expiryDate) return false;
      const expiry = new Date(d.expiryDate);
      const diffDays = Math.ceil(
        (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );
      return diffDays >= 0 && diffDays <= 60;
    });

    const allTasks = onboardingChecklists.flatMap((cl) => cl.tasks);
    const completedTasks = allTasks.filter((t) => t.status === "completed");
    const inProgressTasks = allTasks.filter((t) => t.status === "in_progress");

    return {
      headcountByRole,
      headcountByStatus,
      ptoDistribution: {
        totalAllocated,
        totalUsedYtd,
        totalRemaining,
        avgBalanceHours,
        employeesAbove80Pct,
        employeesBelow20Pct,
      },
      upcomingExpirations,
      compensationTotals: {
        totalAnnualPayroll,
        avgHourlyRate,
        byEmploymentType,
      },
      onboardingProgress: {
        total: allTasks.length,
        complete: completedTasks.length,
        inProgress: inProgressTasks.length,
      },
    };
  }, [employeeProfiles, policies, complianceDocuments, onboardingChecklists]);

  // ─── Provider ────────────────────────────────────────────────────────────────

  return (
    <HRContext.Provider
      value={{
        policies,
        employeeProfiles,
        ptoLedger,
        onboardingChecklists,
        performanceNotes,
        complianceDocuments,
        createPolicy,
        updatePolicy,
        deletePolicy,
        assignPolicyToEmployee,
        grantPTOHours,
        adjustPTOBalance,
        getLedgerForEmployee,
        completeChecklistTask,
        addCompensationRecord,
        getCompensationHistory,
        addPerformanceNote,
        editPerformanceNote,
        addComplianceDoc,
        updateDocStatus,
        getExpiringDocuments,
        getProfileForUser,
        getHRAnalytics,
        updateEmployeeProfile,
        addEmployeeProfile,
      }}
    >
      {children}
    </HRContext.Provider>
  );
}

export function useHR(): HRContextValue {
  const ctx = useContext(HRContext);
  if (!ctx) throw new Error("useHR must be used within HRProvider");
  return ctx;
}

export default HRContext;
