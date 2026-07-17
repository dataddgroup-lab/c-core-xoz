// Demo data hooks — uses local mock data for MVP
// When backend domain methods are added, swap the queryFn bodies

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

export interface Project {
  id: string;
  name: string;
  clientName: string;
  status: "active" | "on_hold" | "completed" | "archived";
  contractType: "time_and_materials" | "fixed_fee" | "hourly";
  budget: number;
  spent: number;
  startDate: string;
  endDate: string;
  managerId: string;
  firmId: string;
  description: string;
  contractHours: number; // NEW — total contract hour pool
  isArchived: boolean;
}

export interface TimeEntry {
  id: string;
  projectId: string;
  projectName: string;
  userId: string;
  userName: string;
  date: string;
  hours: number;
  billableHours: number;
  activity: string;
  notes: string;
  status: "draft" | "submitted" | "approved" | "rejected";
  firmId: string;
}

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "subcontractor"
  | "contractor";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  title: string;
  firmId: string;
  billableRate: number;
  costRate: number;
  // Resource planning fields
  employmentType: EmploymentType;
  weeklyHours: number; // defined weekly hours (40, 20, custom)
  availabilityPct: number; // 0–100, fraction actually bookable
  skills: string[];
  teamName?: string;
}

// ── New resource / grid types ─────────────────────────────────────────────────

export type ResourceAllocation = {
  id: string;
  firmId: string;
  projectId: string;
  userId: string;
  allocatedHours: number;
  weeklyCapHours: number;
  role: string;
  notes: string;
  startDate: number;
  endDate?: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  /** R4: live logged hours from time entries — updated via TeamContext */
  loggedHours?: number;
};

export type AllocationSummary = {
  userId: string;
  projectId: string;
  allocatedHours: number;
  loggedHours: number;
  remainingHours: number;
  utilizationPct: number;
  weeklyCapHours: number;
};

export type ProjectBudgetStatus = {
  projectId: string;
  contractHours: number;
  totalAllocatedHours: number;
  totalLoggedHours: number;
  remainingContractHours: number;
  remainingAllocatedHours: number;
  utilizationPct: number;
  runwayDays: number;
  budgetHealthStatus: "on-track" | "warning" | "critical";
};

export type TimeCategory = {
  id: string;
  firmId: string;
  name: string;
  code: string;
  description: string;
  isBillable: boolean;
  isSystemDefined: boolean;
  color: string;
  icon: string;
  isActive: boolean;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
};

export type TimeCategoryEntry = {
  id: string;
  categoryId: string;
  userId: string;
  firmId: string;
  date: number;
  hours: number;
  notes: string;
  weekNumber: number;
  year: number;
  createdAt: number;
  updatedAt: number;
};

export type WeeklyTimeGridRow = {
  type: "project" | "category";
  id: string; // projectId or categoryId
  name: string;
  color?: string;
  code?: string;
  isBillable: boolean;
  allocatedHours?: number;
  weeklyCapHours?: number;
  entries: {
    [dayKey: string]: { hours: number; notes: string; entryId?: string };
  };
  totalHours: number;
  budgetStatus?: "on-track" | "warning" | "critical";
  utilizationPct?: number;
};

// ── Demo seed data ─────────────────────────────────────────────────────────────

export const DEMO_PROJECTS: Project[] = [
  {
    id: "proj-1",
    name: "Civic Center Renovation",
    clientName: "City of Westlake",
    status: "active",
    contractType: "time_and_materials",
    budget: 485000,
    spent: 213500,
    startDate: "2025-01-15",
    endDate: "2025-12-31",
    managerId: "user-2", // Marcus Chen manages proj-1
    firmId: "firm-1",
    contractHours: 500,
    isArchived: false,
    description:
      "Full renovation of the historic civic center building, including structural reinforcement and interior redesign.",
  },
  {
    id: "proj-2",
    name: "Harbor District Mixed-Use",
    clientName: "Portside Development LLC",
    status: "active",
    contractType: "fixed_fee",
    budget: 1200000,
    spent: 560000,
    startDate: "2024-09-01",
    endDate: "2026-06-30",
    managerId: "user-2",
    firmId: "firm-1",
    contractHours: 300,
    isArchived: false,
    description:
      "6-story mixed-use development with retail on ground floor and residential above. Sustainability-certified target.",
  },
  {
    id: "proj-3",
    name: "Ridgeline Corporate Campus",
    clientName: "Apex Technologies Inc.",
    status: "active",
    contractType: "time_and_materials",
    budget: 2750000,
    spent: 890000,
    startDate: "2025-03-01",
    endDate: "2027-02-28",
    managerId: "user-2",
    firmId: "firm-1",
    contractHours: 200,
    isArchived: false,
    description:
      "Three-building corporate headquarters campus with shared amenities, parking structures, and landscaping.",
  },
  {
    id: "proj-4",
    name: "Sunset Elementary School",
    clientName: "Westlake Unified School District",
    status: "on_hold",
    contractType: "fixed_fee",
    budget: 320000,
    spent: 45000,
    startDate: "2025-07-01",
    endDate: "2026-04-30",
    managerId: "user-2",
    firmId: "firm-1",
    contractHours: 350,
    isArchived: false,
    description:
      "New elementary school building with classrooms, library, gymnasium, and outdoor learning spaces.",
  },
  {
    id: "proj-5",
    name: "Meridian Tower Feasibility",
    clientName: "Meridian Properties Group",
    status: "completed",
    contractType: "hourly",
    budget: 75000,
    spent: 72300,
    startDate: "2024-11-01",
    endDate: "2025-02-28",
    managerId: "user-1",
    firmId: "firm-1",
    contractHours: 80,
    isArchived: false,
    description:
      "Feasibility study and conceptual design for a 22-story mixed-use tower in the downtown corridor.",
  },
];

