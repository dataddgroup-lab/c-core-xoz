import type { Project } from "@/hooks/useBackend";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface ProjectGanttProps {
  projects: Project[];
}

const DEMO_DATES: Record<
  string,
  { start: string; end: string; progress: number; startPct: number }
> = {
  "proj-1": { start: "Jan '26", end: "Aug '26", progress: 58, startPct: 0 },
  "proj-2": { start: "Mar '26", end: "Sep '26", progress: 35, startPct: 18 },
  "proj-3": { start: "Feb '26", end: "Dec '26", progress: 22, startPct: 9 },
  "proj-4": { start: "Apr '26", end: "Oct '26", progress: 10, startPct: 25 },
  "proj-5": { start: "Nov '25", end: "May '26", progress: 80, startPct: 0 },
};

const PROJECT_COLORS: Record<string, string> = {
  "proj-1": "#2dd4bf",
  "proj-2": "#818cf8",
  "proj-3": "#a78bfa",
  "proj-4": "#4ade80",
  "proj-5": "#f59e0b",
};

/** Returns true if a hex color is considered "light" (needs dark label text). */
function isLightColor(hex: string): boolean {
  const h = hex.replace("#", "");
  const r = Number.parseInt(h.substring(0, 2), 16);
  const g = Number.parseInt(h.substring(2, 4), 16);
  const b = Number.parseInt(h.substring(4, 6), 16);
  // Luminance formula
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55;
}

interface GanttRow {
  name: string;
  id: string;
  offset: number;
  progress: number;
  remaining: number;
  start: string;
  end: string;
  status: string;
  color: string;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: GanttRow }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg text-xs space-y-1.5 min-w-[190px]">
      <div className="font-semibold text-foreground">{d.name}</div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">Progress</span>
        <span
          className="font-bold"
          style={{ color: PROJECT_COLORS[d.id] ?? "#2dd4bf" }}
        >
          {d.progress}%
        </span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">Start</span>
        <span className="font-medium text-foreground">{d.start}</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">End</span>
        <span className="font-medium text-foreground">{d.end}</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">Status</span>
        <span
          className={`font-semibold capitalize ${d.status === "active" ? "text-emerald-600" : d.status === "on_hold" ? "text-amber-600" : "text-muted-foreground"}`}
        >
          {d.status.replace("_", " ")}
        </span>
      </div>
    </div>
  );
}

export default function ProjectGantt({ projects }: ProjectGanttProps) {
  const activeProjects = projects.filter(
    (p) => p.status === "active" || p.status === "on_hold",
  );

  const data: GanttRow[] = activeProjects.map((project) => {
    const dates = DEMO_DATES[project.id] ?? {
      start: "Q1 '26",
      end: "Q4 '26",
      progress: 30,
      startPct: 0,
    };
    const color = PROJECT_COLORS[project.id] ?? "#2dd4bf";
    return {
      name:
        project.name.length > 24
          ? `${project.name.slice(0, 22)}…`
          : project.name,
      id: project.id,
      offset: dates.startPct,
      progress: dates.progress,
      remaining: 100 - dates.startPct - dates.progress,
      start: dates.start,
      end: dates.end,
      status: project.status,
      color,
    };
  });

  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <div className="text-sm font-semibold text-gray-900">
          Project Timeline & Progress
          <span
            className="ml-1.5 text-[11px] font-normal text-gray-400 cursor-help"
            title="Horizontal bars show each project's progress across the planning horizon. Dark fill = completed work; light fill = remaining."
          >
            ℹ
          </span>
        </div>
        <div className="text-xs text-gray-500">
          Based on current project allocations
        </div>
      </div>

      <div style={{ height: Math.max(200, activeProjects.length * 52) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 40, bottom: 0, left: 0 }}
            barCategoryGap="20%"
          >
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: "#6b7280" }}
              tickFormatter={(v) => `${v}%`}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 11, fill: "#111827" }}
              axisLine={false}
              tickLine={false}
              width={130}
            />
            <Tooltip content={<CustomTooltip />} />
            {/* Invisible spacer bar for start offset */}
            <Bar dataKey="offset" stackId="a" fill="transparent" radius={0} />
            {/* Progress bar */}
            <Bar
              dataKey="progress"
              stackId="a"
              radius={[4, 0, 0, 4]}
              animationBegin={0}
              animationDuration={800}
            >
              {data.map((entry) => (
                <Cell key={entry.id} fill={entry.color} fillOpacity={0.9} />
              ))}
              <LabelList
                dataKey="progress"
                position="insideRight"
                formatter={(v: number) => `${v}%`}
                content={(props) => {
                  const {
                    x = 0,
                    y = 0,
                    width = 0,
                    height = 0,
                    value,
                    index,
                  } = props as {
                    x?: number;
                    y?: number;
                    width?: number;
                    height?: number;
                    value?: number;
                    index?: number;
                  };
                  if (value === undefined || index === undefined) return null;
                  const entry = data[index];
                  const barColor = entry?.color ?? "#2dd4bf";
                  const labelFill = isLightColor(barColor)
                    ? "#1e293b"
                    : "#ffffff";
                  if ((width as number) < 28) return null; // too narrow to show label
                  return (
                    <text
                      x={(x as number) + (width as number) - 4}
                      y={(y as number) + (height as number) / 2}
                      textAnchor="end"
                      dominantBaseline="central"
                      fill={labelFill}
                      fontSize={10}
                      fontWeight={700}
                    >
                      {value}%
                    </text>
                  );
                }}
              />
            </Bar>
            {/* Remaining capacity */}
            <Bar
              dataKey="remaining"
              stackId="a"
              radius={[0, 4, 4, 0]}
              fill="#e2e8f0"
              fillOpacity={0.5}
              animationBegin={0}
              animationDuration={800}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3">
        {activeProjects.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className="flex items-center gap-1.5"
          >
            <div
              className="size-2.5 rounded-full"
              style={{ background: PROJECT_COLORS[p.id] ?? "#2dd4bf" }}
            />
            <span className="text-[10px] text-gray-600 font-medium">
              {p.name.split(" ").slice(0, 2).join(" ")}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
