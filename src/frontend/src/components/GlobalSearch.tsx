import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Clock,
  DollarSign,
  FileText,
  FolderKanban,
  PalmtreeIcon,
  Search,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ── Mock data ──────────────────────────────────────────────────────────────

const MOCK_PROJECTS = [
  "Harborview Office Tower",
  "Eastside Mixed-Use Development",
  "Riverwalk Cultural Center",
  "Northgate Tech Campus",
  "Lakeside Residential Complex",
  "Downtown Civic Plaza",
  "Westfield Medical Center",
  "Sunrise School Renovation",
];

const MOCK_INVOICES = [
  "INV-2024-001 – Harborview Tower",
  "INV-2024-002 – Eastside Development",
  "INV-2024-003 – Riverwalk Cultural",
  "INV-2024-004 – Tech Campus Phase 2",
  "INV-2024-005 – Lakeside Residential",
];

const MOCK_EXPENSES = [
  "Research Trip — Q1 Analysis",
  "Client Visit — Eastside Dev",
  "Lab Supplies — Innovation Project",
  "Travel — Field Assessment",
  "Consulting — Regulatory Review",
];

const MOCK_PTO = [
  "Sofia Alvarez — Vacation (Dec 18–25)",
  "Marcus Chen — Personal Leave (Jan 3–5)",
  "Devon Park — Medical (Jan 10–12)",
  "James Wright — PTO (Feb 1–3)",
];

const MOCK_PEOPLE = [
  { name: "Alexandra Reid", title: "System Administrator", avatar: "AR" },
  { name: "Jordan Ellis", title: "Principal & Owner", avatar: "JE" },
  { name: "Marcus Chen", title: "Project Manager", avatar: "MC" },
  { name: "Sofia Alvarez", title: "Senior Consultant", avatar: "SA" },
  { name: "Rachel Torres", title: "Finance Director", avatar: "RT" },
  { name: "Devon Park", title: "HR Manager", avatar: "DP" },
  { name: "James Wright", title: "Associate Consultant", avatar: "JW" },
  { name: "Priya Patel", title: "Research Scientist", avatar: "PP" },
];

// ── Types ──────────────────────────────────────────────────────────────────

type ResultGroup = "projects" | "people" | "invoices" | "expenses" | "pto";

interface SearchResult {
  id: string;
  group: ResultGroup;
  label: string;
  sub?: string;
  route: string;
}

const GROUP_META: Record<
  ResultGroup,
  { label: string; icon: React.ReactNode; color: string }
> = {
  projects: {
    label: "Projects",
    icon: <FolderKanban className="size-3.5" />,
    color: "text-blue-600 bg-blue-50",
  },
  people: {
    label: "People",
    icon: <Users className="size-3.5" />,
    color: "text-violet-600 bg-violet-50",
  },
  invoices: {
    label: "Invoices",
    icon: <FileText className="size-3.5" />,
    color: "text-emerald-600 bg-emerald-50",
  },
  expenses: {
    label: "Expenses",
    icon: <DollarSign className="size-3.5" />,
    color: "text-amber-600 bg-amber-50",
  },
  pto: {
    label: "PTO Requests",
    icon: <PalmtreeIcon className="size-3.5" />,
    color: "text-pink-600 bg-pink-50",
  },
};

const RECENT_KEY = "ccore_recent_searches";
const MAX_RECENT = 5;