export const DEMO_TIME_ENTRIES: TimeEntry[] = [
  {
    id: "te-1",
    projectId: "proj-1",
    projectName: "Civic Center Renovation",
    userId: "user-3",
    userName: "Sofia Alvarez",
    date: "2026-04-10",
    hours: 8,
    billableHours: 8,
    activity: "Technical Work",
    notes:
      "Completed technical analysis for east wing deliverables. Coordinated with lead consultant on key findings.",
    status: "approved",
    firmId: "firm-1",
  },
  {
    id: "te-2",
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    userId: "user-3",
    userName: "Sofia Alvarez",
    date: "2026-04-11",
    hours: 6.5,
    billableHours: 6.5,
    activity: "Deliverable Preparation",
    notes:
      "Updated project deliverables for phases 3–5. Incorporated stakeholder revisions.",
    status: "submitted",
    firmId: "firm-1",
  },
  {
    id: "te-3",
    projectId: "proj-3",
    projectName: "Ridgeline Corporate Campus",
    userId: "user-2",
    userName: "Marcus Chen",
    date: "2026-04-11",
    hours: 4,
    billableHours: 4,
    activity: "Project Management",
    notes:
      "Weekly client coordination call. Reviewed milestone schedule and change order analysis.",
    status: "approved",
    firmId: "firm-1",
  },
  {
    id: "te-4",
    projectId: "proj-1",
    projectName: "Civic Center Renovation",
    userId: "user-3",
    userName: "Sofia Alvarez",
    date: "2026-04-12",
    hours: 7.5,
    billableHours: 7,
    activity: "Client Meetings",
    notes:
      "Presented solution approach to client. Incorporated feedback into next iteration.",
    status: "draft",
    firmId: "firm-1",
  },
  {
    id: "te-5",
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    userId: "user-1",
    userName: "Alexandra Reid",
    date: "2026-04-09",
    hours: 3,
    billableHours: 3,
    activity: "Review & QA",
    notes:
      "QA review of deliverable package. Verified compliance and quality standards.",
    status: "approved",
    firmId: "firm-1",
  },
];

// ── Master Data ───────────────────────────────────────────────────────────────

