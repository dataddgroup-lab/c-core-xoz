/**
 * CaraSkillPrompts.tsx
 *
 * Skill-based prompt chips for the Cara guide interface.
 * Screen-aware and role-aware — clicking a chip sends the question to Cara AI,
 * switching to AI mode automatically so users get deep, data-aware answers.
 *
 * Architecture: Floats above GuideBar as a collapsible tray. Each chip is a
 * pre-written skill question that opens the Cara AI panel with context.
 */

import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRouterState } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  ClipboardList,
  Clock,
  HelpCircle,
  Layers,
  Lightbulb,
  MessageSquare,
  Receipt,
  RotateCcw,
  Target,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface SkillPrompt {
  id: string;
  label: string;
  icon: React.ReactNode;
  /** Full question text sent to Cara AI when clicked (required if sendsToAI: true) */
  question?: string;
  skill: string;
  /** true = fires to Cara AI panel; false = local answer only */
  sendsToAI: boolean;
  /** Local fallback answer (shown when not in AI mode) */
  answer: string;
  /** optional navigation hint chips shown after local answer */
  actionHints?: Array<{ label: string; href: string }>;
}

// ── Skill Pack Definitions ─────────────────────────────────────────────────────

function getPromptsForRoute(route: string, role: UserRole): SkillPrompt[] {
  const routeKey = route.split("/").slice(0, 3).join("/");

  const routePrompts: Record<string, SkillPrompt[]> = {
    "/dashboard": [
      {
        id: "dash-now",
        label: "What needs my attention right now?",
        icon: <Zap className="size-3.5" />,
        skill: "Workflow",
        sendsToAI: true,
        question:
          "What needs my attention right now? Show me the top priority items based on my role and current firm data.",
        answer:
          "Open Cara AI for a personalised priority list based on your live firm data — unsubmitted hours, over-budget projects, pending approvals, and more.",
      },
      {
        id: "dash-perf",
        label: "How is the firm performing this month?",
        icon: <BarChart3 className="size-3.5" />,
        skill: "Analytics",
        sendsToAI: true,
        question:
          "How is the firm performing this month? Summarise budget health, team utilisation, and any concerns.",
        answer:
          "Cara AI will pull live budget health, active project count, team utilisation, and cash flow signals to give you a complete firm health summary.",
      },
      {
        id: "dash-today",
        label: "What should I do first today?",
        icon: <Target className="size-3.5" />,
        skill: "Workflow",
        sendsToAI: true,
        question:
          "What should I do first today? Give me a prioritised action list for my role.",
        answer:
          "Check the **Critical Alerts** banner, then: (1) Review projects over 80% budget. (2) Process pending approvals. (3) Check your team's unsubmitted hours. Cara AI gives you a role-aware ranked list.",
      },
      {
        id: "dash-kpi",
        label: "What do these KPIs mean?",
        icon: <Lightbulb className="size-3.5" />,
        skill: "Analytics",
        sendsToAI: false,
        answer:
          "Each KPI card shows a key firm metric. **Active Projects** = live portfolio count. **Billable Hours** = hours logged this week. **Budget Health** = % of total portfolio budget spent — green is on track, yellow is watch it, red needs action. Click any card to drill into the detail.",
      },
    ],
    "/projects": [
      {
        id: "proj-risk",
        label: "Which projects need attention?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Projects",
        sendsToAI: true,
        question:
          "Which projects need attention? List any over budget or behind schedule, with specific numbers.",
        answer:
          "Cara AI will scan all active projects and flag those over 80% budget, behind on deliverables, or with resource gaps — with specific project names and percentages.",
        actionHints: [{ label: "Go to Projects", href: "/projects" }],
      },
      {
        id: "proj-health",
        label: "What's our pipeline health?",
        icon: <TrendingUp className="size-3.5" />,
        skill: "Projects",
        sendsToAI: true,
        question:
          "What's our overall project pipeline health? How many are on track vs at risk?",
        answer:
          "Cara AI will summarise your full portfolio — how many projects are healthy, how many are at risk, and the main drivers of any problems.",
      },
      {
        id: "proj-assigned",
        label: "Who is assigned to the most projects?",
        icon: <Users className="size-3.5" />,
        skill: "Resource Planning",
        sendsToAI: true,
        question:
          "Who on the team is assigned to the most projects right now? Any overload risk?",
        answer:
          "Cara AI cross-references your resource allocations and project assignments to identify who is spread thin and where a quality or capacity risk may be building.",
      },
      {
        id: "proj-budget",
        label: "How do I read the budget columns?",
        icon: <CircleDollarSign className="size-3.5" />,
        skill: "Projects",
        sendsToAI: false,
        answer:
          "**Budget** = contract value. **Spent** = hours logged × bill rate + approved expenses. **Remaining** = Budget − Spent. **%** = Spent ÷ Budget. The color bar turns amber above 75% and red above 90%. Click any row to open the **Project Detail Drawer** with a full phase-by-phase breakdown.",
      },
    ],
    "/time-entry": [
      {
        id: "time-unsubmitted",
        label: "Do I have unsubmitted hours?",
        icon: <Clock className="size-3.5" />,
        skill: "Time Tracking",
        sendsToAI: true,
        question:
          "Do I have any unsubmitted time entries? If so, tell me how many and for which weeks.",
        answer:
          "Cara AI checks your live time entry data and tells you exactly which weeks have draft or pending entries, so you can submit before the deadline.",
      },
      {
        id: "time-week",
        label: "How does weekly time entry work?",
        icon: <ClipboardList className="size-3.5" />,
        skill: "Time Tracking",
        sendsToAI: false,
        answer:
          "The weekly grid shows Mon–Sun across the top and your active projects/categories down the left. Click any cell to type in hours. Click a **day header** to open the Day Detail panel for precise hour breakdowns. Locked cells (🔒) have been approved — contact your PM to unlock if you made an error. Submit before Friday.",
      },
      {
        id: "time-lock",
        label: "Why can't I edit some cells?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Time Tracking",
        sendsToAI: false,
        answer:
          "Locked cells have been reviewed and approved by your Project Manager or Finance. Editing approved time changes billing calculations, so it requires a re-approval. Contact your PM or Admin and they can unlock the specific entry for correction.",
      },
    ],
    "/expenses": [
      {
        id: "exp-pending",
        label: "Are there any pending approvals?",
        icon: <Clock className="size-3.5" />,
        skill: "Expenses",
        sendsToAI: true,
        question:
          "Are there any pending expense approvals right now? How many and from whom?",
        answer:
          "Cara AI checks the live expenses store and surfaces any entries awaiting your approval — with submitter names and amounts.",
      },
      {
        id: "exp-submit",
        label: "How do I submit an expense?",
        icon: <Receipt className="size-3.5" />,
        skill: "Expenses",
        sendsToAI: false,
        answer:
          "Click **+ New Expense**, fill in the amount, category, project, and description. Select an approver (usually your PM for project expenses, Finance for firm expenses). Attach a receipt photo — drag and drop or click the attachment area. Once submitted, your approver gets a notification immediately.",
      },
    ],
    "/scenario": [
      {
        id: "scen-create-new",
        label: "Help me create a new Scenario",
        icon: <Target className="size-3.5" />,
        skill: "Scenario Builder",
        sendsToAI: true,
        question:
          "Help me create a new Scenario in the builder. Walk me through it step by step — ask me the questions you need and then build it.",
        answer:
          "Cara will walk you through creating a scenario step by step — asking for the name, goal, projects, and resources, then building it as a draft ready for analysis.",
        actionHints: [{ label: "Open Scenario Builder", href: "/scenario" }],
      },
      {
        id: "scen-which",
        label: "Which scenario should I apply?",
        icon: <Target className="size-3.5" />,
        skill: "Scenario Builder",
        sendsToAI: true,
        question:
          "Which scenario should I apply? Analyse all my saved scenarios by risk score, resource impact, and ROI, and recommend the best one with your reasoning.",
        answer:
          "Cara AI analyses all saved scenarios by risk score, utilisation, skill coverage, and budget impact — then recommends the best option with specific reasoning.",
        actionHints: [{ label: "Open Scenario Builder", href: "/scenario" }],
      },
      {
        id: "scen-conflicts",
        label: "Show me resource conflicts in each scenario",
        icon: <Users className="size-3.5" />,
        skill: "Scenario Builder",
        sendsToAI: true,
        question:
          "Show me resource conflicts across all my scenarios. Who is over-allocated in each scenario, and on which projects?",
        answer:
          "Cara AI cross-references each scenario's allocations against team capacity and names the specific people and projects with conflicts.",
      },
      {
        id: "scen-risk",
        label: "What's the risk breakdown?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Scenario Builder",
        sendsToAI: true,
        question:
          "Give me a detailed risk breakdown for my best scenario. What are the top risk factors and how can I reduce them?",
        answer:
          "The risk score (0–100, lower is better) combines over-allocation severity, deadline pressure, skill gap coverage, budget burn rate, and single-point-of-failure risks. Cara AI explains each factor for your best scenario.",
      },
      {
        id: "scen-compare",
        label: "Compare my top 2 scenarios",
        icon: <BarChart3 className="size-3.5" />,
        skill: "Scenario Builder",
        sendsToAI: true,
        question:
          "Compare my top 2 scenarios side by side. What are the key differences in utilisation, risk, and recommended actions?",
        answer:
          "Cara AI gives you a narrative side-by-side comparison of your top two scenarios — highlighting where they diverge on utilisation, risk profile, and the recommended action for each.",
      },
    ],
    "/bqe-planner": [
      {
        id: "bqe-overalloc",
        label: "Who is over-allocated in this plan?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Scenario Planner",
        sendsToAI: true,
        question:
          "Who is over-allocated in the current Scenario Planner plan? List names, percentages, and which projects are causing it.",
        answer:
          "Cara AI reads the imported allocation data and names every over-allocated resource with their utilisation percentage and the specific projects consuming their capacity.",
        actionHints: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
      },
      {
        id: "bqe-resources-needed",
        label: "What resources are needed right now?",
        icon: <Users className="size-3.5" />,
        skill: "Scenario Planner",
        sendsToAI: true,
        question:
          "What resources are needed right now? Show me over-allocated team members, who has available capacity, and any unresourced projects — be specific with names and hours.",
        answer:
          "Cara AI reads your live resource allocations, computes capacity vs demand per person, and surfaces exactly who is over-committed, who has free hours, and which projects have no one assigned.",
        actionHints: [{ label: "Resource Planning", href: "/resources" }],
      },
      {
        id: "bqe-skills",
        label: "Find skill gaps in my plan",
        icon: <Users className="size-3.5" />,
        skill: "Scenario Planner",
        sendsToAI: true,
        question:
          "Find all skill gaps in my Scenario Planner data. Which activities have no qualified resource assigned, and what skills are missing?",
        answer:
          "Cara AI cross-references every activity's skill tags against resource skill profiles and surfaces activities with no qualified match — naming the missing skills.",
      },
      {
        id: "bqe-capacity",
        label: "What's my total capacity vs demand?",
        icon: <BarChart3 className="size-3.5" />,
        skill: "Scenario Planner",
        sendsToAI: true,
        question:
          "What is the total capacity vs demand in my Scenario Planner? Compute available hours vs allocated hours across all resources.",
        answer:
          "Capacity = Standard Weekly Hours − PTO − Already Allocated Hours. Cara AI computes the aggregate and tells you if you're over or under capacity, and by how many hours.",
      },
      {
        id: "bqe-recs",
        label: "Give me the top 3 recommendations",
        icon: <Lightbulb className="size-3.5" />,
        skill: "Scenario Planner",
        sendsToAI: true,
        question:
          "Give me the top 3 most impactful recommendations for improving my Scenario Planner plan. Be specific with names, hours, and actions.",
        answer:
          "Cara AI surfaces the three highest-impact changes from the plan analysis — specific resource moves, timeline shifts, or skill assignments with names and hour counts.",
      },
    ],
    "/resources": [
      {
        id: "res-overalloc",
        label: "Who needs reassignment this week?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Resource Planning",
        sendsToAI: true,
        question:
          "Who on my team needs reassignment this week? List over-allocated team members with their current load and suggested fixes.",
        answer:
          "Cara AI filters for over-allocated resources and tells you exactly who is over capacity, by how much, and on which projects — with a suggested rebalancing action.",
        actionHints: [{ label: "Go to Resources", href: "/resources" }],
      },
      {
        id: "res-util",
        label: "What's team utilisation?",
        icon: <BarChart3 className="size-3.5" />,
        skill: "Resource Planning",
        sendsToAI: true,
        question:
          "What is the current team utilisation across all resources? Who is under-utilised and who is at risk of burnout?",
        answer:
          "Cara AI computes aggregate utilisation across all resources and flags both ends — who has too much work and who has capacity available for reassignment.",
      },
      {
        id: "res-skills",
        label: "Show skill coverage gaps",
        icon: <Target className="size-3.5" />,
        skill: "Resource Planning",
        sendsToAI: true,
        question:
          "What are the skill coverage gaps across my current resource pool? Which required skills have no qualified team member?",
        answer:
          "Cara AI maps your team's skills against current project and activity requirements and surfaces any skills that are either missing entirely or thinly covered.",
      },
    ],
    "/analytics": [
      {
        id: "anal-revenue",
        label: "What's driving revenue this month?",
        icon: <TrendingUp className="size-3.5" />,
        skill: "Analytics",
        sendsToAI: true,
        question:
          "What's driving revenue this month? Which projects and team members are contributing the most billable hours?",
        answer:
          "Revenue = approved time entries × bill rate + approved invoices. Cara AI identifies which projects and people are generating the most billable work this period.",
      },
      {
        id: "anal-wip",
        label: "What is WIP and why does it matter?",
        icon: <CircleDollarSign className="size-3.5" />,
        skill: "Analytics",
        sendsToAI: false,
        answer:
          "WIP = Work In Progress = hours already worked but not yet billed. High WIP is a cash flow risk — the work is done but the money isn't in. Finance should invoice WIP regularly. The Accounting page shows the full WIP ledger. A healthy firm keeps WIP under 30 days of revenue.",
      },
    ],
    "/team-collab": [
      {
        id: "collab-channel",
        label: "How do channels work?",
        icon: <MessageSquare className="size-3.5" />,
        skill: "Team Collaboration",
        sendsToAI: false,
        answer:
          "Channels are organized conversation threads for your team. Create channels for specific projects, teams, or topics. Post messages, share files, and maintain a shared list of tasks or decisions. Admins and managers can control who has access to each channel via the gear icon.",
      },
    ],
    "/hr": [
      {
        id: "hr-pto",
        label: "How do PTO balances work?",
        icon: <Users className="size-3.5" />,
        skill: "HR",
        sendsToAI: false,
        answer:
          "PTO balances are tracked per employee per PTO type (Vacation, Sick, Personal, etc.). The balance decrements when a PTO request is approved. Balances can be set manually in HR > Employees or accrue automatically based on the policies in Admin > Master Data > PTO Types.",
      },
    ],
    "/billing": [
      {
        id: "bill-invoice",
        label: "How do I generate an invoice?",
        icon: <Receipt className="size-3.5" />,
        skill: "Billing",
        sendsToAI: false,
        answer:
          "Go to **Billing → New Invoice**. Select the client and project, set the billing period, and the system auto-populates approved hours × bill rate plus approved expenses. Review the line items, adjust if needed, and send. The invoice status moves from Draft → Sent → Paid. Overdue invoices appear in the AR Aging section of Accounting.",
      },
    ],
    "/accounting": [
      {
        id: "acct-ar",
        label: "What is AR Aging?",
        icon: <AlertTriangle className="size-3.5" />,
        skill: "Accounting",
        sendsToAI: false,
        answer:
          "AR Aging categorizes your outstanding invoices by how long they've been unpaid: 0–30 days, 31–60 days, 61–90 days, and 90+ days (write-off risk). The 90+ column is your highest-priority collection target. Use the **Send Reminder** button next to any row to notify the client directly.",
      },
    ],
  };

  const defaultPrompts: SkillPrompt[] = [
    {
      id: "default-help",
      label: "What can I do on this screen?",
      icon: <HelpCircle className="size-3.5" />,
      skill: "Navigation",
      sendsToAI: true,
      question:
        "What can I do on this screen? Give me a guided walkthrough of the current page and the best next action for my role.",
      answer:
        "Open the **Cara guide panel** (the bar at the bottom of the screen) for a full explanation of this page, your next recommended actions, and power-user tips.",
    },
    {
      id: "default-navigate",
      label: "How do I get to other modules?",
      icon: <Layers className="size-3.5" />,
      skill: "Navigation",
      sendsToAI: false,
      answer:
        "Use the sidebar on the left (or tap the menu icon on mobile). Your navigation only shows the modules your role has access to and the modules your Admin has enabled. Contact your Admin if you need access to a section you don't see.",
    },
  ];

  const prompts = routePrompts[routeKey] ?? defaultPrompts;

  // Role-filter: hide finance prompts from Staff
  const filtered =
    role === "staff"
      ? prompts.filter(
          (p) => !["acct-ar", "bill-invoice", "anal-revenue"].includes(p.id),
        )
      : prompts;

  return filtered.slice(0, 5);
}