function buildAllResults(): SearchResult[] {
  const results: SearchResult[] = [];
  MOCK_PROJECTS.forEach((p, i) =>
    results.push({
      id: `proj-${i}`,
      group: "projects",
      label: p,
      route: "/projects",
    }),
  );
  MOCK_PEOPLE.forEach((p, i) =>
    results.push({
      id: `person-${i}`,
      group: "people",
      label: p.name,
      sub: p.title,
      route: "/team",
    }),
  );
  MOCK_INVOICES.forEach((inv, i) =>
    results.push({
      id: `inv-${i}`,
      group: "invoices",
      label: inv,
      route: "/billing",
    }),
  );
  MOCK_EXPENSES.forEach((exp, i) =>
    results.push({
      id: `exp-${i}`,
      group: "expenses",
      label: exp,
      route: "/expenses",
    }),
  );
  MOCK_PTO.forEach((pto, i) =>
    results.push({
      id: `pto-${i}`,
      group: "pto",
      label: pto,
      route: "/pto",
    }),
  );
  return results;
}

const ALL_RESULTS = buildAllResults();

function fuzzyMatch(text: string, query: string): boolean {
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

function getRecentSearches(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function saveRecentSearch(query: string) {
  const recents = getRecentSearches().filter((r) => r !== query);
  recents.unshift(query);
  localStorage.setItem(
    RECENT_KEY,
    JSON.stringify(recents.slice(0, MAX_RECENT)),
  );
}

// ── Quick Nav items ────────────────────────────────────────────────────────

const QUICK_NAV = [
  {
    label: "Dashboard",
    route: "/dashboard",
    icon: <BarChart3 className="size-3.5" />,
  },
  {
    label: "Projects",
    route: "/projects",
    icon: <FolderKanban className="size-3.5" />,
  },
  {
    label: "Time Entry",
    route: "/time-entry",
    icon: <Clock className="size-3.5" />,
  },
  { label: "Team", route: "/team", icon: <Users className="size-3.5" /> },
];

// ── Component ──────────────────────────────────────────────────────────────

interface GlobalSearchProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearch({ open, onClose }: GlobalSearchProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();

  const results =
    query.trim().length > 0
      ? ALL_RESULTS.filter((r) => fuzzyMatch(r.label, query.trim()))
      : [];

  const grouped = results.reduce(
    (acc, r) => {
      if (!acc[r.group]) acc[r.group] = [];
      acc[r.group].push(r);
      return acc;
    },
    {} as Record<ResultGroup, SearchResult[]>,
  );

  const flatResults = Object.values(grouped).flat();

  const recents = query.trim().length === 0 ? getRecentSearches() : [];

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setQuery("");
      setHighlighted(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const total = query.trim()
        ? flatResults.length
        : recents.length + QUICK_NAV.length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((h) => Math.min(h + 1, total - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (query.trim()) {
          const item = flatResults[highlighted];
          if (item) confirmResult(item.route);
        } else {
          if (highlighted < recents.length) {
            setQuery(recents[highlighted]);
          } else {
            const qn = QUICK_NAV[highlighted - recents.length];
            if (qn) goRoute(qn.route);
          }
        }
      } else if (e.key === "Escape") {
        onClose();
      }
    },
    [query, flatResults, highlighted, recents, onClose],
  );

  function confirmResult(route: string) {
    if (query.trim()) saveRecentSearch(query.trim());
    navigate({ to: route as Parameters<typeof navigate>[0]["to"] });
    onClose();
  }

  function goRoute(route: string) {
    navigate({ to: route as Parameters<typeof navigate>[0]["to"] });
    onClose();
  }

  // Scroll highlighted item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${highlighted}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);

  if (!user) return null;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="gs-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            key="gs-modal"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed z-[201] top-[12%] left-1/2 -translate-x-1/2 w-full max-w-xl mx-auto px-4 md:px-0"
            aria-label="Global search"
          >
            <div className="rounded-2xl border border-border bg-card/95 backdrop-blur-xl shadow-2xl overflow-hidden">
              {/* Search input row */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
                <Search className="size-4 text-muted-foreground shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlighted(0);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Search projects, people, invoices…"
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                  data-ocid="global-search-input"
                  autoComplete="off"
                  spellCheck={false}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Clear search"
                  >
                    <X className="size-4" />
                  </button>
                )}
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-border bg-muted text-[10px] text-muted-foreground font-mono">
                  Esc
                </kbd>
              </div>

              {/* Results list */}
              <div
                ref={listRef}
                className="max-h-[380px] overflow-y-auto overscroll-contain"
              >
                {/* ── Query results ── */}
                {query.trim().length > 0 && (
                  <div>
                    {flatResults.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
                        <Search className="size-8 opacity-60" />
                        <p className="text-sm">
                          No results for{" "}
                          <span className="font-semibold text-foreground">
                            "{query}"
                          </span>
                        </p>
                        <p className="text-xs opacity-70">
                          Try searching for a project, person, or invoice
                        </p>
                      </div>
                    ) : (
                      <div className="p-2">
                        {(
                          Object.entries(grouped) as [
                            ResultGroup,
                            SearchResult[],
                          ][]
                        ).map(([group, items]) => {
                          const meta = GROUP_META[group];
                          const groupStart = flatResults.findIndex(
                            (r) => r.group === group,
                          );
                          return (
                            <div key={group} className="mb-3">
                              {/* Group label */}
                              <div className="flex items-center gap-1.5 px-2 py-1 mb-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${meta.color}`}
                                >
                                  {meta.icon}
                                  {meta.label}
                                </span>
                              </div>
                              {items.map((item, localIdx) => {
                                const globalIdx = groupStart + localIdx;
                                const isHl = highlighted === globalIdx;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    data-idx={globalIdx}
                                    onClick={() => confirmResult(item.route)}
                                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                                      isHl
                                        ? "bg-accent/15 text-foreground"
                                        : "text-foreground hover:bg-muted/50"
                                    }`}
                                    data-ocid={`search-result-${item.id}`}
                                  >
                                    <span className="text-sm font-medium truncate flex-1">
                                      {item.label}
                                    </span>
                                    {item.sub && (
                                      <span className="text-xs text-muted-foreground shrink-0">
                                        {item.sub}
                                      </span>
                                    )}
                                    {isHl && (
                                      <kbd className="text-[10px] text-muted-foreground font-mono">
                                        ↵
                                      </kbd>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Empty query: recents + quick nav ── */}
                {query.trim().length === 0 && (
                  <div className="p-2">
                    {recents.length > 0 && (
                      <div className="mb-3">
                        <p className="px-3 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Recent Searches
                        </p>
                        {recents.map((r, i) => (
                          <button
                            key={r}
                            type="button"
                            data-idx={i}
                            onClick={() => setQuery(r)}
                            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                              highlighted === i
                                ? "bg-accent/15 text-foreground"
                                : "text-foreground hover:bg-muted/50"
                            }`}
                          >
                            <Search className="size-3.5 text-muted-foreground shrink-0" />
                            <span className="text-sm">{r}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div>
                      <p className="px-3 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Quick Navigate
                      </p>
                      {QUICK_NAV.map((qn, i) => {
                        const idx = recents.length + i;
                        const isHl = highlighted === idx;
                        return (
                          <button
                            key={qn.route}
                            type="button"
                            data-idx={idx}
                            onClick={() => goRoute(qn.route)}
                            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                              isHl
                                ? "bg-accent/15 text-foreground"
                                : "text-foreground hover:bg-muted/50"
                            }`}
                          >
                            <span className="text-muted-foreground shrink-0">
                              {qn.icon}
                            </span>
                            <span className="text-sm">{qn.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer hint */}
              <div className="px-4 py-2 border-t border-border flex items-center gap-4 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <kbd className="inline-flex items-center px-1 rounded border border-border bg-muted font-mono">
                    ↑↓
                  </kbd>{" "}
                  navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="inline-flex items-center px-1 rounded border border-border bg-muted font-mono">
                    ↵
                  </kbd>{" "}
                  open
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="inline-flex items-center px-1 rounded border border-border bg-muted font-mono">
                    Esc
                  </kbd>{" "}
                  close
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