export const SERVICE_TYPES = [
  "Project Management",
  "Strategy & Advisory",
  "Research & Analysis",
  "Technical Consulting",
  "Implementation & Delivery",
  "Quality Assurance",
  "Regulatory & Compliance",
  "Data & Analytics",
  "Process Improvement",
  "Training & Enablement",
  "Business Development",
  "Stakeholder Engagement",
  "Feasibility Studies",
  "Documentation & Reporting",
  "Program Management",
  "Change Management",
  "Financial Advisory",
  "Technology Consulting",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export const EXPENSE_CATEGORIES_MASTER = [
  "Travel & Transportation",
  "Accommodation & Lodging",
  "Meals & Entertainment",
  "Software & Subscriptions",
  "Equipment & Supplies",
  "Professional Development",
  "Printing & Materials",
  "Conference & Events",
  "Client Entertainment",
  "Communications",
  "Consulting Fees",
  "Subcontractor Costs",
  "Professional Fees",
  "Marketing & Business Development",
  "Research & Testing",
  "Miscellaneous",
] as const;

export const BILLING_RATES: { role: string; rate: number }[] = [
  { role: "Principal / Owner", rate: 250 },
  { role: "Project Manager", rate: 195 },
  { role: "Senior Consultant", rate: 175 },
  { role: "Consultant", rate: 145 },
  { role: "Analyst", rate: 115 },
  { role: "Technical Lead", rate: 185 },
  { role: "Specialist", rate: 160 },
  { role: "Associate", rate: 95 },
  { role: "Administrative", rate: 65 },
];

export const PROJECT_TYPES = [
  "Fixed Fee",
  "Time & Materials",
  "Retainer",
  "Milestone-Based",
  "Cost-Plus",
  "Not-to-Exceed",
  "Subscription",
  "Internal",
  "Pro Bono",
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

export const CONTRACT_TYPES = [
  "Time & Materials (T&M)",
  "Fixed Fee / Lump Sum",
  "Retainer",
  "Hourly Not-to-Exceed",
  "Cost Plus Fixed Fee",
  "Milestone-Based",
  "Subscription",
  "Hybrid (Phase-based)",
] as const;

export type ContractType = (typeof CONTRACT_TYPES)[number];

export const NON_PROJECT_TIME_CATEGORIES = [
  "Business Development",
  "Administrative",
  "Training & Development",
  "Internal Meetings",
  "Sick Leave",
  "Holiday",
  "Jury Duty",
  "Volunteer & Community",
  "Research & Innovation",
  "Planning & Strategy",
  "Collaboration",
] as const;

export type NonProjectTimeCategory =
  (typeof NON_PROJECT_TIME_CATEGORIES)[number];

// ── Demo Users (all 6 roles) ───────────────────────────────────────────────────

export const DEMO_USERS: User[] = [
  {
    id: "user-1",
    name: "Alexandra Reid",
    email: "alexandra.reid@meridianae.com",
    role: "admin",
    title: "System Administrator",
    firmId: "firm-1",
    billableRate: 285,
    costRate: 145,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 70,
    skills: [
      "Project Leadership",
      "Business Development",
      "QA/QC",
      "Client Relations",
    ],
    teamName: "Leadership",
  },
  {
    id: "user-p",
    name: "Jordan Ellis",
    email: "jordan.ellis@meridianae.com",
    role: "principal",
    title: "Principal & Owner",
    firmId: "firm-1",
    billableRate: 250,
    costRate: 155,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 65,
    skills: [
      "Firm Strategy",
      "Business Development",
      "Executive Leadership",
      "Client Relations",
      "QA/QC",
    ],
    teamName: "Leadership",
  },
  {
    id: "user-2",
    name: "Marcus Chen",
    email: "marcus.chen@meridianae.com",
    role: "project_manager",
    title: "Project Manager",
    firmId: "firm-1",
    billableRate: 195,
    costRate: 110,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 90,
    skills: ["Project Management", "Scheduling", "Client Communication", "BIM"],
    teamName: "Projects",
  },
  {
    id: "user-3",
    name: "Sofia Alvarez",
    email: "sofia.alvarez@meridianae.com",
    role: "staff",
    title: "Senior Architect",
    firmId: "firm-1",
    billableRate: 165,
    costRate: 95,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 95,
    skills: [
      "Schematic Design",
      "Construction Docs",
      "AutoCAD",
      "Revit",
      "Documentation",
    ],
    teamName: "Design",
  },
  {
    id: "user-f",
    name: "Rachel Torres",
    email: "rachel.torres@meridianae.com",
    role: "finance",
    title: "Finance Director",
    firmId: "firm-1",
    billableRate: 175,
    costRate: 100,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 80,
    skills: [
      "Accounting",
      "Invoicing",
      "AR/AP",
      "Financial Reporting",
      "Budgeting",
    ],
    teamName: "Finance",
  },
  {
    id: "user-h",
    name: "Devon Park",
    email: "devon.park@meridianae.com",
    role: "hr",
    title: "HR Manager",
    firmId: "firm-1",
    billableRate: 120,
    costRate: 75,
    employmentType: "full_time",
    weeklyHours: 40,
    availabilityPct: 85,
    skills: [
      "HR Management",
      "Payroll",
      "Benefits Administration",
      "Compliance",
      "Recruiting",
    ],
    teamName: "Operations",
  },
  {
    id: "user-4",
    name: "Naomi Walsh",
    email: "naomi.walsh@meridianae.com",
    role: "staff",
    title: "Project Architect",
    firmId: "firm-1",
    billableRate: 140,
    costRate: 82,
    employmentType: "part_time",
    weeklyHours: 24,
    availabilityPct: 100,
    skills: ["Design Development", "Rendering", "SketchUp", "Revit"],
    teamName: "Design",
  },
  {
    id: "user-5",
    name: "Priya Sharma",
    email: "priya.sharma@externalfirm.com",
    role: "staff",
    title: "Structural Consultant",
    firmId: "firm-1",
    billableRate: 210,
    costRate: 130,
    employmentType: "subcontractor",
    weeklyHours: 20,
    availabilityPct: 80,
    skills: [
      "Structural Engineering",
      "Load Calculations",
      "Seismic",
      "Foundation Design",
    ],
    teamName: "Consultants",
  },
  {
    id: "user-6",
    name: "Tyler Brooks",
    email: "tyler.brooks@meridianae.com",
    role: "staff",
    title: "CAD Technician",
    firmId: "firm-1",
    billableRate: 95,
    costRate: 58,
    employmentType: "contractor",
    weeklyHours: 32,
    availabilityPct: 100,
    skills: ["AutoCAD", "Shop Drawings", "As-Builts", "Detailing"],
    teamName: "Production",
  },
];

// ── Resource allocation demo data ─────────────────────────────────────────────

export const DEMO_ALLOCATIONS: ResourceAllocation[] = [
  // Civic Center (proj-1) — 500h pool
  {
    id: "alloc-1",
    firmId: "firm-1",
    projectId: "proj-1",
    userId: "user-3",
    allocatedHours: 180,
    weeklyCapHours: 20,
    role: "Lead Designer",
    notes: "SD through DD phases",
    startDate: Date.now() - 86400000 * 30,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 30,
    updatedAt: Date.now() - 86400000 * 5,
  },
  {
    id: "alloc-2",
    firmId: "firm-1",
    projectId: "proj-1",
    userId: "user-2",
    allocatedHours: 120,
    weeklyCapHours: 15,
    role: "Project Manager",
    notes: "Oversight and client coordination",
    startDate: Date.now() - 86400000 * 30,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 30,
    updatedAt: Date.now() - 86400000 * 5,
  },
  {
    id: "alloc-3",
    firmId: "firm-1",
    projectId: "proj-1",
    userId: "user-6",
    allocatedHours: 90,
    weeklyCapHours: 12,
    role: "CAD Production",
    notes: "Construction document drafting",
    startDate: Date.now() - 86400000 * 20,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 20,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: "alloc-4",
    firmId: "firm-1",
    projectId: "proj-1",
    userId: "user-5",
    allocatedHours: 80,
    weeklyCapHours: 10,
    role: "Structural Review",
    notes: "Foundation and structure analysis",
    startDate: Date.now() - 86400000 * 15,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 15,
    updatedAt: Date.now() - 86400000 * 1,
  },
  // Harbor District (proj-2) — 300h pool
  {
    id: "alloc-5",
    firmId: "firm-1",
    projectId: "proj-2",
    userId: "user-3",
    allocatedHours: 100,
    weeklyCapHours: 12,
    role: "Architect of Record",
    notes: "CD package lead",
    startDate: Date.now() - 86400000 * 25,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 25,
    updatedAt: Date.now() - 86400000 * 3,
  },
  {
    id: "alloc-6",
    firmId: "firm-1",
    projectId: "proj-2",
    userId: "user-4",
    allocatedHours: 80,
    weeklyCapHours: 8,
    role: "Design Architect",
    notes: "Rendering and design development",
    startDate: Date.now() - 86400000 * 20,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 20,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: "alloc-7",
    firmId: "firm-1",
    projectId: "proj-2",
    userId: "user-1",
    allocatedHours: 60,
    weeklyCapHours: 6,
    role: "Principal in Charge",
    notes: "Principal oversight and client liaison",
    startDate: Date.now() - 86400000 * 25,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 25,
    updatedAt: Date.now() - 86400000 * 4,
  },
  {
    id: "alloc-8",
    firmId: "firm-1",
    projectId: "proj-2",
    userId: "user-6",
    allocatedHours: 65,
    weeklyCapHours: 8,
    role: "CAD Production",
    notes: "Permit set drawings",
    startDate: Date.now() - 86400000 * 18,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 18,
    updatedAt: Date.now() - 86400000 * 1,
  },
  // Ridgeline Campus (proj-3) — 200h pool — intentionally OVER-ALLOCATED for demo alert
  {
    id: "alloc-9",
    firmId: "firm-1",
    projectId: "proj-3",
    userId: "user-2",
    allocatedHours: 90,
    weeklyCapHours: 10,
    role: "Project Manager",
    notes: "Campus PM lead",
    startDate: Date.now() - 86400000 * 10,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 10,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: "alloc-10",
    firmId: "firm-1",
    projectId: "proj-3",
    userId: "user-4",
    allocatedHours: 72,
    weeklyCapHours: 8,
    role: "Design Development",
    notes: "Campus master plan and site design",
    startDate: Date.now() - 86400000 * 10,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 10,
    updatedAt: Date.now() - 86400000 * 1,
  },
  {
    id: "alloc-11",
    firmId: "firm-1",
    projectId: "proj-3",
    userId: "user-5",
    allocatedHours: 55,
    weeklyCapHours: 6,
    role: "Structural Consultant",
    notes: "Seismic assessment for all three buildings",
    startDate: Date.now() - 86400000 * 8,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 8,
    updatedAt: Date.now() - 86400000 * 1,
  },
];

// ── PTO request data (reused for availability calculations) ────────────────────

export const DEMO_PTO_REQUESTS_EXTENDED = [
  {
    userId: "user-3",
    label: "Vacation",
    startDate: "2026-05-19",
    endDate: "2026-05-23",
    businessDays: 5,
    hoursImpact: 40,
    status: "Approved",
  },
  {
    userId: "user-3",
    label: "Personal Day",
    startDate: "2026-04-20",
    endDate: "2026-04-20",
    businessDays: 1,
    hoursImpact: 8,
    status: "Submitted",
  },
  {
    userId: "user-2",
    label: "Sick Leave",
    startDate: "2026-04-14",
    endDate: "2026-04-15",
    businessDays: 2,
    hoursImpact: 16,
    status: "Approved",
  },
  {
    userId: "user-2",
    label: "Vacation",
    startDate: "2026-04-28",
    endDate: "2026-05-02",
    businessDays: 5,
    hoursImpact: 40,
    status: "Submitted",
  },
  {
    userId: "user-1",
    label: "Conference & PTO",
    startDate: "2026-06-02",
    endDate: "2026-06-06",
    businessDays: 5,
    hoursImpact: 35,
    status: "Approved",
  },
];

// ── Time categories demo data ─────────────────────────────────────────────────

export const DEMO_TIME_CATEGORIES: TimeCategory[] = [
  {
    id: "cat-1",
    firmId: "firm-1",
    name: "Internal Meetings",
    code: "MEET",
    description: "Team syncs, firm meetings, and internal coordination",
    isBillable: false,
    isSystemDefined: true,
    color: "#6B7280",
    icon: "briefcase",
    isActive: true,
    createdBy: "system",
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 90,
  },
  {
    id: "cat-2",
    firmId: "firm-1",
    name: "Training & Development",
    code: "TRAIN",
    description: "Professional development, learning, and certifications",
    isBillable: false,
    isSystemDefined: true,
    color: "#8B5CF6",
    icon: "graduation-cap",
    isActive: true,
    createdBy: "system",
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 90,
  },
  {
    id: "cat-3",
    firmId: "firm-1",
    name: "Administrative",
    code: "ADMIN",
    description: "Administrative tasks, HR, and firm overhead",
    isBillable: false,
    isSystemDefined: true,
    color: "#EF4444",
    icon: "heart",
    isActive: true,
    createdBy: "system",
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 90,
  },
  {
    id: "cat-4",
    firmId: "firm-1",
    name: "Planning & Strategy",
    code: "PLAN",
    description: "Internal planning, strategy, and roadmap work",
    isBillable: false,
    isSystemDefined: true,
    color: "#F59E0B",
    icon: "building",
    isActive: true,
    createdBy: "system",
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 90,
  },
  {
    id: "cat-5",
    firmId: "firm-1",
    name: "Business Development",
    code: "BIZDEV",
    description: "Client outreach, proposals, and business development",
    isBillable: true,
    isSystemDefined: false,
    color: "#10B981",
    icon: "trending-up",
    isActive: true,
    createdBy: "user-1",
    createdAt: Date.now() - 86400000 * 30,
    updatedAt: Date.now() - 86400000 * 30,
  },
  {
    id: "cat-6",
    firmId: "firm-1",
    name: "Research & Analysis",
    code: "RSCH",
    description: "Research, analysis, and knowledge development",
    isBillable: false,
    isSystemDefined: true,
    color: "#3B82F6",
    icon: "search",
    isActive: true,
    createdBy: "system",
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 90,
  },
];

// ── Week helpers ──────────────────────────────────────────────────────────────

export function getWeekNumber(date: Date): number {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function getWeekDates(weekOffset = 0): Date[] {
  const today = new Date();
  const day = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1) + weekOffset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

// ── React Query hooks ──────────────────────────────────────────────────────────

export function useProjects() {
  return useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 300));
      return DEMO_PROJECTS;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useProject(id: string | undefined) {
  return useQuery<Project | undefined>({
    queryKey: ["projects", id],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 150));
      return DEMO_PROJECTS.find((p) => p.id === id);
    },
    enabled: !!id,
  });
}

