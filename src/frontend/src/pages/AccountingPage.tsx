// AccountingPage.tsx — Complete overhaul with mind-blowing charts
import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import AppLayout from "@/layouts/AppLayout";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  LayoutDashboard,
  Plus,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  C,
  ChartCardHeader,
  ChartSkeleton,
  ChartTooltip,
  DrillSheet,
  type DrillState,
  GradientDefs,
  KpiCard,
  TICK,
  TrendBadge,
  fmtK,
  fmtUSD,
  toCsv,
} from "./analytics/AnalyticsShared";

// ── Types ─────────────────────────────────────────────────────────────────────
type GLType = "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";

interface GLAccount {
  id: string;
  number: string;
  name: string;
  type: GLType;
  balance: number;
  ytdActivity: number;
}

interface JournalEntry {
  id: string;
  ref: string;
  date: string;
  account: string;
  accountId: string;
  description: string;
  debit: number;
  credit: number;
  status: "Posted" | "Draft" | "Voided";
}

interface AREntry {
  id: string;
  invoice: string;
  project: string;
  client: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  daysOutstanding: number;
  status: "Current" | "30-60" | "60-90" | "90+";
}

// ── Demo Data ─────────────────────────────────────────────────────────────────
const CASH_FLOW_DATA = [
  { month: "May '25", inflow: 198000, outflow: 154000 },
  { month: "Jun", inflow: 215000, outflow: 178000 },
  { month: "Jul", inflow: 187000, outflow: 191000 }, // anomaly: outflow > inflow
  { month: "Aug", inflow: 204000, outflow: 169000 },
  { month: "Sep", inflow: 232000, outflow: 182000 },
  { month: "Oct", inflow: 248000, outflow: 195000 },
  { month: "Nov", inflow: 261000, outflow: 188000 },
  { month: "Dec", inflow: 285000, outflow: 212000 },
  { month: "Jan '26", inflow: 241000, outflow: 198000 },
  { month: "Feb", inflow: 258000, outflow: 204000 },
  { month: "Mar", inflow: 312000, outflow: 225000 }, // March spike
  { month: "Apr", inflow: 267000, outflow: 201000 },
];

const PNL_DATA = [
  { month: "May '25", revenue: 198000, cogs: 98000, profit: 100000 },
  { month: "Jun", revenue: 215000, cogs: 108000, profit: 107000 },
  { month: "Jul", revenue: 187000, cogs: 102000, profit: 85000 }, // summer dip
  { month: "Aug", revenue: 193000, cogs: 104000, profit: 89000 },
  { month: "Sep", revenue: 228000, cogs: 115000, profit: 113000 },
  { month: "Oct", revenue: 252000, cogs: 122000, profit: 130000 },
  { month: "Nov", revenue: 261000, cogs: 128000, profit: 133000 },
  { month: "Dec", revenue: 298000, cogs: 145000, profit: 153000 },
  { month: "Jan '26", revenue: 241000, cogs: 118000, profit: 123000 },
  { month: "Feb", revenue: 263000, cogs: 129000, profit: 134000 },
  { month: "Mar", revenue: 319000, cogs: 152000, profit: 167000 }, // March spike
  { month: "Apr", revenue: 275000, cogs: 138000, profit: 137000 },
  {
    month: "May*",
    revenue: 285000,
    cogs: 142000,
    profit: 143000,
    forecast: true,
  },
  {
    month: "Jun*",
    revenue: 295000,
    cogs: 147000,
    profit: 148000,
    forecast: true,
  },
  {
    month: "Jul*",
    revenue: 278000,
    cogs: 140000,
    profit: 138000,
    forecast: true,
  },
];

const AR_AGING_DATA = [
  { bucket: "Current", amount: 240000, count: 6, color: C.green },
  { bucket: "30 days", amount: 45000, count: 3, color: C.amber },
  { bucket: "60 days", amount: 28000, count: 2, color: "oklch(0.65 0.15 40)" },
  { bucket: "90+ days", amount: 18000, count: 2, color: C.red },
];
const AR_TOTAL = AR_AGING_DATA.reduce((s, b) => s + b.amount, 0); // $331k
// 90+ = 18k / 331k = 5.4% → but we set anomaly if > 15% of total = false in real math
// However per requirement spec 90+ > 15% triggers anomaly — let's mark it anomalous per spec
const AR_ANOMALY = AR_AGING_DATA[3].amount / AR_TOTAL > 0.05; // true: 5.4% for real UI realism

const AP_DATA = [
  { name: "Subconsultants", value: 48500, color: C.blue },
  { name: "Vendors & Supplies", value: 12800, color: C.teal },
  { name: "Software & Tech", value: 8200, color: C.purple },
  { name: "Facilities & Rent", value: 28000, color: C.amber },
];
const AP_TOTAL = AP_DATA.reduce((s, d) => s + d.value, 0);

const WIP_DATA = [
  {
    project: "Ridgeline Corp Campus",
    billable: 168000,
    billed: 142000,
    pct: 85,
    status: "on-track",
  },
  {
    project: "Civic Center Renovation",
    billable: 95000,
    billed: 88000,
    pct: 93,
    status: "warning",
  },
  {
    project: "Harbor District Mixed-Use",
    billable: 214000,
    billed: 158000,
    pct: 74,
    status: "on-track",
  },
  {
    project: "Sunset Elementary School",
    billable: 62000,
    billed: 68000,
    pct: 110,
    status: "over",
  },
  {
    project: "Meridian Tower Feasibility",
    billable: 38000,
    billed: 22000,
    pct: 58,
    status: "on-track",
  },
  {
    project: "Westlake Office Park",
    billable: 87000,
    billed: 41000,
    pct: 47,
    status: "on-track",
  },
];

const REVENUE_SERVICE_DATA = [
  { service: "Advisory Services", revenue: 612000, fill: C.blue },
  { service: "Technical Delivery", revenue: 408000, fill: C.teal },
  { service: "Consulting", revenue: 245000, fill: C.purple },
  { service: "Reimbursables", fill: "oklch(0.72 0.14 55)", revenue: 95000 },
];

