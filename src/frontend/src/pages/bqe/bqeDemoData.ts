// ─────────────────────────────────────────────────────────────────────────────
// Demo Data — Meridian Digital Transformation & Apex Financial Audit
// 2 projects, 5 consultants — designed for live demos with Alexandra Reid
// All dates relative to today so charts always render correctly
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BQEActivity,
  BQEActual,
  BQEAllocation,
  BQEDataMart,
  BQEProject,
  BQEResource,
} from "./bqeTypes";

// ── Date helpers (all relative to today) ──────────────────────────────────────

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dateOffset(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return iso(d);
}

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return iso(d);
}

const NOW = new Date().toISOString();
const SNAPSHOT_ID = `snap_${Date.now()}`;

// ── Project timeline anchors ───────────────────────────────────────────────────
// Meridian Digital Transformation: -4 months to +2 months
// Apex Financial Audit & Strategy:  -3 months to +1 month

const MDT_START = dateOffset(-4);
const MDT_END = dateOffset(2);
const AFA_START = dateOffset(-3);
const AFA_END = dateOffset(1);

// ── Resources (5 consultants) ─────────────────────────────────────────────────

const RESOURCES: BQEResource[] = [
  {
    employeeId: "CON001",
    name: "Sarah Mitchell",
    role: "Strategy Lead",
    skills: ["Strategy", "Digital Transformation", "Change Management"],
    standardHoursPerWeek: 40,
    costRate: 155,
    billRate: 195,
    calendar: "US Standard",
    ptoBlocks: [],
    importedAt: NOW,
  },
  {
    employeeId: "CON002",
    name: "David Okafor",
    role: "Project Manager",
    skills: ["Project Management", "Agile", "Stakeholder Management"],
    standardHoursPerWeek: 40,
    costRate: 130,
    billRate: 165,
    calendar: "US Standard",
    ptoBlocks: [],
    importedAt: NOW,
  },
  {
    employeeId: "CON003",
    name: "Priya Sharma",
    role: "Senior Consultant",
    skills: ["Business Analysis", "Process Improvement", "Data Analytics"],
    standardHoursPerWeek: 40,
    costRate: 115,
    billRate: 145,
    calendar: "US Standard",
    ptoBlocks: [],
    importedAt: NOW,
  },
  {
    employeeId: "CON004",
    name: "Marcus Webb",
    role: "Consultant",
    skills: ["Financial Modeling", "Audit", "Risk Assessment"],
    standardHoursPerWeek: 40,
    costRate: 90,
    billRate: 115,
    calendar: "US Standard",
    ptoBlocks: [],
    importedAt: NOW,
  },
  {
    employeeId: "CON005",
    name: "Elena Torres",
    role: "Analyst",
    skills: ["Research", "Data Visualization", "Reporting"],
    standardHoursPerWeek: 40,
    costRate: 75,
    billRate: 95,
    calendar: "US Standard",
    ptoBlocks: [],
    importedAt: NOW,
  },
];

// ── Activities (5 service lines) ──────────────────────────────────────────────

const ACTIVITIES: BQEActivity[] = [
  {
    activityId: "ACT001",
    name: "Strategy & Digital Transformation",
    skillTags: ["Strategy", "Digital Transformation", "Change Management"],
    costRate: 155,
    billRate: 195,
    minHours: 0,
    customFields: {},
  },
  {
    activityId: "ACT002",
    name: "Project Management & Delivery",
    skillTags: ["Project Management", "Agile", "Stakeholder Management"],
    costRate: 130,
    billRate: 165,
    minHours: 0,
    customFields: {},
  },
  {
    activityId: "ACT003",
    name: "Business Analysis & Process Improvement",
    skillTags: ["Business Analysis", "Process Improvement", "Data Analytics"],
    costRate: 115,
    billRate: 145,
    minHours: 0,
    customFields: {},
  },
  {
    activityId: "ACT004",
    name: "Financial Audit & Modeling",
    skillTags: ["Financial Modeling", "Audit", "Risk Assessment"],
    costRate: 90,
    billRate: 115,
    minHours: 0,
    customFields: {},
  },
  {
    activityId: "ACT005",
    name: "Analytics & Reporting",
    skillTags: ["Research", "Data Visualization", "Reporting"],
    costRate: 75,
    billRate: 95,
    minHours: 0,
    customFields: {},
  },
];

// ── Allocations (8 total) ─────────────────────────────────────────────────────
// ALLOC001–004: Meridian Digital Transformation (PRJ001)
// ALLOC005–008: Apex Financial Audit & Strategy  (PRJ002)