export function useTimeEntries(userId?: string) {
  return useQuery<TimeEntry[]>({
    queryKey: ["timeEntries", userId],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 300));
      if (userId) return DEMO_TIME_ENTRIES.filter((e) => e.userId === userId);
      return DEMO_TIME_ENTRIES;
    },
    staleTime: 2 * 60 * 1000,
  });
}

export function useUsers() {
  return useQuery<User[]>({
    queryKey: ["users"],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 200));
      return DEMO_USERS;
    },
    staleTime: 10 * 60 * 1000,
  });
}

// ── Resource allocation hooks ─────────────────────────────────────────────────

export function useResourceAllocations(_firmId = "firm-1") {
  return useQuery<ResourceAllocation[]>({
    queryKey: ["allocations", _firmId],
    queryFn: () => Promise.resolve([...DEMO_ALLOCATIONS]),
  });
}

export function useAllocationsByUser(userId: string) {
  return useQuery<ResourceAllocation[]>({
    queryKey: ["allocations", "user", userId],
    queryFn: () =>
      Promise.resolve(DEMO_ALLOCATIONS.filter((a) => a.userId === userId)),
    enabled: !!userId,
  });
}

export function useAllocationsByProject(projectId: string) {
  return useQuery<ResourceAllocation[]>({
    queryKey: ["allocations", "project", projectId],
    queryFn: () =>
      Promise.resolve(
        DEMO_ALLOCATIONS.filter((a) => a.projectId === projectId),
      ),
    enabled: !!projectId,
  });
}

