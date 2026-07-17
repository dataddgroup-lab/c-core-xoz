import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";

// ── Base type every master data item extends ──────────────────────────────────
export interface MasterDataItem {
  id: string;
  name: string;
  isActive: boolean;
}

// ── Domain types ──────────────────────────────────────────────────────────────
export interface PtoType extends MasterDataItem {
  accrualRate: number; // hours/year
  carryOverAllowed: boolean;
  paid: boolean;
}

export interface EmployeeType extends MasterDataItem {
  defaultHoursPerWeek: number;
  billableByDefault: boolean;
}

export interface ExpenseCategory extends MasterDataItem {
  requiresReceipt: boolean;
  billableByDefault: boolean;
  glCode: string;
}

export interface ServiceType extends MasterDataItem {
  billingCode: string;
  defaultRate: number;
}

export interface ProjectType extends MasterDataItem {
  billingModel: string;
}

export interface ContractType extends MasterDataItem {
  description: string;
}

export interface BillingRateCategory extends MasterDataItem {
  defaultHourlyRate: number;
  overtimeMultiplier: number;
}

export interface NonProjectTimeCategory extends MasterDataItem {
  billable: boolean;
}

export interface OfficeLocation extends MasterDataItem {
  address: string;
  timezone: string;
  phone: string;
}

export interface ProjectPhase extends MasterDataItem {
  standardFeePercent: number;
}

export interface SkillCompetency extends MasterDataItem {
  category: "Software" | "Technical" | "Soft";
}

export interface Department extends MasterDataItem {
  departmentHead: string;
  costCenterCode: string;
}

// ── Context shape ─────────────────────────────────────────────────────────────
export interface MasterDataState {
  ptoTypes: PtoType[];
  employeeTypes: EmployeeType[];
  expenseCategories: ExpenseCategory[];
  serviceTypes: ServiceType[];
  projectTypes: ProjectType[];
  contractTypes: ContractType[];
  billingRateCategories: BillingRateCategory[];
  nonProjectTimeCategories: NonProjectTimeCategory[];
  officeLocations: OfficeLocation[];
  projectPhases: ProjectPhase[];
  skillsCompetencies: SkillCompetency[];
  departments: Department[];
}

type SetFn<T extends MasterDataItem> = (updater: (prev: T[]) => T[]) => void;

interface MasterDataContextValue extends MasterDataState {
  setPtoTypes: SetFn<PtoType>;
  setEmployeeTypes: SetFn<EmployeeType>;
  setExpenseCategories: SetFn<ExpenseCategory>;
  setServiceTypes: SetFn<ServiceType>;
  setProjectTypes: SetFn<ProjectType>;
  setContractTypes: SetFn<ContractType>;
  setBillingRateCategories: SetFn<BillingRateCategory>;
  setNonProjectTimeCategories: SetFn<NonProjectTimeCategory>;
  setOfficeLocations: SetFn<OfficeLocation>;
  setProjectPhases: SetFn<ProjectPhase>;
  setSkillsCompetencies: SetFn<SkillCompetency>;
  setDepartments: SetFn<Department>;
}

const MasterDataContext = createContext<MasterDataContextValue | null>(null);

// ── Seed data ─────────────────────────────────────────────────────────────────