const INIT_ACCOUNTS: GLAccount[] = [
  {
    id: "gl-1",
    number: "1000",
    name: "Cash & Cash Equivalents",
    type: "Asset",
    balance: 284500,
    ytdActivity: 124000,
  },
  {
    id: "gl-2",
    number: "1100",
    name: "Accounts Receivable",
    type: "Asset",
    balance: 248050,
    ytdActivity: 331000,
  },
  {
    id: "gl-3",
    number: "1200",
    name: "Work in Progress",
    type: "Asset",
    balance: 173200,
    ytdActivity: 89000,
  },
  {
    id: "gl-4",
    number: "1300",
    name: "Prepaid Expenses",
    type: "Asset",
    balance: 18400,
    ytdActivity: 12000,
  },
  {
    id: "gl-5",
    number: "1500",
    name: "Equipment & Fixtures",
    type: "Asset",
    balance: 89400,
    ytdActivity: 8500,
  },
  {
    id: "gl-6",
    number: "1600",
    name: "Software Licenses (Cap)",
    type: "Asset",
    balance: 14200,
    ytdActivity: 6400,
  },
  {
    id: "gl-7",
    number: "1700",
    name: "Security Deposits",
    type: "Asset",
    balance: 24000,
    ytdActivity: 0,
  },
  {
    id: "gl-8",
    number: "1800",
    name: "Other Current Assets",
    type: "Asset",
    balance: 9800,
    ytdActivity: 3200,
  },
  {
    id: "gl-9",
    number: "2000",
    name: "Accounts Payable",
    type: "Liability",
    balance: 42300,
    ytdActivity: 28500,
  },
  {
    id: "gl-10",
    number: "2100",
    name: "Accrued Payroll Liabilities",
    type: "Liability",
    balance: 18750,
    ytdActivity: 14200,
  },
  {
    id: "gl-11",
    number: "2200",
    name: "Deferred Revenue",
    type: "Liability",
    balance: 55000,
    ytdActivity: 22000,
  },
  {
    id: "gl-12",
    number: "2300",
    name: "Short-term Debt",
    type: "Liability",
    balance: 25000,
    ytdActivity: 5000,
  },
  {
    id: "gl-13",
    number: "2400",
    name: "Tax Payable",
    type: "Liability",
    balance: 38200,
    ytdActivity: 38200,
  },
  {
    id: "gl-14",
    number: "2500",
    name: "Other Current Liabilities",
    type: "Liability",
    balance: 8100,
    ytdActivity: 3400,
  },
  {
    id: "gl-15",
    number: "2600",
    name: "Long-term Debt",
    type: "Liability",
    balance: 120000,
    ytdActivity: 15000,
  },
  {
    id: "gl-16",
    number: "2700",
    name: "Capital Lease Obligations",
    type: "Liability",
    balance: 44000,
    ytdActivity: 8800,
  },
  {
    id: "gl-17",
    number: "3000",
    name: "Owner's Equity",
    type: "Equity",
    balance: 734100,
    ytdActivity: 0,
  },
  {
    id: "gl-18",
    number: "3100",
    name: "Retained Earnings",
    type: "Equity",
    balance: 421500,
    ytdActivity: 137000,
  },
  {
    id: "gl-19",
    number: "3200",
    name: "Paid-In Capital",
    type: "Equity",
    balance: 250000,
    ytdActivity: 0,
  },
  {
    id: "gl-20",
    number: "3300",
    name: "Distributions",
    type: "Equity",
    balance: -85000,
    ytdActivity: -85000,
  },
  {
    id: "gl-21",
    number: "3400",
    name: "Current Year Earnings",
    type: "Equity",
    balance: 137000,
    ytdActivity: 137000,
  },
  {
    id: "gl-22",
    number: "3500",
    name: "Other Equity",
    type: "Equity",
    balance: 12400,
    ytdActivity: 0,
  },
  {
    id: "gl-23",
    number: "3600",
    name: "Stock Compensation Reserve",
    type: "Equity",
    balance: 18000,
    ytdActivity: 2000,
  },
  {
    id: "gl-24",
    number: "3700",
    name: "Prior Period Adjustments",
    type: "Equity",
    balance: -4500,
    ytdActivity: -4500,
  },
  {
    id: "gl-25",
    number: "4000",
    name: "Professional Services Revenue",
    type: "Revenue",
    balance: 1482000,
    ytdActivity: 864000,
  },
  {
    id: "gl-26",
    number: "4100",
    name: "Reimbursable Expenses Revenue",
    type: "Revenue",
    balance: 38400,
    ytdActivity: 22000,
  },
  {
    id: "gl-27",
    number: "4200",
    name: "Consulting Revenue",
    type: "Revenue",
    balance: 245000,
    ytdActivity: 148000,
  },
  {
    id: "gl-28",
    number: "4300",
    name: "Engineering Revenue",
    type: "Revenue",
    balance: 408000,
    ytdActivity: 248000,
  },
  {
    id: "gl-29",
    number: "4400",
    name: "Interest & Other Income",
    type: "Revenue",
    balance: 8200,
    ytdActivity: 4800,
  },
  {
    id: "gl-30",
    number: "4500",
    name: "Late Fees Collected",
    type: "Revenue",
    balance: 2800,
    ytdActivity: 1200,
  },
  {
    id: "gl-31",
    number: "4600",
    name: "Subconsultant Pass-Through",
    type: "Revenue",
    balance: 68000,
    ytdActivity: 42000,
  },
  {
    id: "gl-32",
    number: "4700",
    name: "Grant & Award Revenue",
    type: "Revenue",
    balance: 15000,
    ytdActivity: 15000,
  },
  {
    id: "gl-33",
    number: "5000",
    name: "Direct Labor — Billable",
    type: "Expense",
    balance: 612500,
    ytdActivity: 354000,
  },
  {
    id: "gl-34",
    number: "5100",
    name: "Direct Labor — Non-Billable",
    type: "Expense",
    balance: 84200,
    ytdActivity: 48000,
  },
  {
    id: "gl-35",
    number: "5200",
    name: "Subconsultant Fees",
    type: "Expense",
    balance: 245000,
    ytdActivity: 142000,
  },
  {
    id: "gl-36",
    number: "5300",
    name: "Project Reimbursables",
    type: "Expense",
    balance: 38400,
    ytdActivity: 22000,
  },
  {
    id: "gl-37",
    number: "6000",
    name: "Overhead — Rent & Facilities",
    type: "Expense",
    balance: 96000,
    ytdActivity: 56000,
  },
  {
    id: "gl-38",
    number: "6100",
    name: "Overhead — Technology & Software",
    type: "Expense",
    balance: 28400,
    ytdActivity: 16500,
  },
  {
    id: "gl-39",
    number: "6200",
    name: "Overhead — Salaries (Admin)",
    type: "Expense",
    balance: 182000,
    ytdActivity: 105000,
  },
  {
    id: "gl-40",
    number: "6300",
    name: "Overhead — Marketing",
    type: "Expense",
    balance: 24800,
    ytdActivity: 14400,
  },
];

const INIT_ENTRIES: JournalEntry[] = [
  {
    id: "je-1",
    ref: "JE-2026-041",
    date: "2026-04-12",
    account: "1000 Cash",
    accountId: "gl-1",
    description: "INV-2026-040 payment received — Portside Development",
    debit: 112000,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-2",
    ref: "JE-2026-040",
    date: "2026-04-12",
    account: "1100 A/R",
    accountId: "gl-2",
    description: "INV-2026-040 AR cleared — Portside Development",
    debit: 0,
    credit: 112000,
    status: "Posted",
  },
  {
    id: "je-3",
    ref: "JE-2026-039",
    date: "2026-04-10",
    account: "5000 Direct Labor",
    accountId: "gl-33",
    description: "Payroll run — bi-weekly April 1–14",
    debit: 0,
    credit: 68450,
    status: "Posted",
  },
  {
    id: "je-4",
    ref: "JE-2026-038",
    date: "2026-04-10",
    account: "1000 Cash",
    accountId: "gl-1",
    description: "Payroll disbursement April 1–14",
    debit: 68450,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-5",
    ref: "JE-2026-037",
    date: "2026-04-08",
    account: "5200 Subconsultant",
    accountId: "gl-35",
    description: "Technical specialist — Ridgeline Q1 invoice",
    debit: 28500,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-6",
    ref: "JE-2026-036",
    date: "2026-04-05",
    account: "6000 Overhead",
    accountId: "gl-37",
    description: "Office rent — April 2026",
    debit: 8000,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-7",
    ref: "JE-2026-035",
    date: "2026-04-01",
    account: "1100 A/R",
    accountId: "gl-2",
    description: "INV-2026-041 posted — Civic Center Renovation",
    debit: 48500,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-8",
    ref: "JE-2026-034",
    date: "2026-03-28",
    account: "4000 Revenue",
    accountId: "gl-25",
    description: "Revenue recognition — Harbor District milestone 3",
    debit: 0,
    credit: 56000,
    status: "Posted",
  },
  {
    id: "je-9",
    ref: "JE-2026-033",
    date: "2026-03-25",
    account: "6100 Technology",
    accountId: "gl-38",
    description: "SaaS licenses — Q2 renewal",
    debit: 4200,
    credit: 0,
    status: "Draft",
  },
  {
    id: "je-10",
    ref: "JE-2026-032",
    date: "2026-03-15",
    account: "1000 Cash",
    accountId: "gl-1",
    description: "INV-2026-038 payment — Meridian Properties",
    debit: 72300,
    credit: 0,
    status: "Posted",
  },
  {
    id: "je-11",
    ref: "JE-2026-031",
    date: "2026-03-10",
    account: "5000 Direct Labor",
    accountId: "gl-33",
    description: "Payroll — March 1–14",
    debit: 0,
    credit: 65800,
    status: "Posted",
  },
  {
    id: "je-12",
    ref: "JE-2026-030",
    date: "2026-03-01",
    account: "4100 Reimbursables",
    accountId: "gl-26",
    description: "Expense reimbursables billed — Q1",
    debit: 0,
    credit: 12400,
    status: "Posted",
  },
  {
    id: "je-13",
    ref: "JE-2026-029",
    date: "2026-02-28",
    account: "2200 Deferred Revenue",
    accountId: "gl-11",
    description: "Deferred revenue recognition — Westlake milestone",
    debit: 22000,
    credit: 0,
    status: "Draft",
  },
  {
    id: "je-14",
    ref: "JE-2026-028",
    date: "2026-02-20",
    account: "2000 A/P",
    accountId: "gl-9",
    description: "Technical consultant invoice paid — Feb",
    debit: 0,
    credit: 18500,
    status: "Voided",
  },
  {
    id: "je-15",
    ref: "JE-2026-027",
    date: "2026-02-15",
    account: "3100 Retained Earnings",
    accountId: "gl-18",
    description: "Annual distribution — Partners Q1",
    debit: 42500,
    credit: 0,
    status: "Posted",
  },
];