// ── Time categories hooks ─────────────────────────────────────────────────────

export function useTimeCategories(_firmId = "firm-1") {
  return useQuery<TimeCategory[]>({
    queryKey: ["timeCategories", _firmId],
    queryFn: () => Promise.resolve([...DEMO_TIME_CATEGORIES]),
  });
}

// ── Budget status helper ──────────────────────────────────────────────────────

export function useProjectBudgetStatuses(
  liveAllocations?: ResourceAllocation[],
): ProjectBudgetStatus[] {
  const allocs = liveAllocations ?? DEMO_ALLOCATIONS;

  return DEMO_PROJECTS.map((project) => {
    const contract = project.contractHours;
    const projAllocs = allocs.filter((a) => a.projectId === project.id);
    const totalAllocated = projAllocs.reduce((s, a) => s + a.allocatedHours, 0);
    // Use real loggedHours if available, otherwise estimate
    const totalLogged = projAllocs.reduce(
      (s, a) => s + (a.loggedHours ?? Math.round(a.allocatedHours * 0.65)),
      0,
    );
    const utilizationPct = contract > 0 ? (totalAllocated / contract) * 100 : 0;
    const runwayDays =
      totalLogged > 0
        ? Math.round((contract - totalLogged) / (totalLogged / 30))
        : 999;
    const budgetHealthStatus: "on-track" | "warning" | "critical" =
      utilizationPct > 95
        ? "critical"
        : utilizationPct > 80
          ? "warning"
          : "on-track";
    return {
      projectId: project.id,
      contractHours: contract,
      totalAllocatedHours: totalAllocated,
      totalLoggedHours: totalLogged,
      remainingContractHours: contract - totalAllocated,
      remainingAllocatedHours: totalAllocated - totalLogged,
      utilizationPct,
      runwayDays,
      budgetHealthStatus,
    };
  });
}

// ── Expense types ──────────────────────────────────────────────────────────────

export type ExpenseStatus =
  | "Draft"
  | "Submitted"
  | "ManagerApproved"
  | "ManagerRejected"
  | "FinanceRecorded";

export type ExpenseCategory =
  | "Travel"
  | "Meals"
  | "Supplies"
  | "Software"
  | "Equipment"
  | "Professional Development"
  | "Conference"
  | "Communications"
  | "Other";

export interface Expense {
  id: string;
  firmId: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  category: ExpenseCategory;
  projectId?: string;
  projectName?: string;
  description: string;
  notes?: string;
  createdAt: bigint;
  submittedAt?: bigint;
  status: ExpenseStatus;
  // Approver selection (R2)
  selectedManagerApproverId?: string;
  selectedManagerApproverName?: string;
  selectedFinanceApproverId?: string;
  selectedFinanceApproverName?: string;
}

export interface ApprovalStep {
  id: string;
  expenseId: string;
  stepType: "submission" | "manager_review" | "finance_recording";
  status: "pending" | "approved" | "rejected" | "recorded";
  approver?: string;
  approverName?: string;
  notes?: string;
  timestamp: bigint;
}

// ── Expense demo data ──────────────────────────────────────────────────────────

const now = BigInt(Date.now()) * BigInt(1_000_000);
const daysAgo = (d: number) => now - BigInt(d) * BigInt(86_400_000_000_000);

export const DEMO_EXPENSES: Expense[] = [
  {
    id: "exp-1",
    firmId: "firm-1",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    amount: 287.5,
    category: "Travel",
    projectId: "proj-1",
    projectName: "Civic Center Renovation",
    description: "Flight to Portland for site visit",
    notes: "Round trip economy, booked 2 weeks in advance.",
    createdAt: daysAgo(8),
    submittedAt: daysAgo(7),
    status: "ManagerApproved",
  },
  {
    id: "exp-2",
    firmId: "firm-1",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    amount: 64.3,
    category: "Meals",
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    description: "Client lunch — project kickoff",
    notes: "3 attendees: Sofia, client PM, client owner.",
    createdAt: daysAgo(5),
    submittedAt: daysAgo(4),
    status: "Submitted",
  },
  {
    id: "exp-3",
    firmId: "firm-1",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    amount: 149.99,
    category: "Software",
    projectId: "proj-3",
    projectName: "Ridgeline Corporate Campus",
    description: "AutoCAD plugin annual license renewal",
    createdAt: daysAgo(3),
    status: "Draft",
  },
  {
    id: "exp-4",
    firmId: "firm-1",
    employeeId: "user-2",
    employeeName: "Marcus Chen",
    amount: 512.0,
    category: "Equipment",
    projectId: "proj-3",
    projectName: "Ridgeline Corporate Campus",
    description: "Portable drawing tablet for field reviews",
    notes: "Needed for redlining drawings on-site.",
    createdAt: daysAgo(12),
    submittedAt: daysAgo(10),
    status: "FinanceRecorded",
  },
  {
    id: "exp-5",
    firmId: "firm-1",
    employeeId: "user-2",
    employeeName: "Marcus Chen",
    amount: 230.0,
    category: "Travel",
    projectId: "proj-1",
    projectName: "Civic Center Renovation",
    description: "Hotel stay — 2 nights client site review",
    notes: "Approved client visit per project schedule.",
    createdAt: daysAgo(6),
    submittedAt: daysAgo(5),
    status: "Submitted",
  },
  {
    id: "exp-6",
    firmId: "firm-1",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    amount: 48.75,
    category: "Supplies",
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    description: "Plot paper and markers for design charrette",
    createdAt: daysAgo(2),
    submittedAt: daysAgo(1),
    status: "ManagerRejected",
  },
  {
    id: "exp-7",
    firmId: "firm-1",
    employeeId: "user-1",
    employeeName: "Alexandra Reid",
    amount: 895.0,
    category: "Travel",
    projectId: "proj-3",
    projectName: "Ridgeline Corporate Campus",
    description: "Business class flight — executive client presentation",
    notes: "Pre-approved by board.",
    createdAt: daysAgo(14),
    submittedAt: daysAgo(14),
    status: "FinanceRecorded",
  },
];