const ALLOCATIONS: BQEAllocation[] = [
  // ── PRJ001: Meridian Digital Transformation ──
  {
    allocationId: "ALLOC001",
    projectId: "PRJ001",
    activityId: "ACT001",
    resourceId: "CON001", // Sarah Mitchell — Strategy Lead
    startDate: dateOffset(-4),
    endDate: dateOffset(2),
    allocatedHours: 32,
    remainingHours: 128,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC002",
    projectId: "PRJ001",
    activityId: "ACT002",
    resourceId: "CON002", // David Okafor — Project Manager
    startDate: dateOffset(-4),
    endDate: dateOffset(2),
    allocatedHours: 40,
    remainingHours: 160,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC003",
    projectId: "PRJ001",
    activityId: "ACT003",
    resourceId: "CON003", // Priya Sharma — Business Analysis (completed phase)
    startDate: dateOffset(-4),
    endDate: dateOffset(-1),
    allocatedHours: 32,
    remainingHours: 0,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC004",
    projectId: "PRJ001",
    activityId: "ACT005",
    resourceId: "CON005", // Elena Torres — Analytics & Reporting
    startDate: dateOffset(-4),
    endDate: dateOffset(2),
    allocatedHours: 24,
    remainingHours: 96,
    ptoDriven: false,
  },
  // ── PRJ002: Apex Financial Audit & Strategy ──
  {
    allocationId: "ALLOC005",
    projectId: "PRJ002",
    activityId: "ACT001",
    resourceId: "CON001", // Sarah Mitchell — Advisory (20% of time)
    startDate: dateOffset(-3),
    endDate: dateOffset(1),
    allocatedHours: 8,
    remainingHours: 32,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC006",
    projectId: "PRJ002",
    activityId: "ACT003",
    resourceId: "CON003", // Priya Sharma — transitions from Meridian to Apex
    startDate: dateOffset(-1),
    endDate: dateOffset(1),
    allocatedHours: 32,
    remainingHours: 128,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC007",
    projectId: "PRJ002",
    activityId: "ACT004",
    resourceId: "CON004", // Marcus Webb — 100% dedicated to Apex audit
    startDate: dateOffset(-3),
    endDate: dateOffset(1),
    allocatedHours: 40,
    remainingHours: 160,
    ptoDriven: false,
  },
  {
    allocationId: "ALLOC008",
    projectId: "PRJ002",
    activityId: "ACT005",
    resourceId: "CON005", // Elena Torres — split reporting support
    startDate: dateOffset(-3),
    endDate: dateOffset(1),
    allocatedHours: 16,
    remainingHours: 64,
    ptoDriven: false,
  },
];

// ── Actuals (8 time entries — logged work across first 2–3 months) ────────────

const ACTUALS: BQEActual[] = [
  // Sarah Mitchell — PRJ001 strategy sessions (weeks 1–3 of engagement)
  {
    timeEntryId: "TE001",
    resourceId: "CON001",
    projectId: "PRJ001",
    activityId: "ACT001",
    date: daysAgo(112), // ~16 weeks ago
    hoursLogged: 32,
    billable: true,
  },
  {
    timeEntryId: "TE002",
    resourceId: "CON001",
    projectId: "PRJ001",
    activityId: "ACT001",
    date: daysAgo(84), // ~12 weeks ago
    hoursLogged: 32,
    billable: true,
  },
  // David Okafor — PRJ001 project management
  {
    timeEntryId: "TE003",
    resourceId: "CON002",
    projectId: "PRJ001",
    activityId: "ACT002",
    date: daysAgo(98), // ~14 weeks ago
    hoursLogged: 40,
    billable: true,
  },
  {
    timeEntryId: "TE004",
    resourceId: "CON002",
    projectId: "PRJ001",
    activityId: "ACT002",
    date: daysAgo(70), // ~10 weeks ago
    hoursLogged: 40,
    billable: true,
  },
  // Priya Sharma — PRJ001 business analysis (completed phase)
  {
    timeEntryId: "TE005",
    resourceId: "CON003",
    projectId: "PRJ001",
    activityId: "ACT003",
    date: daysAgo(91), // ~13 weeks ago
    hoursLogged: 128,
    billable: true,
  },
  // Marcus Webb — PRJ002 financial audit
  {
    timeEntryId: "TE006",
    resourceId: "CON004",
    projectId: "PRJ002",
    activityId: "ACT004",
    date: daysAgo(77), // ~11 weeks ago
    hoursLogged: 160,
    billable: true,
  },
  // Elena Torres — split reporting support PRJ001 & PRJ002
  {
    timeEntryId: "TE007",
    resourceId: "CON005",
    projectId: "PRJ001",
    activityId: "ACT005",
    date: daysAgo(84), // ~12 weeks ago
    hoursLogged: 64,
    billable: true,
  },
  {
    timeEntryId: "TE008",
    resourceId: "CON005",
    projectId: "PRJ002",
    activityId: "ACT005",
    date: daysAgo(56), // ~8 weeks ago
    hoursLogged: 48,
    billable: true,
  },
];