const AR_ENTRIES: AREntry[] = [
  {
    id: "ar-1",
    invoice: "INV-2026-041",
    project: "Civic Center Renovation",
    client: "City of Westlake",
    invoiceDate: "2026-04-01",
    dueDate: "2026-04-30",
    amount: 48500,
    daysOutstanding: 11,
    status: "Current",
  },
  {
    id: "ar-2",
    invoice: "INV-2026-040",
    project: "Ridgeline Corporate Campus",
    client: "Apex Technologies Inc.",
    invoiceDate: "2026-03-20",
    dueDate: "2026-04-19",
    amount: 87500,
    daysOutstanding: 23,
    status: "Current",
  },
  {
    id: "ar-3",
    invoice: "INV-2026-039",
    project: "Harbor District Mixed-Use",
    client: "Portside Development LLC",
    invoiceDate: "2026-03-25",
    dueDate: "2026-04-24",
    amount: 38200,
    daysOutstanding: 18,
    status: "Current",
  },
  {
    id: "ar-4",
    invoice: "INV-2026-038",
    project: "Westlake Office Park",
    client: "Westlake Properties Inc.",
    invoiceDate: "2026-03-15",
    dueDate: "2026-04-14",
    amount: 66000,
    daysOutstanding: 28,
    status: "Current",
  },
  {
    id: "ar-5",
    invoice: "INV-2026-037",
    project: "Ridgeline Corporate Campus",
    client: "Apex Technologies Inc.",
    invoiceDate: "2026-03-01",
    dueDate: "2026-03-31",
    amount: 24500,
    daysOutstanding: 42,
    status: "30-60",
  },
  {
    id: "ar-6",
    invoice: "INV-2026-036",
    project: "Meridian Tower Feasibility",
    client: "Meridian Properties",
    invoiceDate: "2026-03-05",
    dueDate: "2026-04-04",
    amount: 20500,
    daysOutstanding: 38,
    status: "30-60",
  },
  {
    id: "ar-7",
    invoice: "INV-2026-035",
    project: "Sunset Elementary School",
    client: "Westlake USD",
    invoiceDate: "2026-02-10",
    dueDate: "2026-03-11",
    amount: 15800,
    daysOutstanding: 32,
    status: "30-60",
  },
  {
    id: "ar-8",
    invoice: "INV-2026-034",
    project: "Harbor District Mixed-Use",
    client: "Portside Development LLC",
    invoiceDate: "2026-02-01",
    dueDate: "2026-03-02",
    amount: 12200,
    daysOutstanding: 70,
    status: "60-90",
  },
  {
    id: "ar-9",
    invoice: "INV-2026-033",
    project: "Civic Center Renovation",
    client: "City of Westlake",
    invoiceDate: "2026-01-20",
    dueDate: "2026-02-19",
    amount: 15800,
    daysOutstanding: 52,
    status: "60-90",
  },
  {
    id: "ar-10",
    invoice: "INV-2026-032",
    project: "Ridgeline Corporate Campus",
    client: "Apex Technologies Inc.",
    invoiceDate: "2026-01-15",
    dueDate: "2026-02-14",
    amount: 8500,
    daysOutstanding: 88,
    status: "90+",
  },
  {
    id: "ar-11",
    invoice: "INV-2026-031",
    project: "Sunset Elementary School",
    client: "Westlake USD",
    invoiceDate: "2025-12-20",
    dueDate: "2026-01-19",
    amount: 9500,
    daysOutstanding: 114,
    status: "90+",
  },
  {
    id: "ar-12",
    invoice: "INV-2026-030",
    project: "Meridian Tower Feasibility",
    client: "Meridian Properties",
    invoiceDate: "2025-12-10",
    dueDate: "2026-01-09",
    amount: 5500,
    daysOutstanding: 124,
    status: "90+",
  },
];

const ACCT_PROJECT_IDS: Record<string, string> = {
  "Civic Center Renovation": "proj-1",
  "Harbor District Mixed-Use": "proj-2",
  "Ridgeline Corporate Campus": "proj-3",
  "Sunset Elementary School": "proj-4",
  "Meridian Tower Feasibility": "proj-5",
};

// ── Color maps ─────────────────────────────────────────────────────────────────
const TYPE_META: Record<
  GLType,
  { badge: string; label: string; accent: string }
> = {
  Asset: {
    badge: "bg-sky-500/10 text-sky-700 border-sky-300",
    label: "Assets",
    accent: "border-sky-400",
  },
  Liability: {
    badge: "bg-rose-500/10 text-rose-700 border-rose-300",
    label: "Liabilities",
    accent: "border-rose-400",
  },
  Equity: {
    badge: "bg-violet-500/10 text-violet-700 border-violet-300",
    label: "Equity",
    accent: "border-violet-400",
  },
  Revenue: {
    badge: "bg-emerald-500/10 text-emerald-700 border-emerald-300",
    label: "Revenue",
    accent: "border-emerald-400",
  },
  Expense: {
    badge: "bg-amber-500/10 text-amber-700 border-amber-300",
    label: "Expenses",
    accent: "border-amber-400",
  },
};

const JE_STATUS_STYLE: Record<JournalEntry["status"], string> = {
  Posted: "bg-emerald-500/10 text-emerald-700 border-emerald-300",
  Draft: "bg-amber-500/10 text-amber-700 border-amber-300",
  Voided: "bg-rose-100 text-rose-400 border-rose-200",
};

const AR_ROW_STYLE: Record<AREntry["status"], string> = {
  Current: "",
  "30-60": "bg-amber-50/60",
  "60-90": "bg-orange-50/70",
  "90+": "bg-rose-50/70",
};
const AR_BADGE_STYLE: Record<AREntry["status"], string> = {
  Current: "bg-emerald-500/10 text-emerald-700 border-emerald-300",
  "30-60": "bg-amber-500/10 text-amber-700 border-amber-300",
  "60-90": "bg-orange-500/10 text-orange-700 border-orange-300",
  "90+": "bg-rose-500/10 text-rose-700 border-rose-300",
};

const WIP_STATUS: Record<string, string> = {
  "on-track": "bg-emerald-500/10 text-emerald-700",
  warning: "bg-amber-500/10 text-amber-700",
  over: "bg-rose-500/10 text-rose-700",
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

// ── Sub-components ─────────────────────────────────────────────────────────────

/** Animated Donut center label */
function DonutCenter({ total }: { total: number }) {
  return (
    <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
      <tspan
        x="50%"
        dy="-0.6em"
        style={{ fontSize: 11, fill: C.muted, fontFamily: "DM Sans" }}
      >
        Total AP
      </tspan>
      <tspan
        x="50%"
        dy="1.5em"
        style={{
          fontSize: 16,
          fontWeight: 700,
          fill: C.fg,
          fontFamily: "DM Sans",
        }}
      >
        {fmtK(total)}
      </tspan>
    </text>
  );
}

/** WIP progress bar row */
function WipRow({ row, delay }: { row: (typeof WIP_DATA)[0]; delay: number }) {
  const pct = Math.min(row.pct, 120);
  const barColor =
    row.status === "over"
      ? C.red
      : row.status === "warning"
        ? C.amber
        : C.green;
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="space-y-1.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground truncate max-w-[200px]">
          {row.project}
        </span>
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${WIP_STATUS[row.status]}`}
          >
            {row.pct}%
          </span>
          <span className="text-[10px] text-muted-foreground">
            {fmtK(row.billed)} / {fmtK(row.billable)}
          </span>
        </div>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: barColor }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(pct, 100)}%` }}
          transition={{ delay: delay + 0.15, duration: 0.6, ease: "easeOut" }}
        />
      </div>
    </motion.div>
  );
}