export const DEMO_APPROVAL_STEPS: ApprovalStep[] = [
  {
    id: "step-1a",
    expenseId: "exp-1",
    stepType: "submission",
    status: "approved",
    approverName: "Sofia Alvarez",
    notes: "Submitting for project travel reimbursement.",
    timestamp: daysAgo(7),
  },
  {
    id: "step-1b",
    expenseId: "exp-1",
    stepType: "manager_review",
    status: "approved",
    approver: "user-2",
    approverName: "Marcus Chen",
    notes: "Approved. Verified against project travel budget.",
    timestamp: daysAgo(5),
  },
  {
    id: "step-2a",
    expenseId: "exp-2",
    stepType: "submission",
    status: "approved",
    approverName: "Sofia Alvarez",
    timestamp: daysAgo(4),
  },
  {
    id: "step-4a",
    expenseId: "exp-4",
    stepType: "submission",
    status: "approved",
    approverName: "Marcus Chen",
    timestamp: daysAgo(10),
  },
  {
    id: "step-4b",
    expenseId: "exp-4",
    stepType: "manager_review",
    status: "approved",
    approver: "user-1",
    approverName: "Alexandra Reid",
    notes: "Approved. Equipment for field use — necessary purchase.",
    timestamp: daysAgo(8),
  },
  {
    id: "step-4c",
    expenseId: "exp-4",
    stepType: "finance_recording",
    status: "recorded",
    approver: "user-1",
    approverName: "Alexandra Reid",
    notes: "Recorded to project cost code EQ-2024-RC.",
    timestamp: daysAgo(6),
  },
  {
    id: "step-5a",
    expenseId: "exp-5",
    stepType: "submission",
    status: "approved",
    approverName: "Marcus Chen",
    timestamp: daysAgo(5),
  },
  {
    id: "step-6a",
    expenseId: "exp-6",
    stepType: "submission",
    status: "approved",
    approverName: "Sofia Alvarez",
    timestamp: daysAgo(1),
  },
  {
    id: "step-6b",
    expenseId: "exp-6",
    stepType: "manager_review",
    status: "rejected",
    approver: "user-2",
    approverName: "Marcus Chen",
    notes:
      "Rejected: supplies should be ordered through procurement, not personal purchase.",
    timestamp: daysAgo(0),
  },
  {
    id: "step-7a",
    expenseId: "exp-7",
    stepType: "submission",
    status: "approved",
    approverName: "Alexandra Reid",
    timestamp: daysAgo(14),
  },
  {
    id: "step-7b",
    expenseId: "exp-7",
    stepType: "manager_review",
    status: "approved",
    approver: "user-1",
    approverName: "Alexandra Reid",
    notes: "Self-approved as principal.",
    timestamp: daysAgo(13),
  },
  {
    id: "step-7c",
    expenseId: "exp-7",
    stepType: "finance_recording",
    status: "recorded",
    approver: "user-1",
    approverName: "Alexandra Reid",
    notes: "Recorded to travel expense account TR-CORP-7.",
    timestamp: daysAgo(12),
  },
];

// ── Mutable expense spend accumulator (R6) ────────────────────────────────────
// keyed by projectId — incremented when expense reaches FinanceRecorded
export const PROJECT_EXPENSE_SPEND: Record<string, number> = {
  "proj-1": 517.5, // exp-1 (287.5) + exp-5 (230.0) already recorded via demo
  "proj-2": 0,
  "proj-3": 661.75, // exp-4 (512) + exp-7 (895) — already finance-recorded; split
  "proj-4": 0,
  "proj-5": 0,
};

// ── Expense hooks ──────────────────────────────────────────────────────────────

export function useExpenses(userId?: string, role?: string) {
  return useQuery<Expense[]>({
    queryKey: ["expenses", userId, role],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 300));
      if (role === "staff" && userId) {
        return DEMO_EXPENSES.filter((e) => e.employeeId === userId);
      }
      // admin, principal, finance, project_manager, hr all see all expenses
      return DEMO_EXPENSES;
    },
    staleTime: 2 * 60 * 1000,
  });
}

export function useExpenseApprovalSteps(expenseId: string) {
  return useQuery<ApprovalStep[]>({
    queryKey: ["approvalSteps", expenseId],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 150));
      return DEMO_APPROVAL_STEPS.filter((s) => s.expenseId === expenseId);
    },
    enabled: !!expenseId,
    staleTime: 2 * 60 * 1000,
  });
}

// ── PTO Types ──────────────────────────────────────────────────────────────────

export interface PTORequest {
  id: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  ptoType: "Vacation" | "SickLeave" | "PersonalDay" | "Other";
  status: "Submitted" | "Approved" | "Rejected";
  managerId?: string;
  managerName?: string;
  notes?: string;
  managerNotes?: string;
  createdAt: bigint;
  resolvedAt?: bigint;
  // Approver selection (R1)
  selectedApproverId?: string;
  selectedApproverName?: string;
  selectedApproverEmail?: string;
}

