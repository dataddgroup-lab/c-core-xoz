import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  Monitor,
  Shield,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

type RoleName =
  | "Admin"
  | "Principal"
  | "ProjectManager"
  | "HR"
  | "Finance"
  | "Staff";

interface InputField {
  field: string;
  type: string;
  required: boolean;
  options: string;
  notes: string;
}

interface WorkflowStep {
  number: number;
  title: string;
  detail?: string;
}

interface CaraConversation {
  speaker: "cara" | "user";
  message: string;
  isPill?: boolean;
}

interface ApprovalNode {
  label: string;
  color: string;
}

interface StatusStep {
  label: string;
  color: string;
}

interface WorkflowDef {
  id: string;
  title: string;
  roles: RoleName[];
  steps: WorkflowStep[];
  caraPath?: WorkflowStep[];
  caraConversation?: CaraConversation[];
  inputs?: InputField[];
  backendFn?: string;
  approvalChain?: ApprovalNode[];
  statusFlow?: StatusStep[];
  adminNote?: string;
  permissionNote?: string;
}

interface ModuleDef {
  id: string;
  name: string;
  icon: string;
  gradient: string;
  accent: string;
  overview: string;
  caraGuided: boolean;
  workflows: WorkflowDef[];
}

// ── Role badge color map ───────────────────────────────────────────────────────

const ROLE_COLORS: Record<RoleName, string> = {
  Admin: "bg-purple-950 text-purple-300 border border-purple-700",
  Principal: "bg-indigo-950 text-indigo-300 border border-indigo-700",
  ProjectManager: "bg-blue-950 text-blue-300 border border-blue-700",
  HR: "bg-emerald-950 text-emerald-300 border border-emerald-700",
  Finance: "bg-amber-950 text-amber-300 border border-amber-700",
  Staff: "bg-slate-800 text-slate-300 border border-slate-600",
};

// ── Sub-components ─────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: RoleName }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium tracking-wide ${ROLE_COLORS[role]}`}
    >
      {role === "ProjectManager" ? "Project Manager" : role}
    </span>
  );
}