const SEED_PTO_TYPES: PtoType[] = [
  {
    id: "pto-1",
    name: "Vacation",
    accrualRate: 120,
    carryOverAllowed: true,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-2",
    name: "Sick Leave",
    accrualRate: 56,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-3",
    name: "Personal Day",
    accrualRate: 24,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-4",
    name: "Bereavement",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-5",
    name: "Jury Duty",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-6",
    name: "Parental Leave",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-7",
    name: "Sabbatical",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
  {
    id: "pto-8",
    name: "Unpaid Leave",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: false,
    isActive: true,
  },
  {
    id: "pto-9",
    name: "Other",
    accrualRate: 0,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  },
];

const SEED_EMPLOYEE_TYPES: EmployeeType[] = [
  {
    id: "et-1",
    name: "Full-Time",
    defaultHoursPerWeek: 40,
    billableByDefault: true,
    isActive: true,
  },
  {
    id: "et-2",
    name: "Part-Time",
    defaultHoursPerWeek: 20,
    billableByDefault: true,
    isActive: true,
  },
  {
    id: "et-3",
    name: "Contractor",
    defaultHoursPerWeek: 40,
    billableByDefault: true,
    isActive: true,
  },
  {
    id: "et-4",
    name: "Intern",
    defaultHoursPerWeek: 40,
    billableByDefault: false,
    isActive: true,
  },
  {
    id: "et-5",
    name: "Consultant",
    defaultHoursPerWeek: 0,
    billableByDefault: true,
    isActive: true,
  },
  {
    id: "et-6",
    name: "Temporary",
    defaultHoursPerWeek: 40,
    billableByDefault: true,
    isActive: true,
  },
  {
    id: "et-7",
    name: "Advisor",
    defaultHoursPerWeek: 0,
    billableByDefault: true,
    isActive: true,
  },
];

const SEED_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  {
    id: "ec-1",
    name: "Travel & Transportation",
    requiresReceipt: true,
    billableByDefault: true,
    glCode: "6200",
    isActive: true,
  },
  {
    id: "ec-2",
    name: "Accommodation & Lodging",
    requiresReceipt: true,
    billableByDefault: true,
    glCode: "6201",
    isActive: true,
  },
  {
    id: "ec-3",
    name: "Meals & Entertainment",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "6210",
    isActive: true,
  },
  {
    id: "ec-4",
    name: "Software & Subscriptions",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "6400",
    isActive: true,
  },
  {
    id: "ec-5",
    name: "Equipment & Supplies",
    requiresReceipt: true,
    billableByDefault: true,
    glCode: "6300",
    isActive: true,
  },
  {
    id: "ec-6",
    name: "Professional Development",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "6500",
    isActive: true,
  },
  {
    id: "ec-7",
    name: "Printing & Materials",
    requiresReceipt: false,
    billableByDefault: true,
    glCode: "6100",
    isActive: true,
  },
  {
    id: "ec-8",
    name: "Conference & Events",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "6600",
    isActive: true,
  },
  {
    id: "ec-9",
    name: "Client Entertainment",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "6215",
    isActive: true,
  },
  {
    id: "ec-10",
    name: "Communications",
    requiresReceipt: false,
    billableByDefault: false,
    glCode: "6700",
    isActive: true,
  },
  {
    id: "ec-11",
    name: "Consulting Fees",
    requiresReceipt: true,
    billableByDefault: true,
    glCode: "5100",
    isActive: true,
  },
  {
    id: "ec-12",
    name: "Miscellaneous",
    requiresReceipt: false,
    billableByDefault: false,
    glCode: "6900",
    isActive: true,
  },
];

const SEED_SERVICE_TYPES: ServiceType[] = [
  {
    id: "st-1",
    name: "Strategy & Planning",
    billingCode: "STRAT",
    defaultRate: 220,
    isActive: true,
  },
  {
    id: "st-2",
    name: "Research & Analysis",
    billingCode: "RES",
    defaultRate: 185,
    isActive: true,
  },
  {
    id: "st-3",
    name: "Design & Development",
    billingCode: "DEV",
    defaultRate: 175,
    isActive: true,
  },
  {
    id: "st-4",
    name: "Implementation",
    billingCode: "IMPL",
    defaultRate: 165,
    isActive: true,
  },
  {
    id: "st-5",
    name: "Technical Consulting",
    billingCode: "TECH",
    defaultRate: 195,
    isActive: true,
  },
  {
    id: "st-6",
    name: "Client Advisory",
    billingCode: "ADV",
    defaultRate: 250,
    isActive: true,
  },
  {
    id: "st-7",
    name: "Quality Assurance",
    billingCode: "QA",
    defaultRate: 155,
    isActive: true,
  },
  {
    id: "st-8",
    name: "Regulatory Affairs",
    billingCode: "REG",
    defaultRate: 200,
    isActive: true,
  },
];

const SEED_PROJECT_TYPES: ProjectType[] = [
  {
    id: "pt-1",
    name: "Fixed Fee",
    billingModel: "Lump sum contract",
    isActive: true,
  },
  {
    id: "pt-2",
    name: "Time & Materials",
    billingModel: "Hourly + expenses",
    isActive: true,
  },
  {
    id: "pt-3",
    name: "Retainer",
    billingModel: "Monthly fixed amount",
    isActive: true,
  },
  {
    id: "pt-4",
    name: "Cost Plus",
    billingModel: "Cost + fee percentage",
    isActive: true,
  },
  {
    id: "pt-5",
    name: "Not to Exceed",
    billingModel: "Hourly up to a cap",
    isActive: true,
  },
];