export interface PTOBalance {
  employeeId: string;
  year: number;
  annualAllotment: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

// ── PTO Demo Seed Data ─────────────────────────────────────────────────────────

export const DEMO_PTO_REQUESTS: PTORequest[] = [
  {
    id: "pto-1",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    startDate: "2026-05-19",
    endDate: "2026-05-23",
    ptoType: "Vacation",
    status: "Approved",
    managerId: "user-2",
    managerName: "Marcus Chen",
    notes: "Family vacation to the Pacific Coast",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 14),
    resolvedAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 10),
  },
  {
    id: "pto-2",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    startDate: "2026-04-20",
    endDate: "2026-04-20",
    ptoType: "PersonalDay",
    status: "Submitted",
    notes: "Personal appointment",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 2),
  },
  {
    id: "pto-3",
    employeeId: "user-2",
    employeeName: "Marcus Chen",
    startDate: "2026-04-14",
    endDate: "2026-04-15",
    ptoType: "SickLeave",
    status: "Approved",
    managerId: "user-1",
    managerName: "Alexandra Reid",
    notes: "Under the weather",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 7),
    resolvedAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 6),
  },
  {
    id: "pto-4",
    employeeId: "user-3",
    employeeName: "Sofia Alvarez",
    startDate: "2026-03-10",
    endDate: "2026-03-10",
    ptoType: "SickLeave",
    status: "Rejected",
    managerId: "user-2",
    managerName: "Marcus Chen",
    managerNotes: "Critical deadline week — please reschedule if possible",
    notes: "Not feeling well",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 32),
    resolvedAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 30),
  },
  {
    id: "pto-5",
    employeeId: "user-2",
    employeeName: "Marcus Chen",
    startDate: "2026-04-28",
    endDate: "2026-05-02",
    ptoType: "Vacation",
    status: "Submitted",
    notes: "Spring break trip",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 3),
  },
  {
    id: "pto-6",
    employeeId: "user-1",
    employeeName: "Alexandra Reid",
    startDate: "2026-06-02",
    endDate: "2026-06-06",
    ptoType: "Vacation",
    status: "Approved",
    managerId: "user-1",
    managerName: "Alexandra Reid",
    notes: "Conference & personal time",
    createdAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 20),
    resolvedAt: BigInt(Date.now() - 1000 * 60 * 60 * 24 * 18),
  },
];

const DEMO_PTO_BALANCES: PTOBalance[] = [
  {
    employeeId: "user-1",
    year: 2026,
    annualAllotment: 20,
    usedDays: 3,
    pendingDays: 0,
    remainingDays: 17,
  },
  {
    employeeId: "user-p",
    year: 2026,
    annualAllotment: 25,
    usedDays: 2,
    pendingDays: 0,
    remainingDays: 23,
  },
  {
    employeeId: "user-2",
    year: 2026,
    annualAllotment: 18,
    usedDays: 2,
    pendingDays: 5,
    remainingDays: 11,
  },
  {
    employeeId: "user-3",
    year: 2026,
    annualAllotment: 15,
    usedDays: 5,
    pendingDays: 1,
    remainingDays: 9,
  },
  {
    employeeId: "user-f",
    year: 2026,
    annualAllotment: 15,
    usedDays: 1,
    pendingDays: 0,
    remainingDays: 14,
  },
  {
    employeeId: "user-h",
    year: 2026,
    annualAllotment: 15,
    usedDays: 0,
    pendingDays: 0,
    remainingDays: 15,
  },
  {
    employeeId: "user-4",
    year: 2026,
    annualAllotment: 12,
    usedDays: 0,
    pendingDays: 0,
    remainingDays: 12,
  },
  {
    employeeId: "user-5",
    year: 2026,
    annualAllotment: 10,
    usedDays: 1,
    pendingDays: 0,
    remainingDays: 9,
  },
  {
    employeeId: "user-6",
    year: 2026,
    annualAllotment: 10,
    usedDays: 0,
    pendingDays: 0,
    remainingDays: 10,
  },
];

// ── PTO React Query Hooks ──────────────────────────────────────────────────────

export function usePTORequests(userId?: string, role?: string) {
  return useQuery<PTORequest[]>({
    queryKey: ["ptoRequests", userId, role],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 250));
      if (
        role === "admin" ||
        role === "principal" ||
        role === "project_manager" ||
        role === "hr"
      ) {
        return DEMO_PTO_REQUESTS;
      }
      return userId
        ? DEMO_PTO_REQUESTS.filter((r) => r.employeeId === userId)
        : DEMO_PTO_REQUESTS;
    },
    staleTime: 2 * 60 * 1000,
  });
}

export function usePTOBalance(userId?: string) {
  return useQuery<PTOBalance | undefined>({
    queryKey: ["ptoBalance", userId],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 150));
      return DEMO_PTO_BALANCES.find((b) => b.employeeId === userId);
    },
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
}

// ── Analytics types & data ─────────────────────────────────────────────────────

export interface AnalyticsData {
  revenueByProject: { projectName: string; revenue: number; budget: number }[];
  hoursByUser: {
    userName: string;
    billableHours: number;
    totalHours: number;
  }[];
  utilizationByMonth: {
    month: string;
    billableHours: number;
    totalCapacity: number;
    utilization: number;
  }[];
  expensesByCategory: { category: string; amount: number }[];
  kpis: {
    totalRevenue: number;
    totalBillableHours: number;
    utilizationRate: number;
    activeProjects: number;
    pendingExpenses: number;
    pendingPTO: number;
  };
}