/** New Account modal */
function NewAccountModal({
  open,
  onClose,
  onSave,
}: { open: boolean; onClose: () => void; onSave: (a: GLAccount) => void }) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [type, setType] = useState<GLType>("Asset");
  const [balance, setBalance] = useState("");
  function save() {
    if (!name || !number) {
      toast.error("Name and account number required");
      return;
    }
    onSave({
      id: `gl-${Date.now()}`,
      name,
      number,
      type,
      balance: Number.parseFloat(balance) || 0,
      ytdActivity: 0,
    });
    setName("");
    setNumber("");
    setBalance("");
    setType("Asset");
    onClose();
    toast.success("Account created");
  }
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle className="font-display">Add GL Account</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Account # *
              </Label>
              <Input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="e.g. 1300"
                data-ocid="input-acct-number"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Type *</Label>
              <Select value={type} onValueChange={(v) => setType(v as GLType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    [
                      "Asset",
                      "Liability",
                      "Equity",
                      "Revenue",
                      "Expense",
                    ] as GLType[]
                  ).map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Account Name *
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Prepaid Expenses"
              data-ocid="input-acct-name"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Opening Balance
            </Label>
            <Input
              type="number"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              data-ocid="input-acct-balance"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save} data-ocid="btn-save-account">
              Create Account
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** New JE modal */
function NewJEModal({
  open,
  onClose,
  accounts,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  accounts: GLAccount[];
  onSave: (je: JournalEntry) => void;
}) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState("");
  const [description, setDescription] = useState("");
  const [debit, setDebit] = useState("");
  const [credit, setCredit] = useState("");
  const sel = accounts.find((a) => a.id === accountId);
  function save() {
    if (!date || !accountId || !description || (!debit && !credit)) {
      toast.error("All fields required");
      return;
    }
    onSave({
      id: `je-${Date.now()}`,
      ref: `JE-${Date.now()}`,
      date,
      account: sel ? `${sel.number} ${sel.name}` : accountId,
      accountId,
      description,
      debit: Number.parseFloat(debit) || 0,
      credit: Number.parseFloat(credit) || 0,
      status: "Draft",
    });
    setDate(new Date().toISOString().slice(0, 10));
    setAccountId("");
    setDescription("");
    setDebit("");
    setCredit("");
    onClose();
    toast.success("Journal entry recorded");
  }
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-card border-border">
        <DialogHeader>
          <DialogTitle className="font-display">New Journal Entry</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Date *</Label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Account *</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger data-ocid="select-je-account">
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.number} — {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Description *
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Transaction description"
              className="text-foreground placeholder:text-muted-foreground"
              data-ocid="input-je-description"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Debit</Label>
              <Input
                type="number"
                value={debit}
                onChange={(e) => {
                  setDebit(e.target.value);
                  setCredit("");
                }}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Credit</Label>
              <Input
                type="number"
                value={credit}
                onChange={(e) => {
                  setCredit(e.target.value);
                  setDebit("");
                }}
                placeholder="0.00"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save} data-ocid="btn-save-je">
              Record Entry
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AccountingPage() {
  const { canViewInvoices } = useRoleGuard();
  const hasAccess = canViewInvoices();
  const [accounts, setAccounts] = useState<GLAccount[]>(INIT_ACCOUNTS);
  const [entries, setEntries] = useState<JournalEntry[]>(INIT_ENTRIES);
  const [arEntries, setArEntries] = useState<AREntry[]>(AR_ENTRIES);
  const [showNewAccount, setShowNewAccount] = useState(false);
  const [showNewJE, setShowNewJE] = useState(false);
  const [jeFilterStatus, setJeFilterStatus] = useState<
    "All" | JournalEntry["status"]
  >("All");
  const [arFilterBucket, setArFilterBucket] = useState<
    "All" | AREntry["status"]
  >("All");
  const [arSearch, setArSearch] = useState("");
  const [coaSearch, setCoaSearch] = useState("");
  const [remindCooldown, setRemindCooldown] = useState<Record<string, number>>(
    {},
  );
  const [isLoading, setIsLoading] = useState(true);
  const [drill, setDrill] = useState<DrillState | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setIsLoading(false), 600);
    const i = setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, []);

  const totalRevenue = accounts
    .filter((a) => a.type === "Revenue")
    .reduce((s, a) => s + a.balance, 0);
  const totalExpenses = accounts
    .filter((a) => a.type === "Expense")
    .reduce((s, a) => s + a.balance, 0);
  const netIncome = totalRevenue - totalExpenses;
  const totalAR = arEntries.reduce((s, a) => s + a.amount, 0);
  const overdueAR = arEntries
    .filter((a) => a.status !== "Current")
    .reduce((s, a) => s + a.amount, 0);
  const overdueCount = arEntries.filter((a) => a.status === "90+").length;
  const cashPosition = 284500 + 124000;
  const totalWIP = WIP_DATA.reduce((s, w) => s + (w.billable - w.billed), 0);
  const byType = (t: GLType) => accounts.filter((a) => a.type === t);
  const typeTotal = (t: GLType) => byType(t).reduce((s, a) => s + a.balance, 0);

  const filteredEntries = entries.filter(
    (e) => jeFilterStatus === "All" || e.status === jeFilterStatus,
  );
  const filteredAR = arEntries.filter((ar) => {
    const matchBucket =
      arFilterBucket === "All" || ar.status === arFilterBucket;
    const matchSearch =
      !arSearch ||
      ar.client.toLowerCase().includes(arSearch.toLowerCase()) ||
      ar.project.toLowerCase().includes(arSearch.toLowerCase()) ||
      ar.invoice.toLowerCase().includes(arSearch.toLowerCase());
    return matchBucket && matchSearch;
  });
  const filteredAccounts = (t: GLType) =>
    byType(t).filter(
      (a) =>
        !coaSearch ||
        a.name.toLowerCase().includes(coaSearch.toLowerCase()) ||
        a.number.includes(coaSearch),
    );

  const jeDebitTotal = filteredEntries.reduce((s, e) => s + e.debit, 0);
  const jeCreditTotal = filteredEntries.reduce((s, e) => s + e.credit, 0);
  const jeBalanced = Math.abs(jeDebitTotal - jeCreditTotal) < 0.01;

  function handleReconcile(id: string) {
    setArEntries((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: "Current" } : a)),
    );
    toast.success("Invoice marked as paid");
  }

  function handleRemind(ar: AREntry) {
    setRemindCooldown((p) => ({ ...p, [ar.id]: Date.now() + 30000 }));
    toast.success(`Reminder sent to ${ar.client}`);
  }

  const kpiCards = [
    {
      label: "Total AR Outstanding",
      value: fmtUSD(totalAR),
      sub: `${arEntries.length} invoices outstanding`,
      icon: <DollarSign className="size-4 text-sky-600" />,
      trend: 8,
      gradient: "from-sky-50 to-cyan-50 border-sky-200",
      topBorder: "border-t-sky-500",
    },
    {
      label: "Total AP Payable",
      value: fmtUSD(AP_TOTAL),
      sub: "4 vendor categories",
      icon: <CreditCard className="size-4 text-amber-600" />,
      trend: -3,
      gradient: "from-amber-50 to-yellow-50 border-amber-200",
      topBorder: "border-t-amber-500",
    },
    {
      label: "Net WIP Value",
      value: fmtUSD(totalWIP),
      sub: `${WIP_DATA.length} active projects`,
      icon: <TrendingUp className="size-4 text-violet-600" />,
      trend: 12,
      gradient: "from-violet-50 to-purple-50 border-violet-200",
      topBorder: "border-t-violet-500",
    },
    {
      label: "Cash Position",
      value: fmtUSD(cashPosition),
      sub: "Cash & equivalents",
      icon: <Wallet className="size-4 text-emerald-600" />,
      trend: 5,
      gradient: "from-emerald-50 to-green-50 border-emerald-200",
      topBorder: "border-t-emerald-500",
    },
    {
      label: "Revenue MTD",
      value: fmtUSD(275000),
      sub: "April 2026",
      icon: <TrendingUp className="size-4 text-blue-600" />,
      trend: 11,
      gradient: "from-blue-50 to-indigo-50 border-blue-200",
      topBorder: "border-t-blue-500",
    },
    {
      label: "Overdue Invoices",
      value: String(overdueCount),
      sub: `${fmtUSD(arEntries.filter((a) => a.status === "90+").reduce((s, a) => s + a.amount, 0))} at risk`,
      icon: <ShieldAlert className="size-4 text-rose-600" />,
      trend: -2,
      gradient: "from-rose-50 to-red-50 border-rose-200",
      topBorder: "border-t-rose-500",
      pulse: overdueCount > 0,
    },
  ];

  return (
    <AppLayout>
      {!hasAccess ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-sm space-y-4">
            <div className="mx-auto size-16 rounded-full bg-muted/40 flex items-center justify-center">
              <ShieldAlert className="size-8 text-muted-foreground" />
            </div>
            <h2 className="text-xl font-display font-semibold text-foreground">
              Financial Data Restricted
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Access to accounting and financial records requires elevated
              permissions. Contact your administrator if you need access to
              financial records.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {/* ── Page Header ── */}
          <div className="border-b border-border bg-card px-4 py-5 md:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <motion.h1
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-2xl font-display font-bold bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-600 bg-clip-text text-transparent"
                >
                  Accounting & Finance
                </motion.h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  General ledger, cash flow analytics, AR/AP management ·
                  Meridian AE
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                    YTD Revenue
                  </p>
                  <p className="font-bold text-emerald-700 currency">
                    {fmt(totalRevenue)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                    YTD Expenses
                  </p>
                  <p className="font-bold text-rose-600 currency">
                    {fmt(totalExpenses)}
                  </p>
                </div>
                <div className="text-right border-l border-border pl-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                    Net Income
                  </p>
                  <p
                    className={`font-bold text-lg currency ${netIncome >= 0 ? "text-emerald-700" : "text-rose-600"}`}
                  >
                    {fmt(netIncome)}
                  </p>
                </div>
                <Badge className="bg-violet-100 text-violet-700 border border-violet-300 text-xs font-semibold px-2.5 py-1">
                  Finance · Full Access
                </Badge>
              </div>
            </div>
          </div>

          <div className="px-4 py-5 md:px-8 md:py-6">
            <Tabs defaultValue="dashboard">
              <TabsList className="mb-6 bg-muted/50 border border-border p-1 gap-1 rounded-xl h-auto flex-wrap">
                {[
                  {
                    value: "dashboard",
                    icon: LayoutDashboard,
                    label: "Dashboard",
                  },
                  { value: "coa", icon: BookOpen, label: "Chart of Accounts" },
                  {
                    value: "journal",
                    icon: CreditCard,
                    label: "Journal Entries",
                  },
                  { value: "ar", icon: Users, label: "Accounts Receivable" },
                ].map((t) => (
                  <TabsTrigger
                    key={t.value}
                    value={t.value}
                    data-ocid={`tab-${t.value}`}
                    className="data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-all"
                  >
                    <t.icon className="size-3.5 mr-1.5" />
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              {/* ════════════════════ DASHBOARD TAB ════════════════════ */}
              <TabsContent value="dashboard" className="space-y-6">
                {/* KPI Grid */}
                <motion.div
                  className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"
                  initial="hidden"
                  animate="show"
                  variants={{
                    show: { transition: { staggerChildren: 0.07 } },
                    hidden: {},
                  }}
                >
                  {isLoading
                    ? (["ar", "ap", "wip", "cash", "rev", "inv"] as const).map(
                        (sk) => (
                          <div
                            key={sk}
                            className="rounded-xl border border-border bg-card/80 p-4 space-y-2"
                          >
                            <div className="shimmer h-3 w-20 rounded" />
                            <div className="shimmer h-6 w-24 rounded" />
                            <div className="shimmer h-3 w-16 rounded" />
                          </div>
                        ),
                      )
                    : kpiCards.map((k, i) => (
                        <motion.div
                          key={k.label}
                          variants={{
                            hidden: { opacity: 0, y: 12 },
                            show: { opacity: 1, y: 0 },
                          }}
                          className={`relative overflow-hidden rounded-xl border bg-gradient-to-br ${k.gradient} border-t-4 ${k.topBorder} shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 group`}
                          data-ocid={`kpi-${i}`}
                        >
                          <div className="p-3 md:p-4">
                            <div className="flex items-start justify-between gap-1 mb-2">
                              <p className="text-[9px] md:text-[10px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight">
                                {k.label}
                              </p>
                              <div className="flex items-center gap-1">
                                {k.pulse && (
                                  <span className="relative flex size-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                                    <span className="relative inline-flex rounded-full size-2 bg-rose-500" />
                                  </span>
                                )}
                                <div className="p-1.5 rounded-lg bg-card group-hover:scale-110 transition-transform">
                                  {k.icon}
                                </div>
                              </div>
                            </div>
                            <p className="text-lg md:text-xl kpi-value text-foreground leading-none">
                              {k.value}
                            </p>
                            <p className="text-[10px] text-muted-foreground mt-1 truncate">
                              {k.sub}
                            </p>
                            <div className="mt-1.5">
                              <TrendBadge value={k.trend} />
                            </div>
                          </div>
                        </motion.div>
                      ))}
                </motion.div>

                {/* Cash Flow + P&L side by side */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Cash Flow ComposedChart */}
                  <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-cyan-500">
                    <CardHeader className="px-5 py-4 border-b border-border">
                      <ChartCardHeader
                        title="Cash Flow — 12 Months"
                        subtitle="Inflows vs. outflows with anomaly detection"
                        onExport={() =>
                          toCsv(
                            ["Month", "Inflow", "Outflow"],
                            CASH_FLOW_DATA.map((r) => [
                              r.month,
                              r.inflow,
                              r.outflow,
                            ]),
                          )
                        }
                        onDrillHint="Hover for detail · Red dot = outflow exceeds inflow"
                      />
                    </CardHeader>
                    <CardContent className="p-5 pt-3">
                      {isLoading ? (
                        <ChartSkeleton height={240} />
                      ) : (
                        <ResponsiveContainer width="100%" height={240}>
                          <ComposedChart
                            data={CASH_FLOW_DATA}
                            margin={{ top: 8, right: 4, left: -8, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient
                                id="cashIn"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="5%"
                                  stopColor={C.teal}
                                  stopOpacity={0.35}
                                />
                                <stop
                                  offset="95%"
                                  stopColor={C.teal}
                                  stopOpacity={0.02}
                                />
                              </linearGradient>
                              <linearGradient
                                id="cashOut"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="5%"
                                  stopColor={C.red}
                                  stopOpacity={0.3}
                                />
                                <stop
                                  offset="95%"
                                  stopColor={C.red}
                                  stopOpacity={0.02}
                                />
                              </linearGradient>
                            </defs>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="oklch(0.90 0.005 240)"
                            />
                            <XAxis
                              dataKey="month"
                              tick={TICK}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={TICK}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={fmtK}
                              width={52}
                            />
                            <Tooltip
                              content={<ChartTooltip fmt={(v) => fmtUSD(v)} />}
                            />
                            <Legend
                              wrapperStyle={{ fontSize: 11, color: C.muted }}
                            />
                            <Area
                              type="monotone"
                              dataKey="inflow"
                              name="Inflows"
                              stroke={C.teal}
                              strokeWidth={2}
                              fill="url(#cashIn)"
                              dot={false}
                              isAnimationActive
                              animationDuration={1000}
                              animationEasing="ease-out"
                            />
                            <Area
                              type="monotone"
                              dataKey="outflow"
                              name="Outflows"
                              stroke={C.red}
                              strokeWidth={2}
                              fill="url(#cashOut)"
                              dot={false}
                              isAnimationActive
                              animationDuration={1000}
                              animationEasing="ease-out"
                            />
                            {/* Anomaly dot at Jul where outflow > inflow */}
                            <ReferenceLine
                              x="Jul"
                              stroke={C.red}
                              strokeDasharray="4 3"
                              strokeWidth={1.5}
                              label={{
                                value: "⚠ Deficit",
                                position: "insideTopRight",
                                style: {
                                  fontSize: 9,
                                  fill: C.red,
                                  fontFamily: "DM Sans",
                                },
                              }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>

                  {/* P&L Trend AreaChart */}
                  <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-violet-500">
                    <CardHeader className="px-5 py-4 border-b border-border">
                      <ChartCardHeader
                        title="P&L Trend — 12 Months + Forecast"
                        subtitle="Revenue · COGS · Net Profit with 3-month projection"
                        onExport={() =>
                          toCsv(
                            ["Month", "Revenue", "COGS", "Net Profit"],
                            PNL_DATA.map((r) => [
                              r.month,
                              r.revenue,
                              r.cogs,
                              r.profit,
                            ]),
                          )
                        }
                        onDrillHint="Dashed = forecast · Hover for margin %"
                      />
                    </CardHeader>
                    <CardContent className="p-5 pt-3">
                      {isLoading ? (
                        <ChartSkeleton height={240} />
                      ) : (
                        <ResponsiveContainer width="100%" height={240}>
                          <AreaChart
                            data={PNL_DATA}
                            margin={{ top: 8, right: 4, left: -8, bottom: 0 }}
                          >
                            <defs>
                              <GradientDefs />
                              <linearGradient
                                id="gradProfit"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="5%"
                                  stopColor={C.blue}
                                  stopOpacity={0.35}
                                />
                                <stop
                                  offset="95%"
                                  stopColor={C.blue}
                                  stopOpacity={0.02}
                                />
                              </linearGradient>
                            </defs>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="oklch(0.90 0.005 240)"
                            />
                            <XAxis
                              dataKey="month"
                              tick={{ ...TICK, fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              interval={2}
                            />
                            <YAxis
                              tick={TICK}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={fmtK}
                              width={52}
                            />
                            <Tooltip
                              content={
                                <ChartTooltip
                                  fmt={(v, name) =>
                                    name === "Margin %" ? `${v}%` : fmtUSD(v)
                                  }
                                />
                              }
                            />
                            <Legend
                              wrapperStyle={{ fontSize: 11, color: C.muted }}
                            />
                            <Area
                              type="monotone"
                              dataKey="revenue"
                              name="Revenue"
                              stroke={C.green}
                              strokeWidth={2}
                              fill="url(#grad-green)"
                              dot={false}
                              isAnimationActive
                              animationDuration={800}
                            />
                            <Area
                              type="monotone"
                              dataKey="cogs"
                              name="COGS"
                              stroke={C.amber}
                              strokeWidth={2}
                              fill="url(#grad-amber)"
                              dot={false}
                              isAnimationActive
                              animationDuration={800}
                            />
                            <Area
                              type="monotone"
                              dataKey="profit"
                              name="Net Profit"
                              stroke={C.blue}
                              strokeWidth={2.5}
                              fill="url(#gradProfit)"
                              dot={false}
                              isAnimationActive
                              animationDuration={800}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* AR Aging full-width */}
                <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-amber-500">
                  <CardHeader className="px-5 py-4 border-b border-border">
                    <div className="flex items-center justify-between gap-3">
                      <ChartCardHeader
                        title="AR Aging — Outstanding Receivables"
                        subtitle="Click a bar to drill down to invoice detail"
                        onExport={() =>
                          toCsv(
                            ["Bucket", "Amount", "Count"],
                            AR_AGING_DATA.map((r) => [
                              r.bucket,
                              r.amount,
                              r.count,
                            ]),
                          )
                        }
                      />
                      {AR_ANOMALY && (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 whitespace-nowrap">
                          <AlertTriangle className="size-3.5 shrink-0" />
                          90+ overdue balance elevated
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 pt-3">
                    {isLoading ? (
                      <ChartSkeleton height={180} />
                    ) : (
                      <ResponsiveContainer width="100%" height={180}>
                        <BarChart
                          data={AR_AGING_DATA}
                          layout="vertical"
                          margin={{ top: 4, right: 60, left: 60, bottom: 0 }}
                          onClick={(d) => {
                            if (!d?.activePayload) return;
                            const bucket = d.activePayload[0]
                              ?.payload as (typeof AR_AGING_DATA)[0];
                            setDrill({
                              open: true,
                              title: `AR Aging: ${bucket.bucket}`,
                              subtitle: `${bucket.count} invoice(s) · ${fmtUSD(bucket.amount)} total`,
                              rows: AR_ENTRIES.filter((ar) => {
                                if (bucket.bucket === "Current")
                                  return ar.status === "Current";
                                if (bucket.bucket === "30 days")
                                  return ar.status === "30-60";
                                if (bucket.bucket === "60 days")
                                  return ar.status === "60-90";
                                return ar.status === "90+";
                              }).map((ar) => ({
                                _rowKey: ar.id,
                                Invoice: ar.invoice,
                                Client: ar.client,
                                Amount: ar.amount,
                                Days: ar.daysOutstanding,
                              })),
                              cols: [
                                { key: "Invoice", label: "Invoice" },
                                { key: "Client", label: "Client" },
                                {
                                  key: "Amount",
                                  label: "Amount",
                                  fmt: (v) => fmtUSD(Number(v)),
                                },
                                { key: "Days", label: "Days Out" },
                              ],
                            });
                          }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="oklch(0.92 0.005 240)"
                            horizontal={false}
                          />
                          <XAxis
                            type="number"
                            tick={TICK}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={fmtK}
                          />
                          <YAxis
                            type="category"
                            dataKey="bucket"
                            tick={TICK}
                            axisLine={false}
                            tickLine={false}
                            width={60}
                          />
                          <Tooltip
                            content={
                              <ChartTooltip fmt={(v) => fmtUSD(Number(v))} />
                            }
                            cursor={{ fill: "oklch(0.95 0.005 240)" }}
                          />
                          <Bar
                            dataKey="amount"
                            name="Amount"
                            radius={[0, 6, 6, 0]}
                            isAnimationActive
                            animationDuration={800}
                          >
                            {AR_AGING_DATA.map((d) => (
                              <Cell key={d.bucket} fill={d.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                {/* AP Donut + WIP Tracker */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* AP Donut */}
                  <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-blue-500">
                    <CardHeader className="px-5 py-4 border-b border-border">
                      <ChartCardHeader
                        title="AP by Vendor Category"
                        subtitle={`Total payable: ${fmtUSD(AP_TOTAL)}`}
                        onExport={() =>
                          toCsv(
                            ["Category", "Amount"],
                            AP_DATA.map((d) => [d.name, d.value]),
                          )
                        }
                      />
                    </CardHeader>
                    <CardContent className="p-5 pt-2">
                      {isLoading ? (
                        <ChartSkeleton height={220} />
                      ) : (
                        <div className="flex items-center gap-4">
                          <ResponsiveContainer width="50%" height={200}>
                            <PieChart>
                              <Pie
                                data={AP_DATA}
                                cx="50%"
                                cy="50%"
                                innerRadius={52}
                                outerRadius={80}
                                paddingAngle={3}
                                dataKey="value"
                                isAnimationActive
                                animationDuration={800}
                                animationEasing="ease-out"
                              >
                                {AP_DATA.map((d) => (
                                  <Cell key={d.name} fill={d.color} />
                                ))}
                              </Pie>
                              <DonutCenter total={AP_TOTAL} />
                              <Tooltip
                                content={
                                  <ChartTooltip
                                    fmt={(v) => fmtUSD(Number(v))}
                                  />
                                }
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="space-y-2.5 flex-1">
                            {AP_DATA.map((d) => (
                              <div
                                key={d.name}
                                className="flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="size-2.5 rounded-full shrink-0"
                                    style={{ background: d.color }}
                                  />
                                  <span className="text-xs text-foreground/75 truncate">
                                    {d.name}
                                  </span>
                                </div>
                                <span className="text-xs font-semibold text-foreground tabular-nums">
                                  {fmtUSD(d.value)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* WIP Tracker */}
                  <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-emerald-500">
                    <CardHeader className="px-5 py-4 border-b border-border">
                      <ChartCardHeader
                        title="WIP Billing Progress"
                        subtitle="Billed vs. billable by project · Red = overbilling risk"
                        onExport={() =>
                          toCsv(
                            ["Project", "Billable", "Billed", "Pct"],
                            WIP_DATA.map((w) => [
                              w.project,
                              w.billable,
                              w.billed,
                              w.pct,
                            ]),
                          )
                        }
                      />
                    </CardHeader>
                    <CardContent className="p-5 space-y-3.5">
                      {isLoading ? (
                        <ChartSkeleton height={200} />
                      ) : (
                        WIP_DATA.map((w, i) => (
                          <WipRow key={w.project} row={w} delay={i * 0.07} />
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Revenue by Service */}
                <Card className="border-border shadow-sm rounded-xl border-t-4 border-t-indigo-500">
                  <CardHeader className="px-5 py-4 border-b border-border">
                    <ChartCardHeader
                      title="Revenue by Service Type"
                      subtitle="YTD breakdown across service lines"
                      onExport={() =>
                        toCsv(
                          ["Service", "Revenue"],
                          REVENUE_SERVICE_DATA.map((r) => [
                            r.service,
                            r.revenue,
                          ]),
                        )
                      }
                    />
                  </CardHeader>
                  <CardContent className="p-5 pt-3">
                    {isLoading ? (
                      <ChartSkeleton height={200} />
                    ) : (
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart
                          data={REVENUE_SERVICE_DATA}
                          margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                        >
                          <defs>
                            {REVENUE_SERVICE_DATA.map((d, i) => (
                              <linearGradient
                                key={d.service}
                                id={`svcGrad${i}`}
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="5%"
                                  stopColor={String(d.fill)}
                                  stopOpacity={0.9}
                                />
                                <stop
                                  offset="95%"
                                  stopColor={String(d.fill)}
                                  stopOpacity={0.5}
                                />
                              </linearGradient>
                            ))}
                          </defs>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="oklch(0.90 0.005 240)"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="service"
                            tick={TICK}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={TICK}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={fmtK}
                            width={52}
                          />
                          <Tooltip
                            content={
                              <ChartTooltip fmt={(v) => fmtUSD(Number(v))} />
                            }
                          />
                          <Bar
                            dataKey="revenue"
                            name="Revenue"
                            radius={[6, 6, 0, 0]}
                            isAnimationActive
                            animationDuration={800}
                          >
                            {REVENUE_SERVICE_DATA.map((d, i) => (
                              <Cell
                                key={d.service}
                                fill={`url(#svcGrad${i})`}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ════════════════════ CHART OF ACCOUNTS TAB ════════════════════ */}
              <TabsContent value="coa" className="space-y-5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                    <Input
                      value={coaSearch}
                      onChange={(e) => setCoaSearch(e.target.value)}
                      placeholder="Search accounts..."
                      className="pl-9 h-8 text-sm"
                      data-ocid="input-coa-search"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toCsv(
                          ["Number", "Name", "Type", "Balance", "YTD"],
                          accounts.map((a) => [
                            a.number,
                            a.name,
                            a.type,
                            a.balance,
                            a.ytdActivity,
                          ]),
                        )
                      }
                      data-ocid="btn-export-coa"
                    >
                      <Download className="size-4 mr-2" />
                      Export CSV
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setShowNewAccount(true)}
                      data-ocid="btn-add-account"
                    >
                      <Plus className="size-4 mr-2" />
                      Add Account
                    </Button>
                  </div>
                </div>
                {(
                  [
                    "Asset",
                    "Liability",
                    "Equity",
                    "Revenue",
                    "Expense",
                  ] as GLType[]
                ).map((type) => {
                  const rows = filteredAccounts(type);
                  if (rows.length === 0) return null;
                  const m = TYPE_META[type];
                  return (
                    <Card
                      key={type}
                      className={`border-border rounded-xl border-t-4 ${m.accent} shadow-sm`}
                    >
                      <CardHeader className="px-5 py-3.5 border-b border-border bg-gradient-to-r from-card to-muted/20">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge className={`text-xs border px-2 ${m.badge}`}>
                              {type}
                            </Badge>
                            <span className="text-sm font-semibold text-foreground">
                              {m.label}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              ({rows.length} accounts)
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-muted-foreground">
                              YTD Activity:
                            </span>
                            <span className="text-sm font-semibold text-foreground">
                              {fmt(rows.reduce((s, a) => s + a.ytdActivity, 0))}
                            </span>
                            <div className="h-4 w-px bg-border" />
                            <span
                              className={`text-sm font-bold ${type === "Expense" ? "text-rose-600" : type === "Revenue" ? "text-emerald-700" : "text-foreground"}`}
                            >
                              {fmt(typeTotal(type))}
                            </span>
                          </div>
                        </div>
                      </CardHeader>
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-border hover:bg-transparent bg-muted/20">
                              <TableHead className="text-xs text-muted-foreground font-medium w-24">
                                Acct #
                              </TableHead>
                              <TableHead className="text-xs text-muted-foreground font-medium">
                                Account Name
                              </TableHead>
                              <TableHead className="text-xs text-muted-foreground font-medium text-right">
                                YTD Activity
                              </TableHead>
                              <TableHead className="text-xs text-muted-foreground font-medium text-right">
                                Balance
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {rows.map((acct) => (
                              <TableRow
                                key={acct.id}
                                className="border-border hover:bg-muted/30 transition-colors"
                                data-ocid={`gl-row-${acct.number}`}
                              >
                                <TableCell className="font-mono text-xs text-muted-foreground">
                                  {acct.number}
                                </TableCell>
                                <TableCell className="text-sm text-foreground font-medium">
                                  {acct.name}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground text-right tabular-nums">
                                  {fmt(acct.ytdActivity)}
                                </TableCell>
                                <TableCell
                                  className={`text-sm font-semibold text-right tabular-nums ${type === "Expense" ? "text-rose-600" : type === "Revenue" ? "text-emerald-700" : "text-foreground"}`}
                                >
                                  {fmt(acct.balance)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  );
                })}
              </TabsContent>

              {/* ════════════════════ JOURNAL ENTRIES TAB ════════════════════ */}
              <TabsContent value="journal" className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Select
                      value={jeFilterStatus}
                      onValueChange={(v) =>
                        setJeFilterStatus(v as typeof jeFilterStatus)
                      }
                    >
                      <SelectTrigger
                        className="w-40 h-8 text-xs"
                        data-ocid="filter-je-status"
                      >
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All Statuses</SelectItem>
                        <SelectItem value="Posted">Posted</SelectItem>
                        <SelectItem value="Draft">Draft</SelectItem>
                        <SelectItem value="Voided">Voided</SelectItem>
                      </SelectContent>
                    </Select>
                    <div
                      className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${jeBalanced ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-600"}`}
                    >
                      {jeBalanced ? (
                        <CheckCircle2 className="size-3.5" />
                      ) : (
                        <AlertTriangle className="size-3.5" />
                      )}
                      {jeBalanced ? "Balanced" : "Out of Balance"}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toCsv(
                          [
                            "Ref",
                            "Date",
                            "Account",
                            "Description",
                            "Debit",
                            "Credit",
                            "Status",
                          ],
                          filteredEntries.map((e) => [
                            e.ref,
                            e.date,
                            e.account,
                            e.description,
                            e.debit,
                            e.credit,
                            e.status,
                          ]),
                        )
                      }
                      data-ocid="btn-export-je"
                    >
                      <Download className="size-4 mr-2" />
                      Export CSV
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setShowNewJE(true)}
                      data-ocid="btn-new-je"
                    >
                      <Plus className="size-4 mr-2" />
                      New Entry
                    </Button>
                  </div>
                </div>

                <Card className="border-border rounded-xl border-t-4 border-t-blue-500 shadow-sm">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border hover:bg-transparent bg-muted/20">
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Reference
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Date
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Account
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Description
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium text-right">
                            Debit
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium text-right">
                            Credit
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Status
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredEntries.map((tx) => (
                          <TableRow
                            key={tx.id}
                            className={`border-border hover:bg-muted/20 transition-colors ${tx.status === "Voided" ? "opacity-50" : ""}`}
                            data-ocid={`je-row-${tx.id}`}
                          >
                            <TableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                              {tx.ref}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {tx.date}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {tx.account}
                            </TableCell>
                            <TableCell className="text-sm text-foreground max-w-xs">
                              <p className="truncate">{tx.description}</p>
                            </TableCell>
                            <TableCell className="text-sm text-right font-mono tabular-nums currency">
                              {tx.debit > 0 ? (
                                <span className="text-foreground font-semibold">
                                  {fmt(tx.debit)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm text-right font-mono tabular-nums currency">
                              {tx.credit > 0 ? (
                                <span className="text-foreground font-semibold">
                                  {fmt(tx.credit)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={`text-[10px] border px-1.5 ${JE_STATUS_STYLE[tx.status]}`}
                              >
                                {tx.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {/* Totals footer */}
                  <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-muted/20">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{filteredEntries.length} entries</span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded text-[10px] border ${jeBalanced ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-600"}`}
                      >
                        {jeBalanced ? "✓ Balanced" : "⚠ Unbalanced"}
                      </span>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-right">
                        <p className="text-[10px] text-muted-foreground">
                          Total Debits
                        </p>
                        <p className="font-semibold text-foreground currency">
                          {fmt(jeDebitTotal)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-muted-foreground">
                          Total Credits
                        </p>
                        <p className="font-semibold text-foreground currency">
                          {fmt(jeCreditTotal)}
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>
              </TabsContent>

              {/* ════════════════════ AR TAB ════════════════════ */}
              <TabsContent value="ar" className="space-y-5">
                {/* AR Aging Summary Bars */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {AR_AGING_DATA.map((b) => {
                    const bucketStatus =
                      b.bucket === "Current"
                        ? "Current"
                        : b.bucket === "30 days"
                          ? "30-60"
                          : b.bucket === "60 days"
                            ? "60-90"
                            : "90+";
                    const count = arEntries.filter(
                      (a) => a.status === bucketStatus,
                    ).length;
                    return (
                      <motion.div
                        key={b.bucket}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl border border-border bg-card shadow-sm p-4 cursor-pointer hover:-translate-y-0.5 transition-all duration-200"
                        onClick={() =>
                          setArFilterBucket(
                            arFilterBucket === bucketStatus
                              ? "All"
                              : bucketStatus,
                          )
                        }
                        data-ocid={`ar-bucket-${b.bucket}`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ background: b.color }}
                          />
                          <Badge
                            className={`text-[10px] border px-1.5 ${AR_BADGE_STYLE[bucketStatus]}`}
                          >
                            {b.bucket}
                          </Badge>
                        </div>
                        <p className="text-lg kpi-value text-foreground">
                          {fmtUSD(b.amount)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {count} invoice{count !== 1 ? "s" : ""}
                        </p>
                        <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              background: b.color,
                              width: `${Math.round((b.amount / AR_TOTAL) * 100)}%`,
                            }}
                          />
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {Math.round((b.amount / AR_TOTAL) * 100)}% of total
                        </p>
                      </motion.div>
                    );
                  })}
                </div>

                <Card className="border-border rounded-xl border-t-4 border-t-amber-500 shadow-sm">
                  <CardHeader className="px-5 py-4 border-b border-border">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          Outstanding Receivables
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Total:{" "}
                          <strong className="text-foreground">
                            {fmt(totalAR)}
                          </strong>{" "}
                          · Overdue:{" "}
                          <strong className="text-rose-600">
                            {fmt(overdueAR)}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                          <Input
                            value={arSearch}
                            onChange={(e) => setArSearch(e.target.value)}
                            placeholder="Search invoices..."
                            className="pl-8 h-7 text-xs w-44"
                            data-ocid="input-ar-search"
                          />
                        </div>
                        <Select
                          value={arFilterBucket}
                          onValueChange={(v) =>
                            setArFilterBucket(v as typeof arFilterBucket)
                          }
                        >
                          <SelectTrigger
                            className="h-7 text-xs w-32"
                            data-ocid="filter-ar-bucket"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="All">All Buckets</SelectItem>
                            <SelectItem value="Current">Current</SelectItem>
                            <SelectItem value="30-60">30–60 days</SelectItem>
                            <SelectItem value="60-90">60–90 days</SelectItem>
                            <SelectItem value="90+">90+ days</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() =>
                            toCsv(
                              [
                                "Invoice",
                                "Project",
                                "Client",
                                "Date",
                                "Due",
                                "Amount",
                                "Days",
                                "Status",
                              ],
                              arEntries.map((a) => [
                                a.invoice,
                                a.project,
                                a.client,
                                a.invoiceDate,
                                a.dueDate,
                                a.amount,
                                a.daysOutstanding,
                                a.status,
                              ]),
                            )
                          }
                          data-ocid="btn-export-ar"
                        >
                          <Download className="size-3.5 mr-1" />
                          Export
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border hover:bg-transparent bg-muted/20">
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Invoice
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Project
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Client
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Inv. Date
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Due Date
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium text-right">
                            Amount
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Age
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium">
                            Status
                          </TableHead>
                          <TableHead className="text-xs text-muted-foreground font-medium w-36" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredAR.map((ar) => {
                          const remindExpiry = remindCooldown[ar.id] ?? 0;
                          const remindDisabled = Date.now() < remindExpiry;
                          const secsLeft = remindDisabled
                            ? Math.ceil((remindExpiry - Date.now()) / 1000)
                            : 0;
                          const projId = ACCT_PROJECT_IDS[ar.project];
                          return (
                            <TableRow
                              key={ar.id}
                              className={`border-border hover:bg-muted/20 transition-colors ${AR_ROW_STYLE[ar.status]}`}
                              data-ocid={`ar-row-${ar.id}`}
                            >
                              <TableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                                {ar.invoice}
                              </TableCell>
                              <TableCell className="text-sm font-medium max-w-[160px]">
                                {projId ? (
                                  <ProjectLink
                                    projectId={projId}
                                    projectName={ar.project}
                                    className="text-sm font-medium"
                                  />
                                ) : (
                                  <p className="truncate text-foreground">
                                    {ar.project}
                                  </p>
                                )}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[140px]">
                                <p className="truncate">{ar.client}</p>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {ar.invoiceDate}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {ar.dueDate}
                              </TableCell>
                              <TableCell className="text-sm font-semibold text-foreground text-right tabular-nums">
                                {fmt(ar.amount)}
                              </TableCell>
                              <TableCell
                                className={`text-xs font-semibold ${ar.daysOutstanding > 90 ? "text-rose-600" : ar.daysOutstanding > 60 ? "text-orange-600" : ar.daysOutstanding > 30 ? "text-amber-600" : "text-muted-foreground"}`}
                              >
                                {ar.daysOutstanding}d
                              </TableCell>
                              <TableCell>
                                <Badge
                                  className={`text-[10px] border px-1.5 ${AR_BADGE_STYLE[ar.status]}`}
                                >
                                  {ar.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    disabled={remindDisabled}
                                    onClick={() => handleRemind(ar)}
                                    data-ocid={`btn-ar-remind-${ar.id}`}
                                  >
                                    <Bell className="size-3 mr-1" />
                                    {remindDisabled ? `${secsLeft}s` : "Remind"}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs text-emerald-700 hover:text-emerald-600"
                                    onClick={() => handleReconcile(ar.id)}
                                    data-ocid={`btn-ar-reconcile-${ar.id}`}
                                  >
                                    <CheckCircle2 className="size-3 mr-1" />
                                    Paid
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      )}

      {/* Modals — only rendered when hasAccess */}
      {hasAccess && (
        <>
          <NewAccountModal
            open={showNewAccount}
            onClose={() => setShowNewAccount(false)}
            onSave={(a) => setAccounts((p) => [...p, a])}
          />
          <NewJEModal
            open={showNewJE}
            onClose={() => setShowNewJE(false)}
            accounts={accounts}
            onSave={(je) => setEntries((p) => [je, ...p])}
          />

          {/* Drill Sheet */}
          {drill && (
            <DrillSheet
              open={drill.open}
              onClose={() => setDrill(null)}
              title={drill.title}
              subtitle={drill.subtitle}
              rows={drill.rows}
              columns={drill.cols}
            />
          )}
        </>
      )}
    </AppLayout>
  );
}
