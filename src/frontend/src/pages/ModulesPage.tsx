import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  MODULE_DEFINITIONS,
  type ModuleDefinition,
  useModules,
} from "@/contexts/ModulesContext";
import AppLayout from "@/layouts/AppLayout";
import {
  BarChart3,
  BookOpen,
  Clock,
  FolderOpen,
  Grid3X3,
  Heart,
  LineChart,
  Lock,
  MessageSquare,
  Sparkles,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// ── Icon map ─────────────────────────────────────────────────────────────────

const MODULE_ICONS: Record<string, ReactNode> = {
  core: <Users className="size-5" />,
  time_expense: <Clock className="size-5" />,
  hr_pto: <Heart className="size-5" />,
  projects: <FolderOpen className="size-5" />,
  resource_planning: <BarChart3 className="size-5" />,
  scenario_builder: <Sparkles className="size-5" />,
  billing: <Grid3X3 className="size-5" />,
  accounting: <BookOpen className="size-5" />,
  analytics: <LineChart className="size-5" />,
  team_collab: <MessageSquare className="size-5" />,
};

// ── Dependency Graph SVG nodes & edges ───────────────────────────────────────

interface NodeLayout {
  id: string;
  x: number; // center x (%)
  y: number; // center y (px from top)
  width: number; // px
  height: number; // px
}

const NODE_LAYOUTS: NodeLayout[] = [
  // Row 0 — Core
  { id: "core", x: 50, y: 40, width: 140, height: 52 },
  // Row 1
  { id: "time_expense", x: 18, y: 130, width: 140, height: 52 },
  { id: "hr_pto", x: 35, y: 130, width: 130, height: 52 },
  { id: "projects", x: 55, y: 130, width: 130, height: 52 },
  { id: "team_collab", x: 76, y: 130, width: 150, height: 52 },
  // Row 2
  { id: "billing", x: 20, y: 230, width: 160, height: 52 },
  { id: "resource_planning", x: 55, y: 230, width: 170, height: 52 },
  { id: "analytics", x: 80, y: 230, width: 170, height: 52 },
  // Row 3
  { id: "accounting", x: 20, y: 330, width: 150, height: 52 },
  { id: "scenario_builder", x: 55, y: 330, width: 170, height: 52 },
];

interface Edge {
  from: string;
  to: string;
}

const EDGES: Edge[] = [
  { from: "core", to: "time_expense" },
  { from: "core", to: "hr_pto" },
  { from: "core", to: "projects" },
  { from: "core", to: "team_collab" },
  { from: "time_expense", to: "projects" },
  { from: "projects", to: "billing" },
  { from: "projects", to: "resource_planning" },
  { from: "projects", to: "analytics" },
  { from: "time_expense", to: "billing" },
  { from: "time_expense", to: "analytics" },
  { from: "billing", to: "accounting" },
  { from: "billing", to: "analytics" },
  { from: "resource_planning", to: "scenario_builder" },
  { from: "projects", to: "scenario_builder" },
];

function getNodeCenter(
  node: NodeLayout,
  containerWidth: number,
): { cx: number; cy: number } {
  return {
    cx: (node.x / 100) * containerWidth,
    cy: node.y + node.height / 2,
  };
}

function DependencyGraph({
  onNodeClick,
}: {
  onNodeClick: (id: string) => void;
}) {
  const { isModuleEnabled } = useModules();
  const containerRef = useRef<SVGSVGElement>(null);
  const [containerWidth, setContainerWidth] = useState(800);

  useEffect(() => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      setContainerWidth(entries[0].contentRect.width);
    });
    obs.observe(el);
    setContainerWidth(el.getBoundingClientRect().width);
    return () => obs.disconnect();
  }, []);

  const svgHeight = 410;

  return (
    <div className="w-full relative">
      <svg
        ref={containerRef}
        width="100%"
        height={svgHeight}
        className="overflow-visible"
        role="img"
        aria-label="Module dependency diagram showing relationships between modules"
      >
        {/* Edges */}
        {EDGES.map((edge) => {
          const fromNode = NODE_LAYOUTS.find((n) => n.id === edge.from);
          const toNode = NODE_LAYOUTS.find((n) => n.id === edge.to);
          if (!fromNode || !toNode) return null;
          const from = getNodeCenter(fromNode, containerWidth);
          const to = getNodeCenter(toNode, containerWidth);
          const fromEnabled = isModuleEnabled(edge.from);
          const toEnabled = isModuleEnabled(edge.to);
          const bothEnabled = fromEnabled && toEnabled;
          // Bezier control points
          const my = (from.cy + to.cy) / 2;
          const d = `M ${from.cx} ${from.cy + 26} C ${from.cx} ${my + 10}, ${to.cx} ${my - 10}, ${to.cx} ${to.cy - 26}`;
          return (
            <path
              key={`${edge.from}-${edge.to}`}
              d={d}
              fill="none"
              stroke={
                bothEnabled ? "oklch(0.55 0.18 200)" : "oklch(0.75 0.01 240)"
              }
              strokeWidth={bothEnabled ? 2 : 1.5}
              strokeDasharray={bothEnabled ? "none" : "5,4"}
              opacity={bothEnabled ? 0.8 : 0.35}
              markerEnd={
                bothEnabled ? "url(#arrow-active)" : "url(#arrow-muted)"
              }
            />
          );
        })}

        {/* Arrow markers */}
        <defs>
          <marker
            id="arrow-active"
            markerWidth="8"
            markerHeight="8"
            refX="4"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L0,6 L8,3 z" fill="oklch(0.55 0.18 200)" />
          </marker>
          <marker
            id="arrow-muted"
            markerWidth="8"
            markerHeight="8"
            refX="4"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L0,6 L8,3 z" fill="oklch(0.75 0.01 240)" />
          </marker>
        </defs>

        {/* Nodes */}
        {NODE_LAYOUTS.map((node) => {
          const def = MODULE_DEFINITIONS.find((m) => m.id === node.id);
          if (!def) return null;
          const cx = (node.x / 100) * containerWidth;
          const x = cx - node.width / 2;
          const enabled = isModuleEnabled(node.id);
          const isCore = def.alwaysOn;

          let fillColor = "oklch(0.96 0.007 240)";
          let strokeColor = "oklch(0.85 0.008 240)";
          let textColor = "oklch(0.4 0.015 240)";
          if (isCore) {
            fillColor = "oklch(0.88 0.12 75)";
            strokeColor = "oklch(0.75 0.16 75)";
            textColor = "oklch(0.25 0.08 75)";
          } else if (enabled) {
            fillColor = "oklch(0.28 0.04 240)";
            strokeColor = "oklch(0.55 0.18 200)";
            textColor = "oklch(0.88 0.06 200)";
          }

          return (
            <g
              key={node.id}
              onClick={() => !isCore && onNodeClick(node.id)}
              onKeyDown={(e) => {
                if (!isCore && (e.key === "Enter" || e.key === " "))
                  onNodeClick(node.id);
              }}
              style={{ cursor: isCore ? "default" : "pointer" }}
              role={isCore ? undefined : "button"}
              tabIndex={isCore ? undefined : 0}
              aria-label={`${def.name} — ${enabled ? "enabled" : "disabled"}`}
              data-ocid={`modules.graph.node.${node.id}`}
            >
              <rect
                x={x}
                y={node.y}
                width={node.width}
                height={node.height}
                rx={10}
                ry={10}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={enabled ? 2 : 1.5}
                style={{
                  filter: enabled
                    ? "drop-shadow(0 2px 6px rgba(0,100,200,0.12))"
                    : "none",
                }}
              />
              {/* Status dot */}
              <circle
                cx={x + node.width - 12}
                cy={node.y + 12}
                r={4}
                fill={
                  isCore
                    ? "oklch(0.6 0.2 75)"
                    : enabled
                      ? "oklch(0.55 0.22 145)"
                      : "oklch(0.7 0.01 240)"
                }
              />
              {/* Module name */}
              <text
                x={cx}
                y={node.y + 24}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fontFamily="var(--font-display), sans-serif"
                fill={textColor}
              >
                {def.name.length > 18 ? `${def.name.slice(0, 17)}…` : def.name}
              </text>
              {/* Status label */}
              <text
                x={cx}
                y={node.y + 40}
                textAnchor="middle"
                fontSize={10}
                fill={
                  isCore
                    ? "oklch(0.45 0.1 75)"
                    : enabled
                      ? "oklch(0.65 0.18 200)"
                      : "oklch(0.55 0.01 240)"
                }
                fontFamily="var(--font-mono), monospace"
              >
                {isCore ? "ALWAYS ON" : enabled ? "● ENABLED" : "○ DISABLED"}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex items-center gap-5 mt-2 px-2">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[oklch(0.55_0.22_145)]" />
          <span className="text-xs text-muted-foreground">Enabled</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[oklch(0.7_0.01_240)]" />
          <span className="text-xs text-muted-foreground">Disabled</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[oklch(0.6_0.2_75)]" />
          <span className="text-xs text-muted-foreground">
            Core (always on)
          </span>
        </div>
        <div className="flex items-center gap-3 ml-4">
          <svg width="32" height="10" aria-hidden="true" focusable="false">
            <line
              x1="0"
              y1="5"
              x2="24"
              y2="5"
              stroke="oklch(0.55 0.18 200)"
              strokeWidth="2"
            />
            <polygon points="24,2 32,5 24,8" fill="oklch(0.55 0.18 200)" />
          </svg>
          <span className="text-xs text-muted-foreground">
            Active dependency
          </span>
        </div>
        <div className="flex items-center gap-3">
          <svg width="32" height="10" aria-hidden="true" focusable="false">
            <line
              x1="0"
              y1="5"
              x2="24"
              y2="5"
              stroke="oklch(0.75 0.01 240)"
              strokeWidth="1.5"
              strokeDasharray="4,3"
            />
            <polygon points="24,2 32,5 24,8" fill="oklch(0.75 0.01 240)" />
          </svg>
          <span className="text-xs text-muted-foreground">Inactive</span>
        </div>
      </div>
    </div>
  );
}

// ── Confirm disable modal ────────────────────────────────────────────────────

function ConfirmDisableModal({
  moduleId,
  dependents,
  onConfirm,
  onCancel,
}: {
  moduleId: string;
  dependents: string[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
  const depDefs = dependents
    .map((id) => MODULE_DEFINITIONS.find((m) => m.id === id))
    .filter(Boolean) as ModuleDefinition[];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-ocid="modules.confirm_dialog"
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        aria-hidden="true"
      />
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="relative bg-card border border-border rounded-2xl shadow-2xl p-6 max-w-md w-full z-10"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center justify-center size-10 rounded-full bg-destructive/15 shrink-0">
            <span className="text-destructive text-lg">⚠</span>
          </div>
          <div>
            <h3 className="font-display font-bold text-foreground text-base">
              Disable {def?.name}?
            </h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              This will also disable {depDefs.length} dependent module
              {depDefs.length !== 1 ? "s" : ""}.
            </p>
          </div>
        </div>

        {depDefs.length > 0 && (
          <div className="bg-destructive/8 border border-destructive/20 rounded-xl p-3 mb-4 space-y-1.5">
            <p className="text-xs font-semibold text-destructive uppercase tracking-wide mb-2">
              Will also be disabled:
            </p>
            {depDefs.map((d) => (
              <div key={d.id} className="flex items-center gap-2">
                <span className="text-destructive/70">
                  {MODULE_ICONS[d.id]}
                </span>
                <span className="text-sm text-foreground font-medium">
                  {d.name}
                </span>
              </div>
            ))}
          </div>
        )}

        <p className="text-sm text-muted-foreground mb-5">
          These changes will affect team navigation immediately. You can
          re-enable modules at any time.
        </p>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            data-ocid="modules.confirm_dialog.cancel_button"
            className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-muted/40 transition-colors"
          >
            Keep Enabled
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-ocid="modules.confirm_dialog.confirm_button"
            className="flex-1 px-4 py-2.5 rounded-xl bg-destructive text-white text-sm font-semibold hover:bg-destructive/90 transition-colors"
          >
            Disable Module
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ── Module Card ──────────────────────────────────────────────────────────────

function ModuleCard({
  def,
  index,
  onToggleRequest,
}: {
  def: ModuleDefinition;
  index: number;
  onToggleRequest: (id: string) => void;
}) {
  const { isModuleEnabled, getRequirements } = useModules();
  const enabled = isModuleEnabled(def.id);
  const reqsMissing = getRequirements(def.id);

  const requiresDefs = def.requires
    .map((id) => MODULE_DEFINITIONS.find((m) => m.id === id))
    .filter(Boolean) as ModuleDefinition[];

  const dependentsDefs = MODULE_DEFINITIONS.filter((m) =>
    m.requires.includes(def.id),
  );

  function handleToggle() {
    if (def.alwaysOn) return;
    if (!enabled && reqsMissing.length > 0) {
      const missing = reqsMissing
        .map((id) => MODULE_DEFINITIONS.find((m) => m.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      toast.error(`Enable ${missing} first to activate ${def.name}`);
      return;
    }
    onToggleRequest(def.id);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      data-ocid={`modules.card.${def.id}`}
      className={[
        "relative rounded-2xl border p-5 flex flex-col gap-3 transition-all duration-200",
        def.alwaysOn
          ? "bg-[oklch(0.97_0.04_75)] border-[oklch(0.85_0.12_75)] shadow-sm"
          : enabled
            ? "bg-card border-accent/30 shadow-sm hover:border-accent/60 hover:shadow-md"
            : "bg-muted/30 border-border opacity-60",
      ].join(" ")}
    >
      {/* Header row */}
      <div className="flex items-start gap-3">
        <div
          className={[
            "flex items-center justify-center size-10 rounded-xl shrink-0",
            def.alwaysOn
              ? "bg-[oklch(0.88_0.12_75)] text-[oklch(0.3_0.1_75)]"
              : enabled
                ? "bg-accent/15 text-accent"
                : "bg-muted/50 text-muted-foreground",
          ].join(" ")}
        >
          {MODULE_ICONS[def.id]}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display font-bold text-foreground text-sm">
              {def.name}
            </h3>
            {def.alwaysOn && (
              <Badge
                variant="outline"
                className="text-[10px] border-[oklch(0.75_0.16_75)] text-[oklch(0.4_0.1_75)] bg-[oklch(0.96_0.06_75)]"
              >
                Always Active
              </Badge>
            )}
            {!def.alwaysOn && !enabled && (
              <Badge
                variant="outline"
                className="text-[10px] text-muted-foreground"
              >
                Disabled
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {def.description}
          </p>
        </div>

        {/* Toggle or lock */}
        <div className="shrink-0 ml-1">
          {def.alwaysOn ? (
            <div
              className="flex items-center justify-center size-8 rounded-lg bg-[oklch(0.88_0.12_75)]"
              title="Core module — always active"
            >
              <Lock className="size-3.5 text-[oklch(0.4_0.1_75)]" />
            </div>
          ) : (
            <Switch
              checked={enabled}
              onCheckedChange={handleToggle}
              data-ocid={`modules.toggle.${def.id}`}
              aria-label={`${enabled ? "Disable" : "Enable"} ${def.name}`}
            />
          )}
        </div>
      </div>

      {/* Requires badges */}
      {requiresDefs.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            Requires:
          </span>
          {requiresDefs.map((r) => (
            <span
              key={r.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/60 border border-border text-[10px] text-muted-foreground"
            >
              {r.name}
            </span>
          ))}
        </div>
      )}

      {/* Used by badges */}
      {dependentsDefs.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            Used by:
          </span>
          {dependentsDefs.map((d) => (
            <span
              key={d.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/10 border border-accent/25 text-[10px] text-accent"
            >
              {d.name}
            </span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function ModulesPage() {
  const { toggleModule, getDependencyChain, isModuleEnabled } = useModules();
  const [confirmModuleId, setConfirmModuleId] = useState<string | null>(null);
  const [pendingDependents, setPendingDependents] = useState<string[]>([]);

  function handleToggleRequest(moduleId: string) {
    const enabled = isModuleEnabled(moduleId);
    if (enabled) {
      // Disabling: check for dependents
      const chain = getDependencyChain(moduleId);
      if (chain.length > 0) {
        setConfirmModuleId(moduleId);
        setPendingDependents(chain);
        return;
      }
    }
    // Enabling or disabling with no dependents — do it immediately
    toggleModule(moduleId);
    toast.success("Module settings updated — navigation has been refreshed", {
      duration: 3500,
    });
  }

  function handleConfirm() {
    if (!confirmModuleId) return;
    toggleModule(confirmModuleId);
    setConfirmModuleId(null);
    setPendingDependents([]);
    toast.success("Module settings updated — navigation has been refreshed", {
      duration: 3500,
    });
  }

  function handleCancel() {
    setConfirmModuleId(null);
    setPendingDependents([]);
  }

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-8 space-y-8">
          {/* Page header */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <div className="flex items-center gap-3 mb-2">
              <div className="flex items-center justify-center size-10 rounded-xl bg-accent/15 text-accent">
                <Grid3X3 className="size-5" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-foreground">
                  Module Configuration
                </h1>
                <p className="text-sm text-muted-foreground">
                  Customize which features are active for your firm — changes
                  take effect immediately
                </p>
              </div>
            </div>
          </motion.div>

          {/* Section 1: Dependency Graph */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.35 }}
            className="bg-card border border-border rounded-2xl p-6 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-1">
              <h2 className="font-display font-semibold text-foreground text-base">
                Dependency Graph
              </h2>
              <Badge variant="outline" className="text-[10px]">
                Interactive — click nodes to toggle
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mb-5">
              Modules flow top to bottom — a module requires everything
              connected above it. Disabling a parent automatically disables its
              children.
            </p>
            <DependencyGraph onNodeClick={handleToggleRequest} />
          </motion.div>

          {/* Section 2: Module Cards */}
          <div>
            <h2 className="font-display font-semibold text-foreground text-base mb-4">
              Module Controls
            </h2>
            <div
              className="grid gap-4"
              style={{
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              }}
            >
              {MODULE_DEFINITIONS.map((def, index) => (
                <ModuleCard
                  key={def.id}
                  def={def}
                  index={index}
                  onToggleRequest={handleToggleRequest}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Confirm disable modal */}
      <AnimatePresence>
        {confirmModuleId && (
          <ConfirmDisableModal
            moduleId={confirmModuleId}
            dependents={pendingDependents}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
          />
        )}
      </AnimatePresence>
    </AppLayout>
  );
}