export function useAnalyticsData(_dateRange?: { from: string; to: string }) {
  return useQuery<AnalyticsData>({
    queryKey: ["analytics", _dateRange],
    queryFn: async () => {
      await new Promise((r) => setTimeout(r, 500));

      const revenueByProject = DEMO_PROJECTS.filter(
        (p) => p.status !== "archived",
      ).map((p) => ({
        projectName: p.name.length > 24 ? `${p.name.slice(0, 22)}…` : p.name,
        revenue: p.spent,
        budget: p.budget,
      }));

      const hoursByUser = DEMO_USERS.map((u) => {
        const entries = DEMO_TIME_ENTRIES.filter((e) => e.userId === u.id);
        return {
          userName: u.name,
          billableHours: entries.reduce((s, e) => s + e.billableHours, 0),
          totalHours: entries.reduce((s, e) => s + e.hours, 0),
        };
      });

      const utilizationByMonth = [
        {
          month: "Jan",
          billableHours: 312,
          totalCapacity: 480,
          utilization: 65,
        },
        {
          month: "Feb",
          billableHours: 352,
          totalCapacity: 480,
          utilization: 73,
        },
        {
          month: "Mar",
          billableHours: 398,
          totalCapacity: 480,
          utilization: 83,
        },
        {
          month: "Apr",
          billableHours: 415,
          totalCapacity: 480,
          utilization: 86,
        },
        {
          month: "May",
          billableHours: 370,
          totalCapacity: 480,
          utilization: 77,
        },
        {
          month: "Jun",
          billableHours: 388,
          totalCapacity: 480,
          utilization: 81,
        },
      ];

      const expensesByCategory = [
        { category: "Travel", amount: 1412.5 },
        { category: "Meals", amount: 64.3 },
        { category: "Software", amount: 149.99 },
        { category: "Equipment", amount: 512.0 },
        { category: "Supplies", amount: 48.75 },
      ];

      const kpis = {
        totalRevenue: DEMO_PROJECTS.reduce((s, p) => s + p.spent, 0),
        totalBillableHours: DEMO_TIME_ENTRIES.reduce(
          (s, e) => s + e.billableHours,
          0,
        ),
        utilizationRate: 82,
        activeProjects: DEMO_PROJECTS.filter((p) => p.status === "active")
          .length,
        pendingExpenses: DEMO_EXPENSES.filter(
          (e) => e.status === "Submitted" || e.status === "ManagerApproved",
        ).length,
        pendingPTO: DEMO_PTO_REQUESTS.filter((r) => r.status === "Submitted")
          .length,
      };

      return {
        revenueByProject,
        hoursByUser,
        utilizationByMonth,
        expensesByCategory,
        kpis,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
}

// ── Cross-cutting derived KPI hooks ──────────────────────────────────────────

export interface FirmFinancials {
  totalRevenue: number;
  totalExpenses: number;
  netIncome: number;
  pendingExpenses: number;
  approvedExpenses: number;
  recordedExpenses: number;
  totalExpenseAmount: number;
  recordedExpenseAmount: number;
}

export function useFirmFinancials(): FirmFinancials {
  const { data: expenses } = useExpenses();
  const { data: projects } = useProjects();

  return useMemo((): FirmFinancials => {
    const expenseList = expenses ?? DEMO_EXPENSES;
    const projectList = projects ?? DEMO_PROJECTS;

    const totalRevenue = projectList.reduce((s, p) => s + p.spent, 0);
    const totalExpenseAmount = expenseList.reduce((s, e) => s + e.amount, 0);
    const recordedExpenseAmount = expenseList
      .filter((e) => e.status === "FinanceRecorded")
      .reduce((s, e) => s + e.amount, 0);
    const netIncome = totalRevenue - recordedExpenseAmount;

    return {
      totalRevenue,
      totalExpenses: totalExpenseAmount,
      netIncome,
      pendingExpenses: expenseList.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      ).length,
      approvedExpenses: expenseList.filter(
        (e) => e.status === "ManagerApproved",
      ).length,
      recordedExpenses: expenseList.filter(
        (e) => e.status === "FinanceRecorded",
      ).length,
      totalExpenseAmount,
      recordedExpenseAmount,
    };
  }, [expenses, projects]);
}

export interface FirmUtilization {
  averageUtilization: number;
  overAllocatedCount: number;
  underUtilizedCount: number;
  totalAllocatedHours: number;
  totalLoggedHours: number;
  teamCapacityHours: number;
}

export function useFirmUtilization(): FirmUtilization {
  const { data: users } = useUsers();

  return useMemo((): FirmUtilization => {
    const userList = users ?? DEMO_USERS;
    const totalAllocatedHours = DEMO_ALLOCATIONS.reduce(
      (s, a) => s + a.allocatedHours,
      0,
    );
    const totalLoggedHours = Math.round(totalAllocatedHours * 0.65);
    const teamCapacityHours = userList.length * 160;
    const averageUtilization =
      teamCapacityHours > 0
        ? Math.round((totalAllocatedHours / teamCapacityHours) * 100)
        : 0;

    const overAllocatedCount = userList.filter((u) => {
      const userHours = DEMO_ALLOCATIONS.filter(
        (a) => a.userId === u.id,
      ).reduce((s, a) => s + a.allocatedHours, 0);
      return userHours > 160;
    }).length;

    const underUtilizedCount = userList.filter((u) => {
      const userHours = DEMO_ALLOCATIONS.filter(
        (a) => a.userId === u.id,
      ).reduce((s, a) => s + a.allocatedHours, 0);
      return userHours < 80;
    }).length;

    return {
      averageUtilization,
      overAllocatedCount,
      underUtilizedCount,
      totalAllocatedHours,
      totalLoggedHours,
      teamCapacityHours,
    };
  }, [users]);
}

export interface ProjectHealthSummary {
  active: number;
  onTrack: number;
  atRisk: number;
  overBudget: number;
  completed: number;
  onHold: number;
}

export function useProjectHealthSummary(): ProjectHealthSummary {
  const { data: projects } = useProjects();

  return useMemo((): ProjectHealthSummary => {
    const list = projects ?? DEMO_PROJECTS;
    const active = list.filter((p) => p.status === "active");
    const onTrack = active.filter(
      (p) => p.budget > 0 && p.spent / p.budget < 0.75,
    ).length;
    const atRisk = active.filter(
      (p) =>
        p.budget > 0 && p.spent / p.budget >= 0.75 && p.spent / p.budget < 1,
    ).length;
    const overBudget = active.filter(
      (p) => p.budget > 0 && p.spent / p.budget >= 1,
    ).length;
    return {
      active: active.length,
      onTrack,
      atRisk,
      overBudget,
      completed: list.filter((p) => p.status === "completed").length,
      onHold: list.filter((p) => p.status === "on_hold").length,
    };
  }, [projects]);
}

// ── useQueryClient re-export for convenience ──────────────────────────────────
export { useQueryClient };