const SEED_CONTRACT_TYPES: ContractType[] = [
  {
    id: "ct-1",
    name: "Fixed Fee",
    description: "Fixed total price agreed upfront; firm bears delivery risk",
    isActive: true,
  },
  {
    id: "ct-2",
    name: "Time & Materials",
    description:
      "Actual labor hours × rate plus direct costs; client bears scope risk",
    isActive: true,
  },
  {
    id: "ct-3",
    name: "Retainer",
    description: "Monthly fixed amount for ongoing availability and services",
    isActive: true,
  },
  {
    id: "ct-4",
    name: "Milestone-Based",
    description: "Payments tied to defined deliverable milestones",
    isActive: true,
  },
  {
    id: "ct-5",
    name: "Cost-Plus",
    description: "Reimbursable costs plus a negotiated fee or percentage",
    isActive: true,
  },
  {
    id: "ct-6",
    name: "Not-to-Exceed",
    description: "Hourly billing up to a guaranteed maximum price",
    isActive: true,
  },
  {
    id: "ct-7",
    name: "Subscription",
    description: "Recurring service fee with defined scope and SLAs",
    isActive: true,
  },
  {
    id: "ct-8",
    name: "Hybrid (Phase-based)",
    description: "Different billing models per project phase",
    isActive: false,
  },
];