// ── Event bus for sending prompts to Cara AI ─────────────────────────────────
// AppLayout listens for this custom event and switches to AI mode + sends message

export function emitCaraSkillPrompt(question: string) {
  window.dispatchEvent(
    new CustomEvent("cara:skill-prompt", { detail: { question } }),
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function CaraSkillPrompts() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;

  const [isOpen, setIsOpen] = useState(false);
  const [activePromptId, setActivePromptId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  const prompts = useMemo(
    () => (user ? getPromptsForRoute(pathname, user.role) : []),
    [pathname, user],
  );

  const [currentPath, setCurrentPath] = useState(pathname);

  // Reset on route change
  useEffect(() => {
    if (currentPath !== pathname) {
      setCurrentPath(pathname);
      setActivePromptId(null);
      setIsOpen(false);
    }
  }, [currentPath, pathname]);

  const handlePromptSelect = useCallback((prompt: SkillPrompt) => {
    setHistory((h) => (h.includes(prompt.id) ? h : [...h, prompt.id]));

    if (prompt.sendsToAI && prompt.question) {
      // Switch to AI mode and send the question
      emitCaraSkillPrompt(prompt.question);
      setIsOpen(false);
    } else {
      // Show local answer in tray
      setActivePromptId(prompt.id);
    }
  }, []);

  const handleBack = useCallback(() => {
    setActivePromptId(null);
  }, []);

  if (!user || dismissed || prompts.length === 0) return null;

  const activePrompt = prompts.find((p) => p.id === activePromptId) ?? null;

  return (
    <div className="relative" data-ocid="cara-skill-prompts">
      {/* ── Tray toggle bar ─────────────────────────────────────────────── */}
      <button
        type="button"
        data-ocid="cara-skill-prompts.toggle"
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close skill prompts" : "Ask Cara a question"}
        onClick={() => setIsOpen((v) => !v)}
        className="w-full h-9 flex items-center px-4 gap-2.5 border-t border-border bg-background/90 backdrop-blur-sm hover:bg-muted/30 transition-colors duration-200 text-left"
      >
        <MessageSquare className="size-3.5 text-accent flex-shrink-0" />
        <span className="flex-1 text-xs font-medium text-muted-foreground truncate">
          {activePrompt ? (
            <span className="text-foreground">{activePrompt.label}</span>
          ) : (
            <span>
              <span className="hidden sm:inline">Ask Cara · </span>
              {prompts[0]?.label ?? "Skill prompts"}
            </span>
          )}
        </span>
        <span className="hidden sm:flex items-center gap-1 text-[10px] text-muted-foreground/60 bg-muted/40 rounded px-1.5 py-0.5 border border-border font-mono flex-shrink-0">
          {prompts.length} prompts
        </span>
        {isOpen ? (
          <ChevronDown className="size-3.5 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronUp className="size-3.5 text-muted-foreground flex-shrink-0" />
        )}
      </button>

      {/* ── Expandable tray ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="skill-tray"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden border-t border-border bg-card/98 backdrop-blur-lg"
          >
            <AnimatePresence mode="wait">
              {activePrompt ? (
                /* ── Local answer view ─────────────────────────────────── */
                <motion.div
                  key={`answer-${activePrompt.id}`}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="p-4"
                  data-ocid={`cara-skill-prompts.answer.${activePrompt.id}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex-shrink-0 w-6 h-6 rounded-md bg-accent/15 flex items-center justify-center text-accent">
                        {activePrompt.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground leading-tight truncate">
                          {activePrompt.label}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Skill: {activePrompt.skill}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleBack}
                      data-ocid="cara-skill-prompts.back_button"
                      aria-label="Back to prompts"
                      className="flex-shrink-0 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-muted/40"
                    >
                      <RotateCcw className="size-3" />
                      <span className="hidden sm:inline">Back</span>
                    </button>
                  </div>

                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <p className="text-sm text-foreground leading-relaxed">
                      {activePrompt.answer.split("**").map((segment, i) => {
                        const segKey = `seg-${activePrompt.id}-${i}`;
                        return i % 2 === 0 ? (
                          <span key={segKey}>{segment}</span>
                        ) : (
                          <strong
                            key={segKey}
                            className="font-semibold text-foreground"
                          >
                            {segment}
                          </strong>
                        );
                      })}
                    </p>
                  </div>

                  {/* Action hints for local-answer prompts */}
                  {activePrompt.actionHints &&
                    activePrompt.actionHints.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {activePrompt.actionHints.map((hint) => (
                          <a
                            key={hint.href}
                            href={hint.href}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border border-accent/30 text-accent hover:bg-accent/10 transition-colors"
                          >
                            {hint.label}
                          </a>
                        ))}
                      </div>
                    )}

                  {/* Other prompts row */}
                  {prompts.filter((p) => p.id !== activePrompt.id).length >
                    0 && (
                    <div className="mt-3">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-2">
                        More questions
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {prompts
                          .filter((p) => p.id !== activePrompt.id)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handlePromptSelect(p)}
                              data-ocid={`cara-skill-prompts.chip.${p.id}`}
                              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-muted/50 hover:bg-accent/15 hover:text-accent border border-border hover:border-accent/30 text-muted-foreground transition-colors duration-150"
                            >
                              {p.icon}
                              {p.label}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                /* ── Prompt chips ──────────────────────────────────────── */
                <motion.div
                  key="prompts"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.18 }}
                  className="p-3"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-1.5">
                      <MessageSquare className="size-3 text-accent" />
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Ask Cara
                      </span>
                      {!isMobile && (
                        <span className="text-[10px] text-muted-foreground/60 ml-1">
                          · skill-based prompts for this screen
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissed(true)}
                      aria-label="Dismiss skill prompts"
                      data-ocid="cara-skill-prompts.dismiss_button"
                      className="text-muted-foreground/40 hover:text-muted-foreground transition-colors p-1 rounded"
                    >
                      <X className="size-3" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {prompts.map((prompt, idx) => (
                      <motion.button
                        key={prompt.id}
                        type="button"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: idx * 0.04, duration: 0.18 }}
                        onClick={() => handlePromptSelect(prompt)}
                        data-ocid={`cara-skill-prompts.chip.${prompt.id}`}
                        className={[
                          "inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-full border transition-all duration-150",
                          history.includes(prompt.id)
                            ? "bg-primary/10 border-primary/30 text-primary"
                            : prompt.sendsToAI
                              ? "bg-accent/8 hover:bg-accent/15 border-accent/25 hover:border-accent/50 text-accent/80 hover:text-accent"
                              : "bg-card hover:bg-muted/40 border-border hover:border-border text-muted-foreground hover:text-foreground",
                        ].join(" ")}
                      >
                        <span
                          className={
                            history.includes(prompt.id)
                              ? "text-primary"
                              : prompt.sendsToAI
                                ? "text-accent/70"
                                : "text-muted-foreground"
                          }
                        >
                          {prompt.icon}
                        </span>
                        <span className="max-w-[200px] truncate">
                          {prompt.label}
                        </span>
                        {prompt.sendsToAI && (
                          <span className="ml-0.5 text-[8px] opacity-50 font-mono">
                            AI
                          </span>
                        )}
                      </motion.button>
                    ))}
                  </div>

                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHistory([])}
                      className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                    >
                      <RotateCcw className="size-2.5" />
                      Clear history
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