function StatusFlow({ steps }: { steps: StatusStep[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1 mt-3">
      {steps.map((s, i) => (
        <span key={s.label} className="flex items-center gap-1">
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${s.color}`}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && (
            <ArrowRight className="w-3 h-3 text-slate-600" />
          )}
        </span>
      ))}
    </div>
  );
}

function ApprovalFlow({ nodes }: { nodes: ApprovalNode[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mt-3 p-3 rounded-lg bg-slate-900 border border-slate-800">
      <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider mr-1">
        Approval Chain:
      </span>
      {nodes.map((n, i) => (
        <span key={n.label} className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${n.color}`}
          >
            {n.label}
          </span>
          {i < nodes.length - 1 && (
            <span className="flex items-center gap-1">
              <div className="w-4 h-px bg-slate-600" />
              <ArrowRight className="w-3 h-3 text-slate-500" />
              <div className="w-4 h-px bg-slate-600" />
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

function InputTable({ inputs }: { inputs: InputField[] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-900 border-b border-slate-800">
            {["Field", "Type", "Required", "Options / Validation", "Notes"].map(
              (h) => (
                <th
                  key={h}
                  className="text-left px-4 py-2.5 text-slate-400 font-semibold text-xs uppercase tracking-wider"
                >
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {inputs.map((row) => (
            <tr
              key={row.field}
              className="hover:bg-slate-900/50 transition-colors"
            >
              <td className="px-4 py-2.5 font-mono text-cyan-400 text-xs font-semibold">
                {row.field}
              </td>
              <td className="px-4 py-2.5 text-slate-400 text-xs">{row.type}</td>
              <td className="px-4 py-2.5">
                {row.required ? (
                  <span className="flex items-center gap-1 text-emerald-400 text-xs">
                    <CheckCircle2 className="w-3 h-3" />
                    Yes
                  </span>
                ) : (
                  <span className="text-slate-500 text-xs">Optional</span>
                )}
              </td>
              <td className="px-4 py-2.5 text-slate-300 text-xs">
                {row.options}
              </td>
              <td className="px-4 py-2.5 text-slate-400 text-xs">
                {row.notes}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WorkflowSteps({
  steps,
  label,
  icon,
}: { steps: WorkflowStep[]; label: string; icon: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
      </div>
      <ol className="space-y-0">
        {steps.map((step, idx) => (
          <li key={step.number} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div className="w-7 h-7 rounded-full bg-cyan-600/20 border-2 border-cyan-600 text-cyan-400 text-xs font-bold flex items-center justify-center flex-shrink-0 z-10">
                {step.number}
              </div>
              {idx < steps.length - 1 && (
                <div className="w-px flex-1 bg-slate-700/60 mt-1 mb-1 min-h-[18px]" />
              )}
            </div>
            <div className="pb-3 min-w-0 flex-1">
              <p className="text-slate-200 font-medium text-sm leading-snug pt-1">
                {step.title}
              </p>
              {step.detail && (
                <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                  {step.detail}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function CaraConversationBox({
  conversation,
}: { conversation: CaraConversation[] }) {
  return (
    <div className="mt-4 rounded-xl border border-cyan-900/40 bg-slate-900/80 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-cyan-950/60 border-b border-cyan-900/40">
        <Bot className="w-3.5 h-3.5 text-cyan-400" />
        <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">
          CARA Conversation Example
        </span>
      </div>
      <div className="p-4 space-y-3">
        {conversation.map((line, i) => {
          const isUser = line.speaker === "user";
          const lineKey = `${line.speaker}-${i}-${line.message.slice(0, 10)}`;
          return (
            <div
              key={lineKey}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              {!isUser && (
                <div className="w-5 h-5 rounded-full bg-cyan-600/20 border border-cyan-600/40 flex items-center justify-center flex-shrink-0 mt-0.5 mr-2">
                  <Bot className="w-3 h-3 text-cyan-400" />
                </div>
              )}
              {line.isPill ? (
                <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold bg-cyan-600/20 text-cyan-300 border border-cyan-600/40 cursor-default">
                  {line.message}
                </span>
              ) : (
                <div
                  className={`max-w-xs rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    isUser
                      ? "bg-slate-700 text-slate-200 rounded-br-sm"
                      : "bg-slate-800 text-slate-300 rounded-bl-sm"
                  }`}
                >
                  {line.message}
                </div>
              )}
              {isUser && (
                <div className="w-5 h-5 rounded-full bg-slate-600 flex items-center justify-center flex-shrink-0 mt-0.5 ml-2">
                  <span className="text-[9px] text-slate-300 font-bold">U</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorkflowCard({ wf }: { wf: WorkflowDef }) {
  const [open, setOpen] = useState(false);
  const hasCaraPath = !!(wf.caraConversation || wf.caraPath);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-slate-800/50 transition-colors"
        data-ocid={`workflow.${wf.id}.toggle`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Zap className="w-4 h-4 text-cyan-500 flex-shrink-0" />
          <span className="font-semibold text-slate-100 text-sm truncate">
            {wf.title}
          </span>
          {hasCaraPath && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-900/40 text-cyan-400 border border-cyan-800/40 flex-shrink-0">
              <Bot className="w-2.5 h-2.5" />
              CARA
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 ml-4">
          <div className="hidden sm:flex flex-wrap gap-1.5 justify-end">
            {wf.roles.map((r) => (
              <RoleBadge key={r} role={r} />
            ))}
          </div>
          {open ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 border-t border-slate-800">
          {/* Mobile role badges */}
          <div className="flex flex-wrap gap-1.5 mt-4 sm:hidden">
            {wf.roles.map((r) => (
              <RoleBadge key={r} role={r} />
            ))}
          </div>

          {wf.statusFlow && (
            <div className="mt-4">
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">
                Status Flow
              </p>
              <StatusFlow steps={wf.statusFlow} />
            </div>
          )}

          {wf.approvalChain && <ApprovalFlow nodes={wf.approvalChain} />}

          {wf.adminNote && (
            <div className="mt-4 flex gap-2 p-3 rounded-lg bg-purple-950/30 border border-purple-800/40">
              <Shield className="w-3.5 h-3.5 text-purple-400 flex-shrink-0 mt-0.5" />
              <div>
                <span className="text-purple-400 text-xs font-semibold uppercase tracking-wider block mb-0.5">
                  Admin Note
                </span>
                <span className="text-purple-300 text-xs">{wf.adminNote}</span>
              </div>
            </div>
          )}

          {wf.permissionNote && (
            <div className="mt-4 flex gap-2 p-3 rounded-lg bg-amber-950/30 border border-amber-800/40">
              <Shield className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <span className="text-amber-400 text-xs font-semibold uppercase tracking-wider block mb-0.5">
                  Permission Rules
                </span>
                <span className="text-amber-300 text-xs">
                  {wf.permissionNote}
                </span>
              </div>
            </div>
          )}

          {/* Two-column layout: Traditional vs CARA paths */}
          {wf.caraPath ? (
            <div className="mt-5 grid md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800">
                <WorkflowSteps
                  steps={wf.steps}
                  label="Traditional UI Path"
                  icon={<Monitor className="w-3.5 h-3.5 text-slate-400" />}
                />
              </div>
              <div className="p-4 rounded-lg bg-cyan-950/20 border border-cyan-900/30">
                <WorkflowSteps
                  steps={wf.caraPath}
                  label="CARA Guided Path"
                  icon={<Bot className="w-3.5 h-3.5 text-cyan-400" />}
                />
              </div>
            </div>
          ) : (
            <div className="mt-5">
              <WorkflowSteps
                steps={wf.steps}
                label="Steps"
                icon={<CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />}
              />
            </div>
          )}

          {wf.caraConversation && (
            <CaraConversationBox conversation={wf.caraConversation} />
          )}

          {wf.inputs && (
            <div className="mt-4">
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">
                Input Fields
              </p>
              <InputTable inputs={wf.inputs} />
            </div>
          )}

          {wf.backendFn && (
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-slate-600 font-semibold uppercase tracking-wider">
                Backend:
              </span>
              <code className="text-xs font-mono text-cyan-500/80 bg-slate-950 px-2 py-0.5 rounded">
                {wf.backendFn}
              </code>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Module data ────────────────────────────────────────────────────────────────

const MODULES: ModuleDef[] = [
  // ── 1. Dashboard ─────────────────────────────────────────────────────────────
  {
    id: "dashboard",
    name: "Dashboard",
    icon: "⬡",
    gradient: "from-slate-800 to-slate-700",
    accent: "border-slate-600",
    overview:
      "Central hub showing firm-wide KPIs, pending actions, and real-time alerts. Role-scoped so each user sees exactly what they need. CARA opens here with a personalized daily briefing.",
    caraGuided: true,
    workflows: [
      {
        id: "dashboard-view",
        title: "View Role-Based Dashboard",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        steps: [
          {
            number: 1,
            title: "Navigate to Dashboard from sidebar, or open CARA",
          },
          {
            number: 2,
            title: "View KPI cards",
            detail:
              "Active Projects count, Team Utilization %, Pending Approvals count, Budget Health. Each role sees different cards.",
          },
          {
            number: 3,
            title: 'Review the "Needs Attention" panel',
            detail:
              "Role-scoped items: Staff sees missing time entries. PM sees pending approvals. Principal sees project risks. Finance sees expense backlog.",
          },
          {
            number: 4,
            title: "Click any KPI card to drill into that module",
            detail:
              "Admin/Principal: firm-wide view. PM: my projects and team. Staff: my hours, expenses, PTO. Finance: revenue pipeline and expense queue.",
          },
          {
            number: 5,
            title: "Review CARA proactive briefing",
            detail:
              "CARA opens with the single most important item for your role right now, drawn from live canister data. Not a generic greeting.",
          },
        ],
        caraConversation: [
          {
            speaker: "cara",
            message:
              "Good morning. Project Alpha is 12% over budget and you have 3 approvals waiting. Start there?",
          },
          { speaker: "user", message: "Walk me through the approvals" },
          {
            speaker: "cara",
            message:
              "Let's go through them. First up (1 of 3): Sofia Alvarez requested PTO — Apr 28 to May 2. She is assigned to Harbor District Sprint 3. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          { speaker: "cara", message: "Approved. Next up (2 of 3)..." },
        ],
      },
    ],
  },

  // ── 2. Time Tracking ─────────────────────────────────────────────────────────
  {
    id: "time-tracking",
    name: "Time Tracking",
    icon: "◷",
    gradient: "from-cyan-900 to-cyan-800",
    accent: "border-cyan-700",
    overview:
      "Log billable and non-billable hours against projects and activity types. Supports decimal hours (1.5 = 1h 30m). All entries write to the real backend canister.",
    caraGuided: true,
    workflows: [
      {
        id: "log-time",
        title: "Log Time Entry",
        roles: ["Staff", "ProjectManager", "Admin", "Principal"],
        backendFn: "submitAndSyncTimeEntry(entry, firmId)",
        statusFlow: [
          { label: "Logged", color: "bg-emerald-900 text-emerald-300" },
          { label: "Reviewed", color: "bg-blue-900 text-blue-300" },
          { label: "Invoiced", color: "bg-amber-900 text-amber-300" },
        ],
        steps: [
          { number: 1, title: "Navigate to Time Entry page from sidebar" },
          { number: 2, title: "Click + New Entry" },
          {
            number: 3,
            title: "Select Project from dropdown",
            detail:
              "Only active assigned projects shown. Admins and Principals see all projects.",
          },
          {
            number: 4,
            title: "Select Activity Type",
            detail:
              "Design, Engineering, Review, Meeting, Administrative, or Other.",
          },
          {
            number: 5,
            title: "Enter Hours",
            detail: "Decimal format. 0.5 minimum, 24 maximum. 1.5 = 1h 30m.",
          },
          { number: 6, title: "Enter Date (defaults to today)" },
          {
            number: 7,
            title: "Enter Notes — REQUIRED, minimum 5 characters",
            detail:
              "Describe specifically what was done. This field is enforced and cannot be skipped.",
          },
          {
            number: 8,
            title: "Click Save Entry",
            detail:
              "Writes to canister. Success only shows after canister confirms. Entry appears on time sheet immediately.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Log Time pill" },
          {
            number: 2,
            title: "CARA asks: Which project?",
            detail:
              "Pill selector shows your active assigned projects. Tap one.",
          },
          {
            number: 3,
            title: "CARA asks: Activity type?",
            detail:
              "Pills: Design / Engineering / Review / Meeting / Admin / Other",
          },
          {
            number: 4,
            title: "CARA asks: How many hours? (type decimal number)",
          },
          {
            number: 5,
            title:
              "CARA asks: What date? (defaults to today, confirm or enter another)",
          },
          {
            number: 6,
            title: "CARA asks: Brief description of work done? (REQUIRED)",
            detail: "CARA will not advance until notes are provided.",
          },
          {
            number: 7,
            title:
              "CARA shows preview card: project, activity, hours, date, notes",
            detail: "Review all fields before committing.",
          },
          {
            number: 8,
            title: "Tap Make It So — CARA writes to canister and confirms",
            detail: "Success message only shows after canister confirms.",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Log time" },
          { speaker: "cara", message: "Which project was this for?" },
          {
            speaker: "user",
            message: "Harbor District Mixed-Use",
            isPill: true,
          },
          { speaker: "cara", message: "Got it. What type of activity?" },
          { speaker: "user", message: "Engineering", isPill: true },
          { speaker: "cara", message: "How many hours? (e.g. 2.5 for 2h 30m)" },
          { speaker: "user", message: "3.5" },
          { speaker: "cara", message: "What date? (defaults to today)" },
          { speaker: "user", message: "Today" },
          {
            speaker: "cara",
            message: "What did you work on? (required — be specific)",
          },
          {
            speaker: "user",
            message:
              "Structural analysis for north facade, coordinated with Sofia on load calculations",
          },
          {
            speaker: "cara",
            message:
              "Ready to commit: Harbor District / Engineering / 3.5h / Today / your notes. Confirm?",
          },
          { speaker: "user", message: "Make It So", isPill: true },
          {
            speaker: "cara",
            message:
              "Done. 3.5h logged to Harbor District. Your total this week: 18h.",
          },
        ],
        inputs: [
          {
            field: "Project",
            type: "Select",
            required: true,
            options: "Active assigned projects",
            notes: "Used for billing and project cost tracking",
          },
          {
            field: "Activity Type",
            type: "Select",
            required: true,
            options:
              "Design / Engineering / Review / Meeting / Administrative / Other",
            notes: "Determines billing rate applied",
          },
          {
            field: "Hours",
            type: "Number",
            required: true,
            options: "0.5 to 24 (decimal allowed)",
            notes: "1.5 = 1h 30m",
          },
          {
            field: "Date",
            type: "Date",
            required: true,
            options: "Within past 90 days",
            notes: "Defaults to today",
          },
          {
            field: "Notes",
            type: "Text",
            required: true,
            options: "Min 5 characters",
            notes: "Describes work performed — enforced, cannot skip",
          },
        ],
      },
      {
        id: "edit-time",
        title: "Edit Time Entry (within 7 days)",
        roles: ["Staff", "ProjectManager", "Admin"],
        backendFn: "updateTimeEntry(id, updates)",
        steps: [
          { number: 1, title: "Navigate to Time Entry page" },
          { number: 2, title: "Locate the entry in your time sheet table" },
          { number: 3, title: "Click the Edit (pencil) icon on the row" },
          {
            number: 4,
            title:
              "Modify any field: project, activity type, hours, date, or notes",
          },
          {
            number: 5,
            title: "Save — calls updateTimeEntry() on the canister",
            detail:
              "Entry must be within 7 days to remain editable. Older entries are locked and require admin action.",
          },
        ],
        adminNote:
          "Admin can edit any entry regardless of age. Navigate to Time Entry, use the employee filter, and click Edit on any row.",
      },
      {
        id: "approve-time",
        title: "Approve / Review Time Entries (PM, Admin)",
        roles: ["ProjectManager", "Admin", "Principal"],
        backendFn: "updateTimeEntry(id, { status: approved })",
        steps: [
          { number: 1, title: "Navigate to Time Entry page" },
          { number: 2, title: "Use the employee filter or view All Entries" },
          {
            number: 3,
            title:
              "Review entries for your team members or all firm entries (Admin/Principal)",
          },
          { number: 4, title: "Click an entry to expand details" },
          { number: 5, title: "Click Approve or flag for correction" },
          {
            number: 6,
            title:
              "Approved entries are included in billing and payroll exports",
          },
        ],
        adminNote:
          "Admin and Principal see all firm entries with no scoping. PM sees only their assigned project team entries.",
      },
      {
        id: "admin-review-time",
        title: "Admin / Finance Review All Time Entries",
        roles: ["Admin", "Principal", "Finance"],
        steps: [
          { number: 1, title: "Navigate to Time Entry page" },
          {
            number: 2,
            title:
              "Use filters: employee, project, date range, activity type, status",
          },
          {
            number: 3,
            title:
              "View all entries for the firm — no scoping restrictions for Admin/Principal",
          },
          {
            number: 4,
            title:
              "Export entries as CSV for billing, payroll, or audit purposes",
          },
        ],
      },
    ],
  },

  // ── 3. Expenses ──────────────────────────────────────────────────────────────
  {
    id: "expenses",
    name: "Expenses",
    icon: "◈",
    gradient: "from-amber-900 to-amber-800",
    accent: "border-amber-700",
    overview:
      "Submit, track, and approve expense reimbursements. Two-step approval: Manager approval followed by Finance recording. All expense records persist to the backend canister.",
    caraGuided: true,
    workflows: [
      {
        id: "submit-expense",
        title: "Submit Expense",
        roles: ["Staff", "ProjectManager", "Admin"],
        backendFn: "createExpense() then submitExpense()",
        statusFlow: [
          { label: "Draft", color: "bg-slate-800 text-slate-300" },
          { label: "Submitted", color: "bg-blue-900 text-blue-300" },
          {
            label: "ManagerApproved",
            color: "bg-emerald-900 text-emerald-300",
          },
          { label: "FinanceRecorded", color: "bg-amber-900 text-amber-300" },
        ],
        steps: [
          { number: 1, title: "Navigate to Expenses page from sidebar" },
          { number: 2, title: "Click + New Expense" },
          {
            number: 3,
            title: "Enter Amount",
            detail: "Dollar amount, e.g. 287.50. Must be greater than zero.",
          },
          {
            number: 4,
            title: "Select Category",
            detail:
              "Travel, Meals, Equipment, Lodging, Software, Professional Development, or Other.",
          },
          {
            number: 5,
            title: "Enter Description",
            detail:
              "What was purchased and why. Minimum 10 characters required.",
          },
          {
            number: 6,
            title: "Select Project (optional but recommended)",
            detail:
              "Associate the expense with a specific project for cost tracking and billing.",
          },
          { number: 7, title: "Enter Receipt Date (date of purchase)" },
          {
            number: 8,
            title: "Attach receipt if available",
            detail:
              "Strongly recommended for approval. Admins can require receipts over a threshold.",
          },
          {
            number: 9,
            title: "Click Submit — status becomes Submitted",
            detail:
              "Manager receives notification. Expense appears in their approval queue immediately.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Submit Expense pill" },
          { number: 2, title: "CARA asks: Amount?" },
          { number: 3, title: "CARA asks: Category? (pill selector)" },
          {
            number: 4,
            title: "CARA asks: What was this for? (description, min 10 chars)",
          },
          {
            number: 5,
            title: "CARA asks: Which project? (optional, pill selector)",
          },
          { number: 6, title: "CARA asks: Receipt date?" },
          { number: 7, title: "CARA shows preview card with all fields" },
          {
            number: 8,
            title:
              "Tap Make It So — calls createExpense() + submitExpense() on canister",
            detail:
              "Manager is notified. Item appears in their approval queue.",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Submit expense" },
          { speaker: "cara", message: "Sure. What was the amount?" },
          { speaker: "user", message: "$287.50" },
          { speaker: "cara", message: "What category?" },
          { speaker: "user", message: "Travel", isPill: true },
          {
            speaker: "cara",
            message: "What was this for? (min 10 characters)",
          },
          {
            speaker: "user",
            message:
              "Flight to Portland for client site visit — Harbor District kickoff",
          },
          { speaker: "cara", message: "Which project? (optional)" },
          {
            speaker: "user",
            message: "Harbor District Mixed-Use",
            isPill: true,
          },
          { speaker: "cara", message: "Receipt date?" },
          { speaker: "user", message: "April 15" },
          {
            speaker: "cara",
            message:
              "Ready: $287.50 Travel / Harbor District / Apr 15. Submit?",
          },
          { speaker: "user", message: "Make It So", isPill: true },
          {
            speaker: "cara",
            message:
              "Submitted. Your manager will receive a notification to review and approve.",
          },
        ],
        inputs: [
          {
            field: "Amount",
            type: "Number",
            required: true,
            options: "Greater than 0",
            notes: "Dollar amount, decimals allowed",
          },
          {
            field: "Category",
            type: "Select",
            required: true,
            options:
              "Travel / Meals / Equipment / Lodging / Software / Prof. Dev / Other",
            notes: "Used for GL coding and reporting",
          },
          {
            field: "Description",
            type: "Text",
            required: true,
            options: "Min 10 characters",
            notes: "What was purchased and business reason",
          },
          {
            field: "Project",
            type: "Select",
            required: false,
            options: "Active projects",
            notes: "Links expense to project P&L",
          },
          {
            field: "Receipt Date",
            type: "Date",
            required: true,
            options: "Past dates only",
            notes: "Actual date of purchase",
          },
        ],
      },
      {
        id: "manager-approve-expense",
        title: "Manager Approve / Decline Expense",
        roles: ["ProjectManager", "Admin", "Principal", "Finance"],
        backendFn:
          "approveExpenseByManager(id, approverId, approverName, notes, empEmail, empName, callerRole)",
        adminNote:
          "Admin and Principal bypass the direct-manager restriction and see ALL firm expenses, labeled Firm-wide: N pending. PM sees only their direct reports.",
        permissionNote:
          "The approval count shown in CARA pills reflects what the CURRENT USER can actually act on. Admin sees firm-wide total; PM sees their team only. Counts query the canister directly — never from browser store.",
        approvalChain: [
          {
            label: "Employee Submits",
            color: "border-blue-700 text-blue-300 bg-blue-950",
          },
          {
            label: "Manager Reviews",
            color: "border-amber-700 text-amber-300 bg-amber-950",
          },
          {
            label: "Finance Records",
            color: "border-emerald-700 text-emerald-300 bg-emerald-950",
          },
          {
            label: "Done",
            color: "border-slate-600 text-slate-300 bg-slate-800",
          },
        ],
        steps: [
          {
            number: 1,
            title: "Navigate to Expenses page, filter by Status: Submitted",
          },
          {
            number: 2,
            title:
              "Review each expense: employee, amount, category, description, receipt date, linked project",
          },
          { number: 3, title: "Click Approve to approve (optional notes)" },
          {
            number: 4,
            title: "Click Decline to reject — enter required reason",
            detail:
              "Employee is notified with the reason. Status becomes Rejected.",
          },
          {
            number: 5,
            title: "Status becomes ManagerApproved — Finance can now record it",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Review Approvals pill" },
          {
            number: 2,
            title: "CARA loads pending expenses directly from canister",
            detail:
              "NOT from browser store. Only real committed records appear.",
          },
          {
            number: 3,
            title:
              "CARA shows first expense: employee, amount, description, project",
          },
          { number: 4, title: "Tap Approve, Decline, or Skip" },
          {
            number: 5,
            title:
              "If Approve: CARA calls approveExpenseByManager() on canister",
            detail:
              "Item is removed from pending queue after canister confirms.",
          },
          {
            number: 6,
            title:
              "If Decline: CARA asks for reason, then calls rejectExpenseByManager()",
            detail: "Employee receives notification with your reason.",
          },
          { number: 7, title: "CARA advances to next expense automatically" },
          { number: 8, title: "Summary shown when all items are reviewed" },
        ],
        caraConversation: [
          { speaker: "user", message: "Walk me through my pending approvals" },
          {
            speaker: "cara",
            message:
              "First up (1 of 3): Sofia Alvarez — $287.50 Travel for Flight to Portland, Harbor District. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message:
              "Approved. Next up (2 of 3): Marcus Chen — $64 Meals for client lunch, project kickoff. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message:
              "Approved. That is all 3 items. Approved: 2, Declined: 0, Skipped: 1.",
          },
        ],
      },
      {
        id: "finance-record-expense",
        title: "Finance Record Expense",
        roles: ["Finance", "Admin"],
        backendFn: "recordExpenseByFinance(id, financerId, financeNotes)",
        steps: [
          {
            number: 1,
            title: "Navigate to Expenses, filter by status: ManagerApproved",
          },
          { number: 2, title: "Review expense details and GL coding" },
          {
            number: 3,
            title: "Click Record",
            detail: "Calls recordExpenseByFinance() on the canister.",
          },
          {
            number: 4,
            title: "Status becomes FinanceRecorded",
            detail:
              "Expense is now included in the firm financial records and analytics.",
          },
        ],
      },
    ],
  },

  // ── 4. PTO ───────────────────────────────────────────────────────────────────
  {
    id: "pto",
    name: "PTO (Time Off)",
    icon: "◉",
    gradient: "from-emerald-900 to-emerald-800",
    accent: "border-emerald-700",
    overview:
      "Request and approve paid time off. Single-step approval: employee submits, manager approves. All records persist and reflect across HR, analytics, and resource planning.",
    caraGuided: true,
    workflows: [
      {
        id: "request-pto",
        title: "Request PTO",
        roles: [
          "Staff",
          "ProjectManager",
          "Admin",
          "Principal",
          "Finance",
          "HR",
        ],
        backendFn: "submitPTORequest(request, managerEmail, managerName)",
        statusFlow: [
          { label: "Draft", color: "bg-slate-800 text-slate-300" },
          { label: "Submitted", color: "bg-blue-900 text-blue-300" },
          { label: "Approved", color: "bg-emerald-900 text-emerald-300" },
          { label: "Rejected", color: "bg-red-900 text-red-300" },
        ],
        steps: [
          { number: 1, title: "Navigate to PTO page from sidebar" },
          { number: 2, title: "Click + Request Time Off" },
          {
            number: 3,
            title: "Select Type",
            detail:
              "Vacation, Sick Leave, Personal Day, Parental Leave, Bereavement, or Other.",
          },
          {
            number: 4,
            title: "Enter Start Date",
            detail: "Must be today or a future date.",
          },
          {
            number: 5,
            title: "Enter End Date",
            detail:
              "Must be on or after the start date. System calculates business days.",
          },
          {
            number: 6,
            title: "Enter Notes (optional)",
            detail:
              "Reason or context for manager. Not required but helpful for context.",
          },
          {
            number: 7,
            title:
              "Review: days requested, remaining balance, project coverage impact",
            detail:
              "CARA shows if any assigned projects have coverage concerns during requested dates.",
          },
          {
            number: 8,
            title: "Click Submit — status becomes Submitted",
            detail:
              "Manager receives notification. Request appears in their approval queue.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Request PTO pill" },
          { number: 2, title: "CARA asks: What type of leave?" },
          { number: 3, title: "CARA asks: Start date?" },
          { number: 4, title: "CARA asks: End date?" },
          {
            number: 5,
            title: "CARA asks: Any notes for your manager? (optional)",
          },
          {
            number: 6,
            title:
              "CARA shows preview: days, balance remaining, project impact",
            detail:
              "If projects are impacted, CARA flags coverage risk before you submit.",
          },
          {
            number: 7,
            title: "Tap Make It So — calls submitPTORequest() on canister",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Request PTO" },
          { speaker: "cara", message: "What type of leave?" },
          { speaker: "user", message: "Vacation", isPill: true },
          { speaker: "cara", message: "Start date?" },
          { speaker: "user", message: "April 28" },
          { speaker: "cara", message: "End date?" },
          { speaker: "user", message: "May 2" },
          { speaker: "cara", message: "Any notes for your manager?" },
          { speaker: "user", message: "Family trip — booked in advance" },
          {
            speaker: "cara",
            message:
              "5 business days / Vacation. Note: you are assigned to Harbor District Sprint 3 during these dates. Approving will reduce sprint coverage. Submit anyway?",
          },
          { speaker: "user", message: "Make It So", isPill: true },
          {
            speaker: "cara",
            message:
              "Submitted. Your manager will be notified to review. Your remaining vacation balance: 8 days.",
          },
        ],
        inputs: [
          {
            field: "Type",
            type: "Select",
            required: true,
            options:
              "Vacation / Sick Leave / Personal Day / Parental Leave / Bereavement / Other",
            notes: "Deducted from the corresponding balance",
          },
          {
            field: "Start Date",
            type: "Date",
            required: true,
            options: "Today or future only",
            notes: "",
          },
          {
            field: "End Date",
            type: "Date",
            required: true,
            options: "Must be >= Start Date",
            notes: "System calculates business days",
          },
          {
            field: "Notes",
            type: "Text",
            required: false,
            options: "Free text",
            notes: "Reason or context for manager",
          },
        ],
      },
      {
        id: "approve-pto",
        title: "Approve / Decline PTO",
        roles: ["ProjectManager", "HR", "Admin", "Principal"],
        backendFn:
          "approvePTO(id, managerId, managerName, notes, empEmail, empName, callerRole)",
        adminNote:
          "Admin and HR see ALL firm PTO requests (labeled Firm-wide: N pending). They bypass the direct-manager restriction. PM sees only their direct reports.",
        permissionNote:
          "CRITICAL: The canister checks callerRole on every approval. Admin and Principal always pass. PM must be the employee direct manager to approve. Approval pills count only items the calling user can actually act on.",
        approvalChain: [
          {
            label: "Employee Submits",
            color: "border-blue-700 text-blue-300 bg-blue-950",
          },
          {
            label: "Manager Reviews",
            color: "border-emerald-700 text-emerald-300 bg-emerald-950",
          },
          {
            label: "Approved / Rejected",
            color: "border-slate-600 text-slate-300 bg-slate-800",
          },
        ],
        steps: [
          {
            number: 1,
            title: "Navigate to PTO page, review the Pending Approvals tab",
          },
          {
            number: 2,
            title:
              "Review each request: employee, type, start/end dates, total days, notes",
          },
          {
            number: 3,
            title: "Note project coverage impact if shown",
            detail:
              "System shows if the employee is assigned to active sprint work during requested dates.",
          },
          {
            number: 4,
            title:
              "Click Approve (optional notes) or Decline (required reason)",
          },
          {
            number: 5,
            title: "Canister confirms — status becomes Approved or Rejected",
            detail:
              "Employee is notified. PTO balance is deducted if approved.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Review Approvals pill" },
          {
            number: 2,
            title: "CARA loads pending PTO requests directly from canister",
          },
          {
            number: 3,
            title: "CARA shows first request with project coverage impact",
            detail:
              "Example: Sofia is assigned to Harbor District Sprint 3 — approving will leave the sprint with reduced coverage.",
          },
          { number: 4, title: "Tap Approve, Decline, or Skip" },
          {
            number: 5,
            title: "CARA calls approvePTO() or rejectPTO() on canister",
          },
          {
            number: 6,
            title: "Advance to next request. Summary shown when done.",
          },
        ],
        caraConversation: [
          {
            speaker: "cara",
            message:
              "You have 2 PTO requests pending. First: Sofia Alvarez — 5 days Vacation, Apr 28 to May 2. She is on Harbor District Sprint 3 during this time.",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message:
              "Approved. Next: Marcus Chen — 1 day Sick Leave, today. No active sprint conflicts. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          { speaker: "cara", message: "All done. Approved: 2, Declined: 0." },
        ],
      },
      {
        id: "view-pto-balance",
        title: "View PTO Balance and Calendar",
        roles: [
          "Staff",
          "ProjectManager",
          "Admin",
          "Principal",
          "Finance",
          "HR",
        ],
        steps: [
          { number: 1, title: "Navigate to PTO page" },
          {
            number: 2,
            title:
              "View balance cards: Accrued, Used, Remaining — broken down by type",
          },
          {
            number: 3,
            title: "View approved upcoming PTO calendar",
            detail:
              "Your approved time off. Managers also see team absences on a monthly view.",
          },
        ],
      },
    ],
  },

  // ── 5. Projects ──────────────────────────────────────────────────────────────
  {
    id: "projects",
    name: "Projects",
    icon: "▫",
    gradient: "from-blue-900 to-blue-800",
    accent: "border-blue-700",
    overview:
      "Create and manage client projects, track budget health, manage phases and milestones. All project data feeds into resource planning, analytics, and CARA proactive briefings.",
    caraGuided: true,
    workflows: [
      {
        id: "create-project",
        title: "Create Project",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "createProject()",
        steps: [
          { number: 1, title: "Navigate to Projects from sidebar" },
          { number: 2, title: "Click + New Project" },
          {
            number: 3,
            title: "Enter Project Name",
          },
          {
            number: 4,
            title: "Select Client",
            detail:
              "From the master data clients list. New clients can be added in Admin > Master Data > Clients.",
          },
          {
            number: 5,
            title: "Select Project Type",
            detail: "Fixed Fee, Time and Materials, Retainer, or Internal.",
          },
          { number: 6, title: "Enter Budget (total dollars)" },
          { number: 7, title: "Select Start Date" },
          { number: 8, title: "Select Estimated End Date" },
          {
            number: 9,
            title: "Select Team Lead",
            detail:
              "From the employees list. The Team Lead receives PM-level access to this project.",
          },
          { number: 10, title: "Select Department" },
          {
            number: 11,
            title: "Click Save — project created, appears in portfolio",
            detail:
              "Immediately available for time entry, resource assignment, and expense tracking.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Create Project pill" },
          { number: 2, title: "CARA asks: Project name?" },
          {
            number: 3,
            title: "CARA asks: Client? (pill selector from master data)",
          },
          { number: 4, title: "CARA asks: Project type? (pill selector)" },
          { number: 5, title: "CARA asks: Total budget?" },
          { number: 6, title: "CARA asks: Start date?" },
          { number: 7, title: "CARA asks: Estimated end date?" },
          {
            number: 8,
            title: "CARA asks: Team lead? (pill selector from employees)",
          },
          { number: 9, title: "CARA shows preview card — review all fields" },
          {
            number: 10,
            title: "Tap Make It So — calls createProject() on canister",
          },
        ],
        inputs: [
          {
            field: "Project Name",
            type: "Text",
            required: true,
            options: "Any string",
            notes: "",
          },
          {
            field: "Client",
            type: "Select",
            required: true,
            options: "Active clients from master data",
            notes: "",
          },
          {
            field: "Project Type",
            type: "Select",
            required: true,
            options: "Fixed Fee / T&M / Retainer / Internal",
            notes: "Determines billing method",
          },
          {
            field: "Budget",
            type: "Number",
            required: true,
            options: "Greater than 0",
            notes: "Total project budget in dollars",
          },
          {
            field: "Start Date",
            type: "Date",
            required: true,
            options: "Any date",
            notes: "",
          },
          {
            field: "Est. End Date",
            type: "Date",
            required: true,
            options: "After start date",
            notes: "",
          },
          {
            field: "Team Lead",
            type: "Select",
            required: true,
            options: "Active employees",
            notes: "Receives PM-level access",
          },
          {
            field: "Department",
            type: "Select",
            required: true,
            options: "Departments from master data",
            notes: "",
          },
        ],
      },
      {
        id: "edit-project",
        title: "Edit Project",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "updateProject(id, updates)",
        steps: [
          { number: 1, title: "Open project from the portfolio list" },
          { number: 2, title: "Click Edit" },
          {
            number: 3,
            title: "Modify: name, budget, dates, status, team lead, or client",
          },
          {
            number: 4,
            title: "Save — calls updateProject() on the canister",
            detail:
              "PM can only edit their own projects. Admin and Principal can edit all projects.",
          },
          {
            number: 5,
            title: "Changes reflected across all modules immediately",
            detail:
              "Resource planning, analytics, CARA briefings, and time entry dropdowns all update.",
          },
        ],
        adminNote:
          "Admin and Principal can edit any project. PM can only edit projects where they are the Team Lead.",
      },
      {
        id: "add-phase",
        title: "Add Project Phase / Milestone",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "addProjectPhase()",
        steps: [
          { number: 1, title: "Open a project from the portfolio" },
          { number: 2, title: "Click Add Phase" },
          { number: 3, title: "Enter phase name and start / end dates" },
          { number: 4, title: "Assign team members to this phase" },
          {
            number: 5,
            title: "Set milestones within the phase with target dates",
          },
          {
            number: 6,
            title: "Save — phase added and visible in the project timeline",
          },
        ],
      },
      {
        id: "archive-project",
        title: "Archive Project",
        roles: ["Admin", "Principal"],
        backendFn: "archiveProject(id)",
        steps: [
          { number: 1, title: "Open a project from the portfolio" },
          { number: 2, title: "Click Archive" },
          {
            number: 3,
            title: "Confirm in the dialog",
            detail:
              "IMPORTANT: Projects are archived, never deleted. All history, time entries, and expenses are preserved permanently.",
          },
          {
            number: 4,
            title: "Project removed from active views",
            detail:
              "Accessible anytime from Admin > Archived Records. Can be restored to active at any time.",
          },
        ],
        adminNote:
          "Only Admin and Principal can archive projects. Archive is irreversible from the UI (restore available via Archived Records). Never use this for demo cleanup — use Start Fresh instead.",
      },
      {
        id: "view-project-health",
        title: "View Project Health",
        roles: ["Admin", "Principal", "ProjectManager", "Finance", "Staff"],
        steps: [
          { number: 1, title: "Open a project from the portfolio" },
          {
            number: 2,
            title: "View health indicators",
            detail:
              "Budget vs actuals (% consumed), team utilization %, milestone status, risk flags, burn rate trend.",
          },
          {
            number: 3,
            title: "If over budget: click Run Scenario to model options",
            detail:
              "Opens Scenario Builder pre-loaded with this project context.",
          },
          {
            number: 4,
            title:
              "Staff see a read-only view limited to their own assignment details",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Show me project health" },
          { speaker: "cara", message: "Which project?" },
          {
            speaker: "user",
            message: "Harbor District Mixed-Use",
            isPill: true,
          },
          {
            speaker: "cara",
            message:
              "Harbor District: Budget $485k — 44% consumed with 6 months remaining. Team utilization: 82%. 2 milestones on track, 1 at risk (Phase 2 design, due May 15). Want me to run a scenario?",
          },
          { speaker: "user", message: "Run scenario", isPill: true },
        ],
      },
    ],
  },

  // ── 6. Resource Planning ─────────────────────────────────────────────────────
  {
    id: "resources",
    name: "Resource Planning",
    icon: "◈",
    gradient: "from-violet-900 to-violet-800",
    accent: "border-violet-700",
    overview:
      "Assign team members to projects, track utilization, identify capacity gaps, and prevent over-allocation before it impacts delivery.",
    caraGuided: true,
    workflows: [
      {
        id: "assign-resource",
        title: "Assign Resource to Project",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "createResourceAllocation()",
        steps: [
          { number: 1, title: "Navigate to Resources from sidebar" },
          { number: 2, title: "Click + New Assignment" },
          { number: 3, title: "Select Employee from the team roster" },
          { number: 4, title: "Select Project" },
          {
            number: 5,
            title: "Enter Allocation %",
            detail:
              "How much of this person capacity (10 to 100%). 100% = full time on this project.",
          },
          { number: 6, title: "Enter Start Date for this assignment" },
          { number: 7, title: "Enter End Date for this assignment" },
          {
            number: 8,
            title: "Review utilization warning if applicable",
            detail:
              "System shows current total allocation and warns if adding this would exceed 100%.",
          },
          {
            number: 9,
            title: "Save — calls createResourceAllocation() on the canister",
            detail:
              "Assignment visible to HR, analytics, and CARA briefings immediately.",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Assign Resource pill" },
          { number: 2, title: "CARA asks: Which team member? (pill selector)" },
          { number: 3, title: "CARA asks: Which project? (pill selector)" },
          {
            number: 4,
            title: "CARA asks: Allocation %? (with current utilization shown)",
          },
          { number: 5, title: "CARA asks: Start date?" },
          { number: 6, title: "CARA asks: End date?" },
          {
            number: 7,
            title: "CARA shows utilization impact: before and after",
            detail:
              "Example: Marcus is currently at 80%. Adding 20% will max them out at 100%.",
          },
          {
            number: 8,
            title: "Tap Make It So — creates allocation on canister",
          },
        ],
        inputs: [
          {
            field: "Employee",
            type: "Select",
            required: true,
            options: "Active employees",
            notes: "",
          },
          {
            field: "Project",
            type: "Select",
            required: true,
            options: "Active projects",
            notes: "",
          },
          {
            field: "Allocation %",
            type: "Number",
            required: true,
            options: "10 to 100",
            notes: "Percentage of full capacity",
          },
          {
            field: "Start Date",
            type: "Date",
            required: true,
            options: "Today or future",
            notes: "",
          },
          {
            field: "End Date",
            type: "Date",
            required: true,
            options: "After start date",
            notes: "",
          },
        ],
      },
      {
        id: "view-capacity",
        title: "View Team Capacity",
        roles: ["Admin", "Principal", "ProjectManager"],
        steps: [
          { number: 1, title: "Navigate to Resources" },
          {
            number: 2,
            title: "View the capacity grid",
            detail:
              "Shows each team member allocation week-by-week. Red = over-allocated, amber = approaching limit, green = healthy.",
          },
          {
            number: 3,
            title: "Click any employee row to see all their active assignments",
          },
          {
            number: 4,
            title: "Identify capacity gaps for upcoming project needs",
          },
          {
            number: 5,
            title: "Ask CARA to run a scenario if reallocation is needed",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Show team capacity" },
          {
            speaker: "cara",
            message:
              "Team capacity this month: Sofia — 85% (borderline), Marcus — 65% (healthy), Tyler — 100% (maxed), Priya — 40% (available). Tyler is at risk. Want me to analyze reallocation options?",
          },
          { speaker: "user", message: "Yes, analyze Tyler", isPill: true },
        ],
      },
      {
        id: "edit-allocation",
        title: "Edit Resource Allocation",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "updateResourceAllocation(id, updates)",
        steps: [
          { number: 1, title: "Navigate to Resources" },
          { number: 2, title: "Locate the allocation in the assignment list" },
          { number: 3, title: "Click Edit on the allocation row" },
          { number: 4, title: "Modify allocation % or assignment dates" },
          {
            number: 5,
            title: "Save — calls updateResourceAllocation() on the canister",
          },
        ],
      },
      {
        id: "view-conflicts",
        title: "View Resource Conflicts",
        roles: ["Admin", "Principal", "ProjectManager"],
        steps: [
          { number: 1, title: "Navigate to Resources" },
          { number: 2, title: "Click the Conflicts tab" },
          {
            number: 3,
            title:
              "View all over-allocation conflicts: employee, projects in conflict, overlap dates",
          },
          {
            number: 4,
            title:
              "Click any conflict to resolve: reduce allocation on one project, or extend timeline",
          },
          {
            number: 5,
            title: "Ask CARA to model the impact of resolution options",
          },
        ],
      },
    ],
  },

  // ── 7. Scenario Builder ──────────────────────────────────────────────────────
  {
    id: "scenario",
    name: "Scenario Builder",
    icon: "◬",
    gradient: "from-pink-900 to-pink-800",
    accent: "border-pink-700",
    overview:
      "Model what-if scenarios to analyze the impact of resource changes, budget shifts, new projects, or headcount changes — all in plain language with CARA as your guide. No technical knowledge required.",
    caraGuided: true,
    workflows: [
      {
        id: "create-scenario",
        title: "Create and Run a Scenario",
        roles: ["Admin", "Principal", "ProjectManager"],
        backendFn: "createScenario() then runScenarioAnalysis()",
        steps: [
          { number: 1, title: "Navigate to Scenario Builder" },
          { number: 2, title: "Click + New Scenario" },
          {
            number: 3,
            title: "Enter Scenario Name",
            detail:
              "Descriptive name for this what-if, e.g. Sofia removed from Harbor District.",
          },
          {
            number: 4,
            title: "Select Scenario Type",
            detail:
              "Resource Change, Budget Impact, Timeline Shift, New Project, or Headcount.",
          },
          {
            number: 5,
            title: "Fill in scenario-specific parameters",
            detail:
              "Resource Change: select employees and projects, enter new allocation %. Budget Impact: select project, enter change amount. Timeline Shift: select project, enter new end date. New Project: enter project specs. Headcount: enter new hire specs.",
          },
          {
            number: 6,
            title: "Click Run Analysis",
            detail:
              "CARA generates results in plain language — no technical jargon.",
          },
          {
            number: 7,
            title: "Review results",
            detail:
              "Example: Removing Sofia would leave 22h/week uncovered on Harbor District, and the project could slip approximately 2 weeks.",
          },
          {
            number: 8,
            title: "Choose: Save Scenario, Modify Inputs, or Discard",
          },
        ],
        caraPath: [
          { number: 1, title: "Open CARA and tap Run Scenario pill" },
          {
            number: 2,
            title: "CARA asks: What are you trying to model? (pill options)",
          },
          {
            number: 3,
            title: "CARA guides through parameters conversationally with pills",
          },
          { number: 4, title: "CARA asks: Who is affected? (employee pills)" },
          { number: 5, title: "CARA asks: Which projects? (project pills)" },
          {
            number: 6,
            title: "CARA asks: What is the change? (specific to scenario type)",
          },
          {
            number: 7,
            title: "CARA runs analysis and explains results in plain language",
          },
          { number: 8, title: "Tap Save Scenario, Modify, or Discard" },
        ],
        caraConversation: [
          { speaker: "user", message: "Run a scenario" },
          { speaker: "cara", message: "What are you trying to model?" },
          { speaker: "user", message: "Resource Change", isPill: true },
          { speaker: "cara", message: "Which team member?" },
          { speaker: "user", message: "Sofia Alvarez", isPill: true },
          { speaker: "cara", message: "What is the change for Sofia?" },
          { speaker: "user", message: "Remove from Harbor District" },
          {
            speaker: "cara",
            message:
              "Running analysis... Removing Sofia would leave 22h/week uncovered on Harbor District. Sprint 3 completion is at risk — estimated 2-week slip. Tyler has 15h available but lacks the structural background. Recommend partial handoff + timeline extension. Save this scenario?",
          },
          { speaker: "user", message: "Save Scenario", isPill: true },
        ],
        inputs: [
          {
            field: "Scenario Name",
            type: "Text",
            required: true,
            options: "Any string",
            notes: "Descriptive name for recall",
          },
          {
            field: "Scenario Type",
            type: "Select",
            required: true,
            options:
              "Resource Change / Budget Impact / Timeline Shift / New Project / Headcount",
            notes: "Determines which parameters are collected",
          },
          {
            field: "Description",
            type: "Text",
            required: false,
            options: "Plain language",
            notes: "CARA parses this to pre-fill parameters",
          },
        ],
      },
      {
        id: "view-scenarios",
        title: "View and Compare Saved Scenarios",
        roles: ["Admin", "Principal", "ProjectManager", "Finance"],
        steps: [
          { number: 1, title: "Open Scenario Builder" },
          {
            number: 2,
            title:
              "View the saved scenarios list: name, type, creation date, status",
          },
          {
            number: 3,
            title: "Click a scenario to see the full analysis results",
          },
          {
            number: 4,
            title:
              "Click Compare to run a side-by-side comparison of two scenarios",
            detail:
              "Useful for evaluating alternative resource plans or budget scenarios.",
          },
          {
            number: 5,
            title: "Export results for external use (Power BI, CSV)",
          },
        ],
      },
    ],
  },

  // ── 8. HR ────────────────────────────────────────────────────────────────────
  {
    id: "hr",
    name: "HR",
    icon: "◉",
    gradient: "from-rose-900 to-rose-800",
    accent: "border-rose-700",
    overview:
      "Manage employee records, PTO policies, onboarding, compliance dashboards, and org structure. All edits are scoped to the caller role — Admin can edit everything, HR most fields, employees only their own contact info.",
    caraGuided: true,
    workflows: [
      {
        id: "onboard-employee",
        title: "Onboard New Employee",
        roles: ["Admin", "HR"],
        backendFn: "createEmployee()",
        steps: [
          { number: 1, title: "Navigate to HR page" },
          { number: 2, title: "Click + Add Employee" },
          { number: 3, title: "Enter First Name, Last Name, and Email" },
          {
            number: 4,
            title: "Select Role",
            detail: "Admin, Principal, ProjectManager, Staff, Finance, or HR.",
          },
          { number: 5, title: "Select Department from master data" },
          { number: 6, title: "Enter Start Date" },
          {
            number: 7,
            title: "Assign Manager",
            detail:
              "From the current employees list. This manager will receive their PTO and expense approval requests.",
          },
          { number: 8, title: "Enter Phone number (optional)" },
          {
            number: 9,
            title: "Set initial PTO Balance",
            detail:
              "Vacation days and sick days. Accrual continues from start date.",
          },
          {
            number: 10,
            title: "Click Save — calls createEmployee()",
            detail:
              "Employee can now log in. They receive an onboarding email with credentials.",
          },
        ],
        inputs: [
          {
            field: "First Name",
            type: "Text",
            required: true,
            options: "",
            notes: "",
          },
          {
            field: "Last Name",
            type: "Text",
            required: true,
            options: "",
            notes: "",
          },
          {
            field: "Email",
            type: "Email",
            required: true,
            options: "Valid email format",
            notes: "Used for login and notifications",
          },
          {
            field: "Role",
            type: "Select",
            required: true,
            options:
              "Admin / Principal / ProjectManager / Staff / Finance / HR",
            notes: "Determines module access and permissions",
          },
          {
            field: "Department",
            type: "Select",
            required: true,
            options: "Departments from master data",
            notes: "",
          },
          {
            field: "Start Date",
            type: "Date",
            required: true,
            options: "Any date",
            notes: "PTO accrual starts here",
          },
          {
            field: "Manager",
            type: "Select",
            required: true,
            options: "Active employees",
            notes: "Receives their PTO and expense approval requests",
          },
          {
            field: "Phone",
            type: "Text",
            required: false,
            options: "Any format",
            notes: "",
          },
          {
            field: "Vacation Days",
            type: "Number",
            required: true,
            options: "0 to 30",
            notes: "Starting PTO balance",
          },
          {
            field: "Sick Days",
            type: "Number",
            required: true,
            options: "0 to 15",
            notes: "Starting sick leave balance",
          },
        ],
      },
      {
        id: "edit-employee",
        title: "Edit Employee Record",
        roles: ["Admin", "HR"],
        backendFn: "updateEmployee(id, updates, callerRole)",
        adminNote:
          "Admin: can edit all fields including role, department, manager, salary. HR: can edit most fields except system fields. Employee (self): can edit contact info only. All edits are scoped server-side by callerRole.",
        steps: [
          { number: 1, title: "Navigate to HR page" },
          {
            number: 2,
            title: "Search for or select the employee from the list",
          },
          {
            number: 3,
            title: "Click Edit on the employee row or profile card",
          },
          {
            number: 4,
            title: "Modify fields appropriate to your role",
            detail:
              "Admin: any field. HR: most fields. Self-service (employee): contact info only.",
          },
          {
            number: 5,
            title:
              "Save — calls updateEmployee() with callerRole scoping on the canister",
          },
          {
            number: 6,
            title: "Changes reflected across all modules immediately",
            detail:
              "Resource planning, project assignments, and CARA briefings all pick up the updated data.",
          },
        ],
      },
      {
        id: "view-team-capacity",
        title: "View Team Capacity and Utilization (HR View)",
        roles: ["Admin", "HR"],
        steps: [
          { number: 1, title: "Navigate to HR page" },
          {
            number: 2,
            title:
              "View the team capacity summary: each employee, their current allocation %, active projects",
          },
          {
            number: 3,
            title:
              "View who is over-allocated, approaching limit, or has available capacity",
          },
          {
            number: 4,
            title:
              "View approved upcoming PTO for the full firm — helps with coverage planning",
          },
          {
            number: 5,
            title:
              "Click an employee to see their full record and assignment history",
          },
        ],
      },
      {
        id: "pto-policy",
        title: "Manage PTO Policy",
        roles: ["Admin", "HR"],
        steps: [
          { number: 1, title: "Navigate to HR > PTO Policies" },
          {
            number: 2,
            title: "Set accrual rate by role or seniority level",
            detail:
              "Example: Staff = 1.25 days/month; Principal = 2.0 days/month.",
          },
          {
            number: 3,
            title: "Set carryover rules",
            detail: "Maximum days that can carry over to the next year.",
          },
          {
            number: 4,
            title: "Set blackout dates",
            detail:
              "Dates when PTO requests are discouraged or blocked (e.g. year-end closing).",
          },
          {
            number: 5,
            title: "Save policy — applies to all new PTO requests immediately",
          },
        ],
      },
      {
        id: "compliance-dashboard",
        title: "View Compliance Dashboard",
        roles: ["Admin", "HR"],
        steps: [
          { number: 1, title: "Navigate to HR > Compliance" },
          {
            number: 2,
            title: "Review flagged items",
            detail:
              "Employees without time entries this week, employees over capacity, upcoming start or end dates, missing required fields.",
          },
          {
            number: 3,
            title: "Click any flagged item to take action directly",
          },
          {
            number: 4,
            title: "Use CARA to send nudges or reminders to specific employees",
          },
        ],
      },
    ],
  },

  // ── 9. Team Collaboration ────────────────────────────────────────────────────
  {
    id: "team-collab",
    name: "Team Collaboration",
    icon: "▫",
    gradient: "from-teal-900 to-teal-800",
    accent: "border-teal-700",
    overview:
      "Channels, shared files, task lists, and threaded messaging — project-linked spaces for real-time team communication. Create channels, post messages, share files, and assign tasks across your team.",
    caraGuided: false,
    workflows: [
      {
        id: "create-channel",
        title: "Create Collaboration Channel",
        roles: ["Admin", "ProjectManager"],
        steps: [
          { number: 1, title: "Navigate to Team Collaboration from sidebar" },
          { number: 2, title: "Click + New Channel" },
          { number: 3, title: "Enter channel name and description" },
          {
            number: 4,
            title: "Select channel type: General, Project, or Private",
          },
          { number: 5, title: "Add members to the channel" },
          {
            number: 6,
            title:
              "Create — channel appears in the left sidebar for all members",
          },
        ],
      },
      {
        id: "post-message",
        title: "Post Message in Channel",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        steps: [
          { number: 1, title: "Open a channel from the left sidebar" },
          {
            number: 2,
            title: "Type your message in the input box at the bottom",
          },
          {
            number: 3,
            title:
              "Press Enter or click Send — appears in the thread immediately",
          },
          { number: 4, title: "Use @mention to notify a specific team member" },
          { number: 5, title: "Attach files by clicking the attachment icon" },
          {
            number: 6,
            title: "Reply to a specific message by clicking the thread icon",
          },
        ],
      },
      {
        id: "create-task",
        title: "Create Shared Task",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        steps: [
          { number: 1, title: "Open a channel" },
          {
            number: 2,
            title: "Click the Tasks tab at the top of the channel view",
          },
          { number: 3, title: "Click + Add Task" },
          {
            number: 4,
            title:
              "Enter: task title, assignee, due date, priority (Low / Medium / High)",
          },
          {
            number: 5,
            title:
              "Save — task visible to all channel members in the Tasks panel",
          },
          { number: 6, title: "Click checkbox on a task to mark it complete" },
        ],
      },
      {
        id: "share-files",
        title: "Share Files in Channel",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        steps: [
          { number: 1, title: "Open a channel" },
          { number: 2, title: "Click the Files tab" },
          { number: 3, title: "Click Upload File and select a file" },
          {
            number: 4,
            title:
              "File appears in the channel Files tab with upload timestamp",
            detail: "All channel members can view and download the file.",
          },
          {
            number: 5,
            title: "Files are also accessible inline in message threads",
          },
        ],
      },
    ],
  },

  // ── 10. Analytics ─────────────────────────────────────────────────────────────
  {
    id: "analytics",
    name: "Analytics",
    icon: "◬",
    gradient: "from-orange-900 to-orange-800",
    accent: "border-orange-700",
    overview:
      "Role-scoped performance dashboards: firm-wide health for principals, project P&L for PMs, personal productivity for staff. All data is live from the canister.",
    caraGuided: true,
    workflows: [
      {
        id: "my-analytics",
        title: "View My Analytics (Staff View)",
        roles: ["Staff"],
        steps: [
          { number: 1, title: "Navigate to Analytics from sidebar" },
          {
            number: 2,
            title: "View personal dashboard",
            detail:
              "Hours logged this month, expense submissions, PTO balance, project assignments.",
          },
          { number: 3, title: "View My Utilization % vs target" },
          { number: 4, title: "View billable vs non-billable hour breakdown" },
        ],
      },
      {
        id: "project-analytics",
        title: "View Project Analytics",
        roles: ["ProjectManager", "Admin", "Principal"],
        steps: [
          { number: 1, title: "Navigate to Analytics" },
          {
            number: 2,
            title: "Select a specific project or view the full portfolio",
          },
          {
            number: 3,
            title:
              "View: budget vs actuals, burn rate, milestone completion, team utilization per project",
          },
          { number: 4, title: "View revenue vs cost trend over time" },
          {
            number: 5,
            title: "Export data or run a scenario if budget is at risk",
          },
        ],
      },
      {
        id: "firm-analytics",
        title: "View Firm Analytics (Principal / Admin)",
        roles: ["Admin", "Principal"],
        steps: [
          { number: 1, title: "Navigate to Analytics" },
          {
            number: 2,
            title: "View firm-wide dashboard",
            detail:
              "Total revenue pipeline, team utilization across all projects, top projects by budget, expense trends.",
          },
          {
            number: 3,
            title: "View expense trends by category and department",
          },
          { number: 4, title: "View PTO patterns — team absences by month" },
          {
            number: 5,
            title: "Click any tile to drill into the underlying data",
          },
        ],
        caraConversation: [
          { speaker: "user", message: "Give me a firm health briefing" },
          {
            speaker: "cara",
            message:
              "Firm snapshot: 3 active projects — all within budget. 9 team members — allocation balanced overall (Tyler is at 100%, may need attention). 0h billable logged this week so far. 3 expense approvals waiting. 1 PTO request pending.",
          },
          {
            speaker: "user",
            message: "Walk me through pending approvals",
            isPill: true,
          },
        ],
      },
      {
        id: "finance-analytics",
        title: "View Financial Analytics",
        roles: ["Finance", "Admin", "Principal"],
        steps: [
          { number: 1, title: "Navigate to Analytics > Financial view" },
          { number: 2, title: "View revenue pipeline and forecasts" },
          {
            number: 3,
            title: "View expense approvals backlog and category trends",
          },
          { number: 4, title: "View budget vs actuals by project" },
          { number: 5, title: "Export financial data as CSV" },
        ],
      },
    ],
  },

  // ── 11. Approvals (cross-module) ─────────────────────────────────────────────
  {
    id: "approvals",
    name: "Approvals",
    icon: "✓",
    gradient: "from-green-900 to-green-800",
    accent: "border-green-700",
    overview:
      "Cross-module approval hub. CARA surfaces all pending approvals in one guided walk: expenses, PTO, time entries, and project requests. Counts shown in CARA pills reflect what the current user can actually act on.",
    caraGuided: true,
    workflows: [
      {
        id: "approval-walk",
        title: "Walk Through All Pending Approvals via CARA",
        roles: ["ProjectManager", "Admin", "Principal", "HR", "Finance"],
        adminNote:
          "Admin and Principal bypass direct-manager restrictions and see all firm approvals labeled Firm-wide: N pending. PM and HR see only their scoped queue. IMPORTANT: counts are queried from the canister for the calling user — never from browser store totals.",
        permissionNote:
          "Approval items MUST exist in the canister to appear in CARA walk. Items created only in browser memory (e.g. from demo data not committed to canister) will not appear. If the count shows 3 but the walk shows 0, the items were not committed to the canister.",
        steps: [
          {
            number: 1,
            title: "Open CARA and tap Review Approvals pill (shows live count)",
          },
          {
            number: 2,
            title: "CARA loads all pending items from the canister",
            detail:
              "Mixed queue: PTO requests, expense submissions, time entry flags, project approvals — all in one walk.",
          },
          {
            number: 3,
            title: "CARA presents first item with full details and context",
          },
          {
            number: 4,
            title:
              "Tap Approve — CARA calls the correct canister function for this item type",
            detail:
              "approvePTO() for PTO, approveExpenseByManager() for expenses. Always type-correct, always canister-first.",
          },
          { number: 5, title: "Canister confirms — item removed from queue" },
          { number: 6, title: "CARA advances to next item automatically" },
          { number: 7, title: "Summary shown when all items reviewed" },
        ],
        caraConversation: [
          { speaker: "user", message: "Walk me through my pending approvals" },
          {
            speaker: "cara",
            message:
              "Loading from canister... You have 3 items. First up (1 of 3): Sofia Alvarez — Expense $287.50 Travel, Flight to Portland for client site visit. Linked project: Harbor District. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message:
              "Approved. Next (2 of 3): Sofia Alvarez — PTO Vacation, Apr 28 to May 2 (5 days). Harbor District Sprint 3 overlap. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message:
              "Approved. Next (3 of 3): Marcus Chen — Expense $64.30 Meals, client lunch for Harbor District kickoff. Approve, decline, or skip?",
          },
          { speaker: "user", message: "Approve", isPill: true },
          {
            speaker: "cara",
            message: "All done. Approved: 3, Declined: 0, Skipped: 0.",
          },
        ],
      },
      {
        id: "approve-individual",
        title: "Approve Individual Item from Module Page",
        roles: ["ProjectManager", "Admin", "Principal", "HR", "Finance"],
        steps: [
          {
            number: 1,
            title:
              "Navigate to the relevant module: Expenses, PTO, or Time Entry",
          },
          {
            number: 2,
            title: "Filter by status: Submitted or Pending Approval",
          },
          { number: 3, title: "Click Approve or Decline on any row" },
          {
            number: 4,
            title: "Canister confirms — status updates immediately",
          },
          { number: 5, title: "Item removed from pending queue" },
        ],
        permissionNote:
          "Same permission rules apply as CARA walk: Admin bypasses all checks. PM must be direct manager. HR bypasses for PTO only. Finance bypasses for expenses only.",
      },
    ],
  },

  // ── 12. Settings ─────────────────────────────────────────────────────────────
  {
    id: "settings",
    name: "Settings",
    icon: "⬡",
    gradient: "from-slate-700 to-slate-600",
    accent: "border-slate-500",
    overview:
      "Admin-only configuration: modules, master data, audit logs, CARA settings, and firm setup. Changes take effect immediately for all users.",
    caraGuided: false,
    workflows: [
      {
        id: "enable-modules",
        title: "Enable / Disable Modules",
        roles: ["Admin"],
        steps: [
          { number: 1, title: "Navigate to Settings > Modules" },
          {
            number: 2,
            title: "View the module list with dependency relationships shown",
          },
          { number: 3, title: "Toggle a module on or off" },
          {
            number: 4,
            title: "System respects dependencies",
            detail:
              "Disabling Time Entry will prompt to also disable Expenses. You can accept or cancel.",
          },
          {
            number: 5,
            title:
              "Save — module availability updates for ALL users in the firm immediately",
          },
        ],
        adminNote:
          "Disabling a module hides it from navigation for all users. Existing data is preserved — it is not deleted. Re-enabling the module restores access immediately.",
      },
      {
        id: "master-data",
        title: "Manage Master Data",
        roles: ["Admin"],
        steps: [
          { number: 1, title: "Navigate to Settings > Master Data" },
          {
            number: 2,
            title:
              "Select category: Clients, Departments, Activity Types, Expense Categories, or Roles",
          },
          {
            number: 3,
            title: "Add new items, edit existing items, or archive items",
          },
          {
            number: 4,
            title:
              "Save — new items immediately available in dropdowns across the entire app",
          },
          {
            number: 5,
            title:
              "Archived items no longer appear in dropdowns but are preserved in historical records",
          },
        ],
      },
      {
        id: "audit-log",
        title: "View Audit Log",
        roles: ["Admin"],
        steps: [
          {
            number: 1,
            title: "Navigate to Settings > Audit Log or Team Activity page",
          },
          {
            number: 2,
            title: "Filter by: user, action type, date range, or module",
          },
          {
            number: 3,
            title:
              "View each entry: timestamp, user, action performed, before state, after state",
          },
          {
            number: 4,
            title:
              "Every CARA action is logged here with workflow ID and CARA version",
          },
          {
            number: 5,
            title: "Export audit log as CSV for compliance or review",
          },
        ],
      },
      {
        id: "configure-cara",
        title: "Configure CARA",
        roles: ["Admin"],
        steps: [
          { number: 1, title: "Navigate to Settings > CARA configuration" },
          {
            number: 2,
            title: "Enable or disable CARA as the default interface on login",
          },
          {
            number: 3,
            title: "Configure memory retention settings",
            detail:
              "How long CARA stores workflow context and behavioral patterns.",
          },
          {
            number: 4,
            title: "View CARA usage analytics — links to /admin/cara-insights",
          },
          {
            number: 5,
            title:
              "Set briefing preferences: which proactive alerts are shown per role",
          },
          {
            number: 6,
            title: "Save — settings apply to all users at their next login",
          },
        ],
      },
      {
        id: "firm-setup",
        title: "Firm Setup / Start Fresh",
        roles: ["Admin"],
        steps: [
          { number: 1, title: "Navigate to Settings > Advanced" },
          { number: 2, title: "Edit firm name, industry, and plan tier" },
          { number: 3, title: "Manage pending team invites" },
          {
            number: 4,
            title: "Start Fresh — archives all demo data and starts clean",
            detail:
              "CRITICAL: This ARCHIVES all demo data. It does NOT delete anything. All history is preserved in Archived Records. Use this to set up your real firm without demo data.",
          },
        ],
        adminNote:
          "Start Fresh is the correct path to set up a new firm after onboarding. It archives all seed/demo data in one action so you start with a clean slate. Everything is recoverable from Archived Records.",
      },
      {
        id: "user-preferences",
        title: "Manage User Preferences",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        backendFn: "saveUserPreferences(prefs)",
        steps: [
          { number: 1, title: "Navigate to Settings > User Preferences" },
          {
            number: 2,
            title: "Set CARA default mode on login (on / off)",
            detail:
              "When enabled, CARA opens automatically on login with your role briefing.",
          },
          {
            number: 3,
            title: "Set theme preference (light / dark / system)",
          },
          {
            number: 4,
            title: "Set notification preferences",
            detail:
              "Which alerts appear in your dashboard's Needs Attention panel.",
          },
          {
            number: 5,
            title:
              "Save — preferences persist to canister and apply on next login",
          },
        ],
      },
      {
        id: "cara-memory-tab",
        title: "View CARA Memory and Workflow History",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "Finance",
          "HR",
          "Staff",
        ],
        steps: [
          { number: 1, title: "Navigate to Settings > CARA & Memory" },
          {
            number: 2,
            title: "View your workflow history",
            detail:
              "Recent workflows you completed via CARA: log time, submit PTO, submit expense, approvals walk.",
          },
          {
            number: 3,
            title:
              "View incomplete workflows — CARA flagged these as not completed",
            detail:
              "Tap any incomplete workflow to resume it. CARA will reload from canister memory and pick up where you left off.",
          },
          {
            number: 4,
            title: "Clear workflow memory if desired",
            detail:
              "This does not delete any committed records — only clears CARA context history.",
          },
        ],
        adminNote:
          "Admin can view CARA memory for any user from the CARA Insights page (/admin/cara-insights). Individual users can only see their own memory here.",
      },
    ],
  },

  // ── 13. Onboarding ───────────────────────────────────────────────────────────
  {
    id: "onboarding",
    name: "Onboarding",
    icon: "★",
    gradient: "from-indigo-900 to-indigo-800",
    accent: "border-indigo-700",
    overview:
      "New firm setup and first-run experience. CARA guides new users through firm setup, module selection, and team invitation in a cinematic, animated flow.",
    caraGuided: true,
    workflows: [
      {
        id: "new-firm-setup",
        title: "New Firm Setup",
        roles: ["Admin"],
        steps: [
          {
            number: 1,
            title:
              "Navigate to the onboarding flow (/onboarding) or Settings > Advanced > Start Fresh",
          },
          { number: 2, title: "Enter Firm Name" },
          {
            number: 3,
            title: "Select Industry",
            detail:
              "AEC, Consulting, Pharma, Biotech, Legal, Marketing, Financial, or Other. Selection adapts the default module set and master data templates.",
          },
          { number: 4, title: "Confirm Admin Name and Email" },
          { number: 5, title: "Select Time Zone" },
          {
            number: 6,
            title:
              "Choose Modules to Enable (pre-selected per industry, adjustable)",
          },
          { number: 7, title: "Review: firm summary and module list" },
          {
            number: 8,
            title:
              "Complete — CARA welcomes you with a personalized typewriter message",
            detail:
              "You land in a clean empty-state app ready for your real data.",
          },
        ],
        caraConversation: [
          {
            speaker: "cara",
            message:
              "Welcome. I am CARA — your operational intelligence. Let's get your firm set up. What is your firm called?",
          },
          { speaker: "user", message: "Meridian Consulting Group" },
          { speaker: "cara", message: "Great. What industry are you in?" },
          { speaker: "user", message: "Consulting", isPill: true },
          {
            speaker: "cara",
            message:
              "I have pre-selected the core modules for consulting firms: Time Tracking, Expenses, PTO, Projects, Resources, and Analytics. You can adjust these at any time in Settings. Ready to complete setup?",
          },
          { speaker: "user", message: "Yes", isPill: true },
          {
            speaker: "cara",
            message:
              "Welcome to C-CORE OS, Meridian Consulting Group. I am here every time you need me. Let's start with something — what matters most right now?",
          },
        ],
      },
      {
        id: "invite-team",
        title: "Invite Team Members",
        roles: ["Admin", "HR"],
        steps: [
          {
            number: 1,
            title: "Navigate to Settings > Team or HR > Add Employee",
          },
          {
            number: 2,
            title: "Enter email addresses for new team members",
            detail:
              "Each person will receive an email invitation to create their account.",
          },
          {
            number: 3,
            title: "Assign their role: Staff, PM, Finance, HR, or Principal",
          },
          {
            number: 4,
            title:
              "Send invites — they receive an email from dataddgroup@gmail.com",
          },
          {
            number: 5,
            title:
              "When they accept, their account is created and they can log in immediately",
          },
          {
            number: 6,
            title: "Complete their employee profile in HR after they join",
          },
        ],
      },
    ],
  },

  // ── 14. Admin Tools ──────────────────────────────────────────────────────────
  {
    id: "admin-tools",
    name: "Admin Tools",
    icon: "▫",
    gradient: "from-purple-900 to-purple-800",
    accent: "border-purple-700",
    overview:
      "Advanced admin capabilities: CARA Insights for usage analytics, Scenario Data Importer for external data ingestion, and Archived Records for full data history.",
    caraGuided: false,
    workflows: [
      {
        id: "cara-insights",
        title: "View CARA Insights",
        roles: ["Admin"],
        steps: [
          {
            number: 1,
            title: "Navigate to Admin > CARA Insights (/admin/cara-insights)",
          },
          {
            number: 2,
            title:
              "View most-used workflows by role: what users tap most often in CARA",
          },
          {
            number: 3,
            title:
              "View drop-off points: which step in each workflow users abandon",
          },
          {
            number: 4,
            title:
              "View most common free-text requests: what users type in the CARA prompt",
          },
          {
            number: 5,
            title: "Review AI-generated improvement suggestions",
            detail:
              "Example: 17 users dropped off at the notes step — consider making it optional.",
          },
          {
            number: 6,
            title:
              "Use insights to refine onboarding, CARA prompts, and module priority",
          },
        ],
      },
      {
        id: "scenario-importer",
        title: "Scenario Data Importer",
        roles: ["Admin", "Principal", "ProjectManager"],
        steps: [
          {
            number: 1,
            title: "Navigate to Admin > Data Importer or /bqe-planner",
          },
          {
            number: 2,
            title:
              "Upload a CSV file with external project, resource, or financial data",
          },
          {
            number: 3,
            title:
              "Map columns to the C-CORE OS data model using the drag-and-drop mapper",
          },
          { number: 4, title: "Import data into the scenario data mart" },
          { number: 5, title: "Run scenario analysis on the imported data" },
          {
            number: 6,
            title:
              "Export results for Power BI, or re-import modeled scenario as a live C-CORE record",
          },
        ],
      },
      {
        id: "archived-records",
        title: "View Archived Records",
        roles: ["Admin"],
        steps: [
          { number: 1, title: "Navigate to Archived Records (/archived)" },
          {
            number: 2,
            title:
              "Filter by record type: Projects, Employees, Expenses, Time Entries",
          },
          { number: 3, title: "View the full details of any archived record" },
          {
            number: 4,
            title: "Click Restore to move a record back to active state",
            detail:
              "Restoring a project makes it available for time entry and resource planning again.",
          },
        ],
        adminNote:
          "Archive-not-delete is a core principle of C-CORE OS. Nothing is ever permanently removed. All records are accessible here, including records from before a Start Fresh operation.",
      },
    ],
  },

  // ── 15. Firm Playbook ─────────────────────────────────────────────────────────
  {
    id: "firm-playbook",
    name: "Firm Playbook",
    icon: "📋",
    gradient: "from-indigo-900 to-indigo-800",
    accent: "border-indigo-700",
    overview:
      "Capture how your firm uses each workflow — custom approval thresholds, SOPs, and process notes that CARA reads to give firm-specific guidance. Navigate to /firm-playbook or Admin > Firm Playbook.",
    caraGuided: true,
    workflows: [
      {
        id: "capture-sop",
        title: "Capture a Firm SOP or Workflow Rule",
        roles: ["Admin", "Principal"],
        backendFn: "saveFirmPlaybookEntry()",
        adminNote:
          "Only Admin and Principal can write to the Firm Playbook. All other roles can read the playbook to understand firm-specific process context.",
        steps: [
          {
            number: 1,
            title:
              "Navigate to Firm Playbook (/firm-playbook) from the sidebar",
          },
          {
            number: 2,
            title: "Click + Add Entry",
          },
          {
            number: 3,
            title: "Select the workflow or module this rule applies to",
            detail:
              "e.g. Expenses, PTO, Time Tracking, Projects, Resource Planning.",
          },
          {
            number: 4,
            title: "Enter the SOP title",
            detail: "Short, descriptive name — e.g. Expense Receipt Policy.",
          },
          {
            number: 5,
            title: "Enter the rule or process description",
            detail:
              "Be specific: amounts, thresholds, approval chains, exceptions. CARA reads this to give context-aware guidance.",
          },
          {
            number: 6,
            title:
              "Select scope: Firm-wide, Role-specific, or Project-specific",
          },
          {
            number: 7,
            title: "Save — CARA uses this entry during relevant workflows",
            detail:
              "Example: If you set 'Expenses over $500 require Finance approval', CARA will mention this when any user submits a large expense.",
          },
        ],
        caraPath: [
          {
            number: 1,
            title:
              "Open CARA and say 'Add a firm rule' or 'Update the playbook'",
          },
          {
            number: 2,
            title:
              "CARA asks: which workflow does this rule apply to? (pill selector)",
          },
          { number: 3, title: "CARA asks: what is the rule? (free text)" },
          {
            number: 4,
            title:
              "CARA asks: who does this apply to? (pill: All, Role, Project)",
          },
          { number: 5, title: "CARA shows preview and asks to confirm" },
          { number: 6, title: "Tap Make It So — saves to canister" },
        ],
        caraConversation: [
          {
            speaker: "cara",
            message:
              "I can help you add a firm rule to the Playbook. Which workflow is this rule for?",
          },
          { speaker: "user", message: "Expenses", isPill: true },
          { speaker: "cara", message: "What is the rule?" },
          {
            speaker: "user",
            message:
              "All expenses over $500 must include a receipt and require Finance approval in addition to manager approval.",
          },
          { speaker: "cara", message: "Who does this apply to?" },
          { speaker: "user", message: "All staff", isPill: true },
          {
            speaker: "cara",
            message:
              "Ready to save: Expense rule — receipts required and Finance approval for expenses over $500. Confirm?",
          },
          { speaker: "user", message: "Make It So", isPill: true },
          {
            speaker: "cara",
            message:
              "Saved to the Firm Playbook. I will mention this threshold whenever a user submits an expense over $500.",
          },
        ],
        inputs: [
          {
            field: "Workflow",
            type: "Select",
            required: true,
            options: "Expenses / PTO / Time / Projects / Resources / General",
            notes: "Which module this rule applies to",
          },
          {
            field: "Title",
            type: "Text",
            required: true,
            options: "Short descriptive name",
            notes: "Shown in the playbook list",
          },
          {
            field: "Rule / SOP",
            type: "Textarea",
            required: true,
            options: "Plain language description",
            notes: "CARA reads this verbatim when relevant",
          },
          {
            field: "Scope",
            type: "Select",
            required: true,
            options: "Firm-wide / Role-specific / Project-specific",
            notes: "Determines who CARA surfaces this rule to",
          },
        ],
      },
      {
        id: "view-playbook",
        title: "View Firm Playbook",
        roles: [
          "Admin",
          "Principal",
          "ProjectManager",
          "HR",
          "Finance",
          "Staff",
        ],
        steps: [
          {
            number: 1,
            title: "Navigate to Firm Playbook (/firm-playbook) from sidebar",
          },
          {
            number: 2,
            title: "Browse entries by module or use the search bar",
          },
          {
            number: 3,
            title: "Expand any entry to read the full SOP or rule",
          },
          {
            number: 4,
            title: "CARA references these rules during guided workflows",
            detail:
              "When you submit an expense that triggers a playbook rule, CARA will mention it before asking you to confirm.",
          },
        ],
        adminNote:
          "The Firm Playbook is read-only for non-Admin roles. New hires benefit most — CARA uses playbook entries to explain firm-specific context they would not otherwise know.",
      },
    ],
  },
];

// ── CARA quick-reference table ─────────────────────────────────────────────────

const CARA_ROLE_PILLS: Array<{
  role: RoleName;
  pills: string[];
  briefing: string;
}> = [
  {
    role: "Staff",
    pills: ["Log Time", "Submit Expense", "Request PTO", "My Schedule"],
    briefing:
      "Opens with: hours logged this week vs target, any missing days, expense status.",
  },
  {
    role: "ProjectManager",
    pills: [
      "Review Approvals (N)",
      "Project Health",
      "Assign Resource",
      "Team Capacity",
    ],
    briefing:
      "Opens with: pending approvals count, projects at risk, team over-allocation flags.",
  },
  {
    role: "Principal",
    pills: [
      "Firm Health Briefing",
      "Review Portfolio",
      "Scenario Analysis",
      "Review Approvals (N)",
    ],
    briefing:
      "Opens with: firm-wide health snapshot, top project risks, pending decision items.",
  },
  {
    role: "Finance",
    pills: [
      "Review Expenses",
      "Record Payments",
      "Financial Analytics",
      "Budget Review",
    ],
    briefing:
      "Opens with: expense approval backlog count, budget variance alerts.",
  },
  {
    role: "HR",
    pills: [
      "Review PTO (N)",
      "Team Capacity",
      "Compliance Flags",
      "Onboard Employee",
    ],
    briefing:
      "Opens with: pending PTO requests, compliance flags, capacity issues.",
  },
  {
    role: "Admin",
    pills: [
      "Firm Health (Firm-wide)",
      "Review Approvals (Firm-wide N)",
      "Manage Team",
      "Settings",
    ],
    briefing:
      "Opens with: firm-wide health snapshot. All counts labeled Firm-wide explicitly.",
  },
];

// ── Main page component ────────────────────────────────────────────────────────

export default function WorkflowGuidePage() {
  const [expandedModules, setExpandedModules] = useState<Set<string>>(
    new Set(["dashboard"]),
  );
  const [activeModule, setActiveModule] = useState<string>("dashboard");
  const [showCaraRef, setShowCaraRef] = useState(false);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const scrollToModule = useCallback((id: string) => {
    const el = sectionRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setExpandedModules((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
    }
  }, []);

  const toggleModule = (id: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveModule(entry.target.id);
          }
        }
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: 0 },
    );
    for (const el of Object.values(sectionRefs.current)) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const totalWorkflows = MODULES.reduce(
    (acc, m) => acc + m.workflows.length,
    0,
  );

  return (
    <div
      className="min-h-screen bg-slate-950 text-slate-100"
      data-ocid="workflow-guide.page"
    >
      {/* ── Hero Header ─────────────────────────────────────────────────────── */}
      <div className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border-b border-slate-800 overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-cyan-500/5 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-indigo-500/5 blur-3xl" />
        </div>

        <div className="relative max-w-screen-xl mx-auto px-6 py-12 md:py-16">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-widest text-cyan-500">
                C-CORE OS
              </span>
              <span className="text-slate-700">·</span>
              <span className="text-xs text-slate-500 uppercase tracking-wider">
                Canonical Reference
              </span>
            </div>
          </div>

          <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">
            <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              Workflow Guide
            </span>
          </h1>
          <p className="mt-3 text-slate-400 text-lg max-w-2xl leading-relaxed">
            The authoritative step-by-step reference for every workflow in
            C-CORE OS. This is the exact spec CARA reads to guide users — every
            module, every role, every step.
          </p>

          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <Zap className="w-3.5 h-3.5" />
              <span className="font-medium">{MODULES.length} Modules</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-medium">
                {totalWorkflows} Workflows Documented
              </span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-medium">
                {MODULES.filter((m) => m.caraGuided).length} CARA-Guided
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCaraRef((v) => !v)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-900/30 border border-cyan-800/40 text-cyan-300 hover:bg-cyan-900/50 transition-colors"
              data-ocid="workflow-guide.cara-ref-toggle"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="font-medium">CARA Role Reference</span>
              {showCaraRef ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            <Link
              to="/dashboard"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 transition-colors"
              data-ocid="workflow-guide.back-link"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="font-medium">Back to App</span>
            </Link>
          </div>

          {/* Role badge legend */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600 font-semibold uppercase tracking-wider mr-1">
              Role Key:
            </span>
            {(Object.keys(ROLE_COLORS) as RoleName[]).map((r) => (
              <RoleBadge key={r} role={r} />
            ))}
          </div>

          {/* CARA role reference panel */}
          {showCaraRef && (
            <div className="mt-6 rounded-2xl border border-cyan-900/40 bg-slate-900/80 overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 bg-cyan-950/60 border-b border-cyan-900/40">
                <Bot className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold text-cyan-300">
                  CARA Role-Aware Pills & Briefings
                </span>
                <span className="ml-2 text-xs text-cyan-600">
                  — what CARA shows each role on open
                </span>
              </div>
              <div className="p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {CARA_ROLE_PILLS.map((entry) => (
                  <div
                    key={entry.role}
                    className="rounded-xl bg-slate-950/60 border border-slate-800 p-4"
                  >
                    <RoleBadge role={entry.role} />
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {entry.pills.map((pill) => (
                        <span
                          key={pill}
                          className="px-2 py-1 rounded-full text-xs bg-slate-800 text-slate-300 border border-slate-700"
                        >
                          {pill}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                      {entry.briefing}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Body: sidebar + content ─────────────────────────────────────────── */}
      <div className="max-w-screen-xl mx-auto flex gap-0 md:gap-8 px-0 md:px-6 py-0 md:py-10">
        {/* ── Sticky Sidebar ────────────────────────────────────────────────── */}
        <aside
          className="hidden md:flex flex-col w-56 flex-shrink-0"
          data-ocid="workflow-guide.sidebar"
        >
          <div className="sticky top-6 space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-600 px-3 mb-3">
              Modules
            </p>
            {MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => scrollToModule(m.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all text-left ${
                  activeModule === m.id
                    ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                }`}
                data-ocid={`workflow-guide.nav.${m.id}`}
              >
                <span className="text-base leading-none opacity-70">
                  {m.icon}
                </span>
                <span className="truncate">{m.name}</span>
                {m.caraGuided && (
                  <span
                    className="ml-auto flex-shrink-0 w-1.5 h-1.5 rounded-full bg-cyan-500 opacity-70"
                    title="CARA guided"
                  />
                )}
              </button>
            ))}
            <div className="pt-4 px-3">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 opacity-70" />
                <span>CARA can guide this</span>
              </div>
            </div>
          </div>
        </aside>

        {/* ── Main content ──────────────────────────────────────────────────── */}
        <main
          className="flex-1 min-w-0 px-4 md:px-0 py-6 md:py-0 space-y-6"
          data-ocid="workflow-guide.content"
        >
          {MODULES.map((module) => {
            const isExpanded = expandedModules.has(module.id);
            return (
              <section
                key={module.id}
                id={module.id}
                ref={(el) => {
                  sectionRefs.current[module.id] = el;
                }}
                className="rounded-2xl border border-slate-800 overflow-hidden"
                data-ocid={`workflow-guide.module.${module.id}`}
              >
                {/* Module header bar */}
                <button
                  type="button"
                  onClick={() => toggleModule(module.id)}
                  className={`w-full flex items-center gap-4 px-6 py-5 text-left bg-gradient-to-r ${module.gradient} hover:brightness-110 transition-all`}
                  data-ocid={`workflow-guide.module.${module.id}.toggle`}
                >
                  <span className="text-2xl opacity-80">{module.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-lg font-bold text-slate-100">
                        {module.name}
                      </h2>
                      {module.caraGuided && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                          <Bot className="w-3 h-3" />
                          CARA Guided
                        </span>
                      )}
                      <span className="text-xs text-slate-400 font-medium">
                        {module.workflows.length} workflow
                        {module.workflows.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <p className="text-slate-400 text-sm mt-1 leading-relaxed hidden sm:block">
                      {module.overview}
                    </p>
                  </div>
                  <div className="flex-shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </button>

                {/* Module body */}
                {isExpanded && (
                  <div className="bg-slate-950/80 px-6 py-6 space-y-4">
                    <p className="text-slate-400 text-sm leading-relaxed sm:hidden">
                      {module.overview}
                    </p>
                    {module.workflows.map((wf) => (
                      <WorkflowCard key={wf.id} wf={wf} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          {/* Footer CTA */}
          <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950 p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto mb-4">
              <Zap className="w-6 h-6 text-cyan-400" />
            </div>
            <h3 className="text-xl font-bold text-slate-100 mb-2">
              Ready to put this into practice?
            </h3>
            <p className="text-slate-400 text-sm mb-5 max-w-md mx-auto">
              Open CARA and tap any workflow pill. She will walk you through
              every step in this guide — no manual required.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm transition-colors"
                data-ocid="workflow-guide.open-app-link"
              >
                Open C-CORE OS
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/firm-playbook"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition-colors border border-slate-700"
                data-ocid="workflow-guide.firm-playbook-link"
              >
                Firm Playbook
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <p className="mt-5 text-xs text-slate-600">
              Questions?{" "}
              <a
                href="mailto:dataddgroup@gmail.com"
                className="text-slate-500 hover:text-slate-300 transition-colors underline underline-offset-2"
              >
                dataddgroup@gmail.com
              </a>
            </p>
          </div>

          {/* Branding */}
          <p className="text-center text-slate-700 text-xs pb-6">
            &copy; {new Date().getFullYear()}. Built with love using{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(
                typeof window !== "undefined" ? window.location.hostname : "",
              )}`}
              className="text-slate-600 hover:text-slate-400 transition-colors"
              target="_blank"
              rel="noopener noreferrer"
            >
              caffeine.ai
            </a>
          </p>
        </main>
      </div>
    </div>
  );
}