const SEED_BILLING_RATE_CATEGORIES: BillingRateCategory[] = [
  {
    id: "brc-1",
    name: "Principal Rate",
    defaultHourlyRate: 285,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
  {
    id: "brc-2",
    name: "Senior Associate Rate",
    defaultHourlyRate: 215,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
  {
    id: "brc-3",
    name: "Associate Rate",
    defaultHourlyRate: 185,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
  {
    id: "brc-4",
    name: "Staff Rate",
    defaultHourlyRate: 145,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
  {
    id: "brc-5",
    name: "Junior Rate",
    defaultHourlyRate: 110,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
  {
    id: "brc-6",
    name: "Intern Rate",
    defaultHourlyRate: 75,
    overtimeMultiplier: 1.0,
    isActive: true,
  },
];

const SEED_NON_PROJECT_TIME: NonProjectTimeCategory[] = [
  {
    id: "npt-1",
    name: "Business Development",
    billable: false,
    isActive: true,
  },
  {
    id: "npt-2",
    name: "Internal Training",
    billable: false,
    isActive: true,
  },
  {
    id: "npt-3",
    name: "Administration & Operations",
    billable: false,
    isActive: true,
  },
  {
    id: "npt-4",
    name: "Research & Innovation",
    billable: false,
    isActive: true,
  },
  {
    id: "npt-5",
    name: "Marketing & Proposals",
    billable: false,
    isActive: true,
  },
  {
    id: "npt-6",
    name: "Professional Development",
    billable: false,
    isActive: true,
  },
  { id: "npt-7", name: "Firm Management", billable: false, isActive: true },
];

const SEED_OFFICE_LOCATIONS: OfficeLocation[] = [
  {
    id: "ol-1",
    name: "Seattle HQ",
    address: "1240 Harborview Blvd, Suite 500, Seattle, WA 98101",
    timezone: "America/Los_Angeles",
    phone: "(206) 555-0182",
    isActive: true,
  },
  {
    id: "ol-2",
    name: "Portland Office",
    address: "888 SW 5th Ave, Suite 300, Portland, OR 97204",
    timezone: "America/Los_Angeles",
    phone: "(503) 555-0147",
    isActive: true,
  },
  {
    id: "ol-3",
    name: "Denver Office",
    address: "1600 Glenarm Place, Suite 800, Denver, CO 80202",
    timezone: "America/Denver",
    phone: "(720) 555-0293",
    isActive: false,
  },
];

const SEED_PROJECT_PHASES: ProjectPhase[] = [
  {
    id: "pp-1",
    name: "Initiation",
    standardFeePercent: 5,
    isActive: true,
  },
  {
    id: "pp-2",
    name: "Planning",
    standardFeePercent: 10,
    isActive: true,
  },
  {
    id: "pp-3",
    name: "Discovery & Research",
    standardFeePercent: 15,
    isActive: true,
  },
  {
    id: "pp-4",
    name: "Design / Development",
    standardFeePercent: 30,
    isActive: true,
  },
  {
    id: "pp-5",
    name: "Review & Approval",
    standardFeePercent: 10,
    isActive: true,
  },
  {
    id: "pp-6",
    name: "Delivery / Implementation",
    standardFeePercent: 25,
    isActive: true,
  },
  { id: "pp-7", name: "Closeout", standardFeePercent: 5, isActive: true },
];

const SEED_SKILLS: SkillCompetency[] = [
  { id: "sk-1", name: "Data Analysis", category: "Technical", isActive: true },
  {
    id: "sk-2",
    name: "Project Management",
    category: "Technical",
    isActive: true,
  },
  {
    id: "sk-3",
    name: "Process Improvement",
    category: "Technical",
    isActive: true,
  },
  {
    id: "sk-4",
    name: "Strategic Planning",
    category: "Technical",
    isActive: true,
  },
  {
    id: "sk-5",
    name: "Regulatory Compliance",
    category: "Technical",
    isActive: true,
  },
  {
    id: "sk-6",
    name: "Stakeholder Management",
    category: "Soft",
    isActive: true,
  },
  { id: "sk-7", name: "Project Leadership", category: "Soft", isActive: true },
  {
    id: "sk-8",
    name: "Client Communication",
    category: "Soft",
    isActive: true,
  },
  {
    id: "sk-9",
    name: "Financial Modeling",
    category: "Technical",
    isActive: true,
  },
  {
    id: "sk-10",
    name: "Microsoft Office Suite",
    category: "Software",
    isActive: true,
  },
  { id: "sk-11", name: "CRM Systems", category: "Software", isActive: false },
  {
    id: "sk-12",
    name: "Research & Development",
    category: "Technical",
    isActive: true,
  },
];

const SEED_DEPARTMENTS: Department[] = [
  {
    id: "dep-1",
    name: "Strategy & Advisory",
    departmentHead: "Alexandra Reid",
    costCenterCode: "STRAT-100",
    isActive: true,
  },
  {
    id: "dep-2",
    name: "Research & Development",
    departmentHead: "James Okafor",
    costCenterCode: "RD-200",
    isActive: true,
  },
  {
    id: "dep-3",
    name: "Client Services",
    departmentHead: "Priya Kapoor",
    costCenterCode: "CS-300",
    isActive: true,
  },
  {
    id: "dep-4",
    name: "Project Management",
    departmentHead: "Marcus Chen",
    costCenterCode: "PM-400",
    isActive: true,
  },
  {
    id: "dep-5",
    name: "Finance & Administration",
    departmentHead: "Elena Vasquez",
    costCenterCode: "FIN-500",
    isActive: true,
  },
  {
    id: "dep-6",
    name: "Business Development",
    departmentHead: "Alexandra Reid",
    costCenterCode: "BD-600",
    isActive: true,
  },
];

// ── Industry-specific defaults ─────────────────────────────────────────────────

export interface IndustryDefaults {
  serviceTypes: Omit<ServiceType, "isActive">[];
  departments: Omit<Department, "isActive">[];
  projectPhases: Omit<ProjectPhase, "isActive">[];
  skills: Omit<SkillCompetency, "isActive">[];
}

export function getIndustryDefaults(industry: string): IndustryDefaults {
  const normalized = industry.toLowerCase();

  if (
    normalized.includes("aec") ||
    normalized.includes("architecture") ||
    normalized.includes("engineering") ||
    normalized.includes("construction")
  ) {
    return {
      serviceTypes: [
        {
          id: "ist-1",
          name: "Architecture",
          billingCode: "ARCH",
          defaultRate: 185,
        },
        {
          id: "ist-2",
          name: "Structural Engineering",
          billingCode: "STRUC",
          defaultRate: 175,
        },
        {
          id: "ist-3",
          name: "Civil Engineering",
          billingCode: "CIVIL",
          defaultRate: 165,
        },
        {
          id: "ist-4",
          name: "MEP Engineering",
          billingCode: "MEP",
          defaultRate: 160,
        },
        {
          id: "ist-5",
          name: "Project Management",
          billingCode: "PM",
          defaultRate: 195,
        },
        {
          id: "ist-6",
          name: "Interior Design",
          billingCode: "INT",
          defaultRate: 145,
        },
      ],
      departments: [
        {
          id: "idep-1",
          name: "Architecture",
          departmentHead: "",
          costCenterCode: "ARCH-100",
        },
        {
          id: "idep-2",
          name: "Structural Engineering",
          departmentHead: "",
          costCenterCode: "STRUC-200",
        },
        {
          id: "idep-3",
          name: "MEP Engineering",
          departmentHead: "",
          costCenterCode: "MEP-300",
        },
        {
          id: "idep-4",
          name: "Project Management",
          departmentHead: "",
          costCenterCode: "PM-400",
        },
        {
          id: "idep-5",
          name: "Finance & Administration",
          departmentHead: "",
          costCenterCode: "FIN-500",
        },
      ],
      projectPhases: [
        { id: "ipp-1", name: "Schematic Design (SD)", standardFeePercent: 15 },
        {
          id: "ipp-2",
          name: "Design Development (DD)",
          standardFeePercent: 20,
        },
        {
          id: "ipp-3",
          name: "Construction Documents (CD)",
          standardFeePercent: 35,
        },
        { id: "ipp-4", name: "Bidding & Negotiation", standardFeePercent: 5 },
        {
          id: "ipp-5",
          name: "Construction Administration (CA)",
          standardFeePercent: 20,
        },
        {
          id: "ipp-6",
          name: "Post-Occupancy Evaluation",
          standardFeePercent: 5,
        },
      ],
      skills: [
        { id: "isk-1", name: "Revit", category: "Software" },
        { id: "isk-2", name: "AutoCAD", category: "Software" },
        { id: "isk-3", name: "BIM Coordination", category: "Technical" },
        { id: "isk-4", name: "Structural Analysis", category: "Technical" },
        { id: "isk-5", name: "LEED Certification", category: "Technical" },
        { id: "isk-6", name: "Project Leadership", category: "Soft" },
      ],
    };
  }

  if (
    normalized.includes("consulting") ||
    normalized.includes("management consulting")
  ) {
    return {
      serviceTypes: [
        {
          id: "ist-1",
          name: "Strategy & Advisory",
          billingCode: "STRAT",
          defaultRate: 350,
        },
        {
          id: "ist-2",
          name: "Management Consulting",
          billingCode: "MGMT",
          defaultRate: 300,
        },
        {
          id: "ist-3",
          name: "Digital Transformation",
          billingCode: "DIG",
          defaultRate: 280,
        },
        {
          id: "ist-4",
          name: "Change Management",
          billingCode: "CHNG",
          defaultRate: 260,
        },
        {
          id: "ist-5",
          name: "Operational Excellence",
          billingCode: "OPS",
          defaultRate: 275,
        },
        {
          id: "ist-6",
          name: "Financial Advisory",
          billingCode: "FIN",
          defaultRate: 320,
        },
      ],
      departments: [
        {
          id: "idep-1",
          name: "Strategy & Advisory",
          departmentHead: "",
          costCenterCode: "STRAT-100",
        },
        {
          id: "idep-2",
          name: "Digital Practice",
          departmentHead: "",
          costCenterCode: "DIG-200",
        },
        {
          id: "idep-3",
          name: "Operations Practice",
          departmentHead: "",
          costCenterCode: "OPS-300",
        },
        {
          id: "idep-4",
          name: "Client Development",
          departmentHead: "",
          costCenterCode: "CD-400",
        },
        {
          id: "idep-5",
          name: "Finance & Administration",
          departmentHead: "",
          costCenterCode: "FIN-500",
        },
      ],
      projectPhases: [
        { id: "ipp-1", name: "Scoping & Proposal", standardFeePercent: 5 },
        { id: "ipp-2", name: "Discovery & Assessment", standardFeePercent: 20 },
        { id: "ipp-3", name: "Analysis & Insights", standardFeePercent: 25 },
        { id: "ipp-4", name: "Recommendations", standardFeePercent: 20 },
        { id: "ipp-5", name: "Implementation Support", standardFeePercent: 25 },
        { id: "ipp-6", name: "Closeout & Handover", standardFeePercent: 5 },
      ],
      skills: [
        { id: "isk-1", name: "Strategic Planning", category: "Technical" },
        { id: "isk-2", name: "Financial Modeling", category: "Technical" },
        { id: "isk-3", name: "Change Management", category: "Technical" },
        { id: "isk-4", name: "Data Analysis", category: "Technical" },
        { id: "isk-5", name: "Executive Presentations", category: "Soft" },
        { id: "isk-6", name: "Stakeholder Management", category: "Soft" },
      ],
    };
  }

  if (
    normalized.includes("pharma") ||
    normalized.includes("life science") ||
    normalized.includes("pharmaceutical")
  ) {
    return {
      serviceTypes: [
        {
          id: "ist-1",
          name: "Clinical Development",
          billingCode: "CLIN",
          defaultRate: 250,
        },
        {
          id: "ist-2",
          name: "Regulatory Affairs",
          billingCode: "REG",
          defaultRate: 225,
        },
        {
          id: "ist-3",
          name: "Drug Development",
          billingCode: "DD",
          defaultRate: 240,
        },
        {
          id: "ist-4",
          name: "Market Access",
          billingCode: "MA",
          defaultRate: 210,
        },
        {
          id: "ist-5",
          name: "Medical Affairs",
          billingCode: "MED",
          defaultRate: 230,
        },
        {
          id: "ist-6",
          name: "Pharmacovigilance",
          billingCode: "PV",
          defaultRate: 200,
        },
      ],
      departments: [
        {
          id: "idep-1",
          name: "Clinical Development",
          departmentHead: "",
          costCenterCode: "CLIN-100",
        },
        {
          id: "idep-2",
          name: "Regulatory Affairs",
          departmentHead: "",
          costCenterCode: "REG-200",
        },
        {
          id: "idep-3",
          name: "Medical Affairs",
          departmentHead: "",
          costCenterCode: "MED-300",
        },
        {
          id: "idep-4",
          name: "Commercial & Market Access",
          departmentHead: "",
          costCenterCode: "COM-400",
        },
        {
          id: "idep-5",
          name: "Finance & Operations",
          departmentHead: "",
          costCenterCode: "FIN-500",
        },
      ],
      projectPhases: [
        {
          id: "ipp-1",
          name: "Pre-Clinical / Discovery",
          standardFeePercent: 10,
        },
        { id: "ipp-2", name: "Phase I / IND Filing", standardFeePercent: 15 },
        {
          id: "ipp-3",
          name: "Phase II / Proof of Concept",
          standardFeePercent: 20,
        },
        { id: "ipp-4", name: "Phase III / Pivotal", standardFeePercent: 30 },
        { id: "ipp-5", name: "Regulatory Submission", standardFeePercent: 15 },
        { id: "ipp-6", name: "Post-Approval", standardFeePercent: 10 },
      ],
      skills: [
        {
          id: "isk-1",
          name: "Clinical Trial Management",
          category: "Technical",
        },
        {
          id: "isk-2",
          name: "Regulatory Submissions (FDA/EMA)",
          category: "Technical",
        },
        { id: "isk-3", name: "GCP / GMP Compliance", category: "Technical" },
        { id: "isk-4", name: "Biostatistics", category: "Technical" },
        { id: "isk-5", name: "Medical Writing", category: "Technical" },
        { id: "isk-6", name: "Stakeholder Management", category: "Soft" },
      ],
    };
  }

  if (normalized.includes("biotech") || normalized.includes("biotechnology")) {
    return {
      serviceTypes: [
        {
          id: "ist-1",
          name: "R&D Research",
          billingCode: "RD",
          defaultRate: 220,
        },
        {
          id: "ist-2",
          name: "Process Development",
          billingCode: "PD",
          defaultRate: 200,
        },
        {
          id: "ist-3",
          name: "Technology Transfer",
          billingCode: "TT",
          defaultRate: 215,
        },
        {
          id: "ist-4",
          name: "Lab Research",
          billingCode: "LAB",
          defaultRate: 185,
        },
        {
          id: "ist-5",
          name: "Regulatory Compliance",
          billingCode: "REG",
          defaultRate: 210,
        },
        {
          id: "ist-6",
          name: "Quality Systems",
          billingCode: "QS",
          defaultRate: 190,
        },
      ],
      departments: [
        {
          id: "idep-1",
          name: "Research & Development",
          departmentHead: "",
          costCenterCode: "RD-100",
        },
        {
          id: "idep-2",
          name: "Process Development",
          departmentHead: "",
          costCenterCode: "PD-200",
        },
        {
          id: "idep-3",
          name: "Quality & Compliance",
          departmentHead: "",
          costCenterCode: "QC-300",
        },
        {
          id: "idep-4",
          name: "Business Development",
          departmentHead: "",
          costCenterCode: "BD-400",
        },
        {
          id: "idep-5",
          name: "Finance & Administration",
          departmentHead: "",
          costCenterCode: "FIN-500",
        },
      ],
      projectPhases: [
        { id: "ipp-1", name: "Research / Discovery", standardFeePercent: 20 },
        { id: "ipp-2", name: "Proof of Concept", standardFeePercent: 15 },
        { id: "ipp-3", name: "Development", standardFeePercent: 30 },
        { id: "ipp-4", name: "Scale-Up / Transfer", standardFeePercent: 20 },
        { id: "ipp-5", name: "Validation", standardFeePercent: 10 },
        { id: "ipp-6", name: "Commercialization", standardFeePercent: 5 },
      ],
      skills: [
        { id: "isk-1", name: "Molecular Biology", category: "Technical" },
        { id: "isk-2", name: "Bioinformatics", category: "Technical" },
        { id: "isk-3", name: "Lab Operations", category: "Technical" },
        { id: "isk-4", name: "ISO / GMP Standards", category: "Technical" },
        { id: "isk-5", name: "Patent & IP Management", category: "Technical" },
        { id: "isk-6", name: "Cross-Functional Leadership", category: "Soft" },
      ],
    };
  }

  // Default: universal professional services
  return {
    serviceTypes: [
      {
        id: "ist-1",
        name: "Strategy & Planning",
        billingCode: "STRAT",
        defaultRate: 220,
      },
      {
        id: "ist-2",
        name: "Research & Analysis",
        billingCode: "RES",
        defaultRate: 185,
      },
      {
        id: "ist-3",
        name: "Design & Development",
        billingCode: "DEV",
        defaultRate: 175,
      },
      {
        id: "ist-4",
        name: "Implementation",
        billingCode: "IMPL",
        defaultRate: 165,
      },
      {
        id: "ist-5",
        name: "Technical Consulting",
        billingCode: "TECH",
        defaultRate: 195,
      },
      {
        id: "ist-6",
        name: "Client Advisory",
        billingCode: "ADV",
        defaultRate: 250,
      },
    ],
    departments: [
      {
        id: "idep-1",
        name: "Strategy & Advisory",
        departmentHead: "",
        costCenterCode: "STRAT-100",
      },
      {
        id: "idep-2",
        name: "Research & Development",
        departmentHead: "",
        costCenterCode: "RD-200",
      },
      {
        id: "idep-3",
        name: "Client Services",
        departmentHead: "",
        costCenterCode: "CS-300",
      },
      {
        id: "idep-4",
        name: "Project Management",
        departmentHead: "",
        costCenterCode: "PM-400",
      },
      {
        id: "idep-5",
        name: "Finance & Administration",
        departmentHead: "",
        costCenterCode: "FIN-500",
      },
    ],
    projectPhases: [
      { id: "ipp-1", name: "Initiation", standardFeePercent: 5 },
      { id: "ipp-2", name: "Planning", standardFeePercent: 10 },
      { id: "ipp-3", name: "Discovery & Research", standardFeePercent: 15 },
      { id: "ipp-4", name: "Design / Development", standardFeePercent: 30 },
      { id: "ipp-5", name: "Review & Approval", standardFeePercent: 10 },
      {
        id: "ipp-6",
        name: "Delivery / Implementation",
        standardFeePercent: 25,
      },
      { id: "ipp-7", name: "Closeout", standardFeePercent: 5 },
    ],
    skills: [
      { id: "isk-1", name: "Data Analysis", category: "Technical" },
      { id: "isk-2", name: "Project Management", category: "Technical" },
      { id: "isk-3", name: "Process Improvement", category: "Technical" },
      { id: "isk-4", name: "Strategic Planning", category: "Technical" },
      { id: "isk-5", name: "Client Communication", category: "Soft" },
      { id: "isk-6", name: "Project Leadership", category: "Soft" },
    ],
  };
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function MasterDataProvider({ children }: { children: ReactNode }) {
  const [ptoTypes, setPtoTypesRaw] = useState<PtoType[]>(SEED_PTO_TYPES);
  const [employeeTypes, setEmployeeTypesRaw] =
    useState<EmployeeType[]>(SEED_EMPLOYEE_TYPES);
  const [expenseCategories, setExpenseCategoriesRaw] = useState<
    ExpenseCategory[]
  >(SEED_EXPENSE_CATEGORIES);
  const [serviceTypes, setServiceTypesRaw] =
    useState<ServiceType[]>(SEED_SERVICE_TYPES);
  const [projectTypes, setProjectTypesRaw] =
    useState<ProjectType[]>(SEED_PROJECT_TYPES);
  const [contractTypes, setContractTypesRaw] =
    useState<ContractType[]>(SEED_CONTRACT_TYPES);
  const [billingRateCategories, setBillingRateCategoriesRaw] = useState<
    BillingRateCategory[]
  >(SEED_BILLING_RATE_CATEGORIES);
  const [nonProjectTimeCategories, setNonProjectTimeCategoriesRaw] = useState<
    NonProjectTimeCategory[]
  >(SEED_NON_PROJECT_TIME);
  const [officeLocations, setOfficeLocationsRaw] = useState<OfficeLocation[]>(
    SEED_OFFICE_LOCATIONS,
  );
  const [projectPhases, setProjectPhasesRaw] =
    useState<ProjectPhase[]>(SEED_PROJECT_PHASES);
  const [skillsCompetencies, setSkillsCompetenciesRaw] =
    useState<SkillCompetency[]>(SEED_SKILLS);
  const [departments, setDepartmentsRaw] =
    useState<Department[]>(SEED_DEPARTMENTS);

  const setPtoTypes = useCallback(
    (fn: (p: PtoType[]) => PtoType[]) => setPtoTypesRaw(fn),
    [],
  );
  const setEmployeeTypes = useCallback(
    (fn: (p: EmployeeType[]) => EmployeeType[]) => setEmployeeTypesRaw(fn),
    [],
  );
  const setExpenseCategories = useCallback(
    (fn: (p: ExpenseCategory[]) => ExpenseCategory[]) =>
      setExpenseCategoriesRaw(fn),
    [],
  );
  const setServiceTypes = useCallback(
    (fn: (p: ServiceType[]) => ServiceType[]) => setServiceTypesRaw(fn),
    [],
  );
  const setProjectTypes = useCallback(
    (fn: (p: ProjectType[]) => ProjectType[]) => setProjectTypesRaw(fn),
    [],
  );
  const setContractTypes = useCallback(
    (fn: (p: ContractType[]) => ContractType[]) => setContractTypesRaw(fn),
    [],
  );
  const setBillingRateCategories = useCallback(
    (fn: (p: BillingRateCategory[]) => BillingRateCategory[]) =>
      setBillingRateCategoriesRaw(fn),
    [],
  );
  const setNonProjectTimeCategories = useCallback(
    (fn: (p: NonProjectTimeCategory[]) => NonProjectTimeCategory[]) =>
      setNonProjectTimeCategoriesRaw(fn),
    [],
  );
  const setOfficeLocations = useCallback(
    (fn: (p: OfficeLocation[]) => OfficeLocation[]) =>
      setOfficeLocationsRaw(fn),
    [],
  );
  const setProjectPhases = useCallback(
    (fn: (p: ProjectPhase[]) => ProjectPhase[]) => setProjectPhasesRaw(fn),
    [],
  );
  const setSkillsCompetencies = useCallback(
    (fn: (p: SkillCompetency[]) => SkillCompetency[]) =>
      setSkillsCompetenciesRaw(fn),
    [],
  );
  const setDepartments = useCallback(
    (fn: (p: Department[]) => Department[]) => setDepartmentsRaw(fn),
    [],
  );

  return (
    <MasterDataContext.Provider
      value={{
        ptoTypes,
        employeeTypes,
        expenseCategories,
        serviceTypes,
        projectTypes,
        contractTypes,
        billingRateCategories,
        nonProjectTimeCategories,
        officeLocations,
        projectPhases,
        skillsCompetencies,
        departments,
        setPtoTypes,
        setEmployeeTypes,
        setExpenseCategories,
        setServiceTypes,
        setProjectTypes,
        setContractTypes,
        setBillingRateCategories,
        setNonProjectTimeCategories,
        setOfficeLocations,
        setProjectPhases,
        setSkillsCompetencies,
        setDepartments,
      }}
    >
      {children}
    </MasterDataContext.Provider>
  );
}

export function useMasterData() {
  const ctx = useContext(MasterDataContext);
  if (!ctx)
    throw new Error("useMasterData must be used within MasterDataProvider");
  return ctx;
}