// ── Projects (2 full project records) ─────────────────────────────────────────

const PROJECTS: BQEProject[] = [
  {
    projectId: "PRJ001",
    name: "Meridian Digital Transformation",
    phases: [
      {
        phaseId: "PHASE001-A",
        name: "Discovery & Assessment",
        startDate: MDT_START,
        endDate: dateOffset(-2),
        status: "completed",
      },
      {
        phaseId: "PHASE001-B",
        name: "Strategy Design",
        startDate: dateOffset(-2),
        endDate: dateOffset(0),
        status: "in_progress",
      },
      {
        phaseId: "PHASE001-C",
        name: "Implementation Roadmap",
        startDate: dateOffset(0),
        endDate: MDT_END,
        status: "not_started",
      },
    ],
    tasks: [
      {
        taskId: "TASK001",
        phaseId: "PHASE001",
        name: "Digital Transformation Program",
        assignedResourceId: "CON001",
        estimatedHours: 1200,
        actualHours: 640,
        startDate: MDT_START,
        endDate: MDT_END,
        dependencies: [],
        status: "in_progress",
      },
    ],
    budgets: {
      totalBudget: 234000,
      laborBudget: 210000,
      expenseBudget: 24000,
      billedToDate: 124800,
      remainingBudget: 109200,
    },
    importedAt: NOW,
  },
  {
    projectId: "PRJ002",
    name: "Apex Financial Audit & Strategy",
    phases: [
      {
        phaseId: "PHASE002-A",
        name: "Audit Fieldwork",
        startDate: AFA_START,
        endDate: dateOffset(-1),
        status: "in_progress",
      },
      {
        phaseId: "PHASE002-B",
        name: "Strategy Recommendations",
        startDate: dateOffset(-1),
        endDate: AFA_END,
        status: "not_started",
      },
    ],
    tasks: [
      {
        taskId: "TASK002",
        phaseId: "PHASE002",
        name: "Audit & Financial Strategy Program",
        assignedResourceId: "CON004",
        estimatedHours: 680,
        actualHours: 380,
        startDate: AFA_START,
        endDate: AFA_END,
        dependencies: [],
        status: "in_progress",
      },
    ],
    budgets: {
      totalBudget: 78200,
      laborBudget: 68000,
      expenseBudget: 10200,
      billedToDate: 43700,
      remainingBudget: 34500,
    },
    importedAt: NOW,
  },
];

// ── Data Mart export ──────────────────────────────────────────────────────────

export const DEMO_BQE_DATA_MART: BQEDataMart = {
  resources: RESOURCES,
  activities: ACTIVITIES,
  allocations: ALLOCATIONS,
  actuals: ACTUALS,
  projects: PROJECTS,
  importedAt: NOW,
  snapshotId: SNAPSHOT_ID,
};

// ── Story metadata (used by wizard guide and demo mode) ───────────────────────

export const DEMO_DATA_STORY = {
  title: "Meridian Digital Transformation & Apex Financial Audit",
  summary:
    "Two active consulting engagements with 5 consultants. Sarah Mitchell splits her time 80/20 across both projects. Marcus Webb is fully dedicated to the Apex audit. Priya Sharma transitions from Meridian to Apex in the final month — a key planning insight.",
  highlights: [
    "Sarah Mitchell: 80% on Meridian strategy, 20% advisory on Apex — 40h/week total",
    "Marcus Webb: 100% dedicated to Apex financial audit",
    "Priya Sharma: Completed Meridian business analysis, now moving to Apex process improvement",
    "Elena Torres: Split reporting support across both projects",
  ],
  planningOpportunities: [
    "Sarah Mitchell at capacity — consider adding a second Strategy consultant for Meridian Phase 3",
    "Priya Sharma's transition creates a gap in Meridian business analysis for the final 2 months",
    "David Okafor (PM) has 0h on Apex — could provide light governance oversight",
  ],
};
