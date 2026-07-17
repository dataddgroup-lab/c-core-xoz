import type { ResourceAllocation, User } from "@/hooks/useBackend";
import { motion } from "motion/react";
import { useState } from "react";
import {
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

interface HeatmapProps {
  users: User[];
  allocations: ResourceAllocation[];
}

const WEEKS = 8;

function getWeekLabel(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset * 7);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function cellColor(pct: number): string {
  if (pct > 100) return "#ef4444"; // red — only white text here
  if (pct > 85) return "#f59e0b"; // amber — dark text
  if (pct > 60) return "#10b981"; // green — dark text
  if (pct > 0) return "#2dd4bf"; // teal — dark text
  return "#e2e8f0"; // unassigned — dark text
}

/** Returns the correct text color for a cell based on its background.
 *  Only use white text on the red (>100%) background. All others need dark text. */
function cellTextColor(pct: number): string {
  if (pct > 100) return "#ffffff"; // white on red
  return "#1e293b"; // dark slate on amber, green, teal, unassigned
}

function cellLabel(pct: number): string {
  if (pct > 100) return "Over Capacity";
  if (pct > 85) return "Near Limit";
  if (pct > 60) return "Healthy";
  if (pct > 0) return "Underutilized";
  return "No Allocation";
}

interface TooltipPayload {
  x: number;
  y: number;
  pct: number;
  hours: number;
  cap: number;
  name: string;
  week: string;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: TooltipPayload }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg text-xs space-y-1 min-w-[190px]">
      <div className="font-semibold text-foreground">{d.name}</div>
      <div className="text-muted-foreground">Week of {d.week}</div>
      <div className="flex justify-between gap-4 pt-1 border-t border-border">
        <span className="text-muted-foreground">Utilization</span>
        <span className="font-bold num" style={{ color: cellColor(d.pct) }}>
          {d.pct}%
        </span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">Allocated</span>
        <span className="font-medium text-foreground num">{d.hours}h</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">Capacity</span>
        <span className="font-medium text-foreground num">{d.cap}h</span>
      </div>
      <div
        className="text-[10px] font-semibold mt-1 px-2 py-0.5 rounded"
        style={{
          background: `${cellColor(d.pct)}22`,
          color: d.pct > 100 ? "#dc2626" : "#1e293b",
          border: `1px solid ${cellColor(d.pct)}44`,
        }}
      >
        {cellLabel(d.pct)}
      </div>
    </div>
  );
}

export default function UtilizationHeatmap({
  users,
  allocations,
}: HeatmapProps) {
  const [selectedCell, setSelectedCell] = useState<string | null>(null);

  const activeUsers = users.filter((u) =>
    allocations.some((a) => a.userId === u.id),
  );

  const weeks = Array.from({ length: WEEKS }, (_, i) => ({
    label: getWeekLabel(i),
    offset: i,
  }));

  // Build scatter data: each cell = {x: weekIndex, y: userIndex, pct, ...}
  const scatterData: TooltipPayload[] = [];
  activeUsers.forEach((user, userIdx) => {
    const cap = (user.weeklyHours * user.availabilityPct) / 100;
    const allocated = allocations
      .filter((a) => a.userId === user.id)
      .reduce((s, a) => s + a.weeklyCapHours, 0);
    const basePct = cap > 0 ? Math.round((allocated / cap) * 100) : 0;

    weeks.forEach((w, wi) => {
      const jitter =
        ((user.id.charCodeAt(user.id.length - 1) + wi * 7) % 15) - 7;
      const pct = Math.max(0, basePct + jitter);
      const hours = Math.round((cap * pct) / 100);
      scatterData.push({
        x: wi,
        y: userIdx,
        pct,
        hours,
        cap: Math.round(cap),
        name: user.name,
        week: w.label,
      });
    });
  });

  // Y-axis tick formatter
  const yTickFormatter = (v: number) => {
    const u = activeUsers[v];
    return u ? u.name.split(" ")[0] : "";
  };

  // X-axis tick formatter
  const xTickFormatter = (v: number) => weeks[v]?.label ?? "";

  return (
    <div className="space-y-4">
      {/* Header with title and info */}
      <div className="space-y-0.5">
        <div className="text-sm font-semibold text-gray-900">
          Team Utilization by Week
        </div>
        <div className="text-xs text-gray-500">
          Based on current project allocations
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap">
        {[
          { label: "Healthy (60–85%)", color: "#10b981", textColor: "#1e293b" },
          {
            label: "Near Capacity (85–100%)",
            color: "#f59e0b",
            textColor: "#1e293b",
          },
          {
            label: "Over Capacity (>100%)",
            color: "#ef4444",
            textColor: "#ffffff",
          },
          {
            label: "Underutilized (<60%)",
            color: "#2dd4bf",
            textColor: "#1e293b",
          },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-1.5">
            <div
              className="size-3 rounded-sm flex items-center justify-center"
              style={{ background: item.color }}
            />
            <span className="text-[11px] text-gray-700 font-medium">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Grid-based heatmap — recharts ScatterChart for interaction */}
      <div className="overflow-x-auto">
        <div style={{ minWidth: 520 }}>
          <ResponsiveContainer
            width="100%"
            height={activeUsers.length * 44 + 60}
          >
            <ScatterChart
              margin={{ top: 10, right: 10, bottom: 10, left: 60 }}
              data={scatterData}
            >
              <XAxis
                dataKey="x"
                type="number"
                domain={[-0.5, WEEKS - 0.5]}
                ticks={weeks.map((_, i) => i)}
                tickFormatter={xTickFormatter}
                tick={{ fontSize: 10, fill: "#374151" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                dataKey="y"
                type="number"
                domain={[-0.5, activeUsers.length - 0.5]}
                ticks={activeUsers.map((_, i) => i)}
                tickFormatter={yTickFormatter}
                tick={{ fontSize: 11, fill: "#111827" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <ZAxis range={[600, 600]} />
              <Tooltip content={<CustomTooltip />} cursor={false} />
              <Scatter
                data={scatterData}
                shape={(props: {
                  cx?: number;
                  cy?: number;
                  payload?: TooltipPayload;
                }) => {
                  const { cx = 0, cy = 0, payload } = props;
                  if (!payload) return <g />;
                  const cellKey = `${payload.name}-${payload.week}`;
                  const isSelected = selectedCell === cellKey;
                  const color = cellColor(payload.pct);
                  const size = 36;
                  return (
                    <motion.rect
                      key={cellKey}
                      x={cx - size / 2}
                      y={cy - size / 2}
                      width={size}
                      height={size}
                      rx={4}
                      fill={color}
                      fillOpacity={isSelected ? 0.9 : 0.65}
                      stroke={isSelected ? color : "transparent"}
                      strokeWidth={2}
                      initial={{ opacity: 0, scale: 0.5 }}
                      animate={{ opacity: 1, scale: 1 }}
                      onClick={() =>
                        setSelectedCell(isSelected ? null : cellKey)
                      }
                      style={{ cursor: "pointer" }}
                    />
                  );
                }}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Static grid for clarity — FIXED text contrast */}
      <div className="overflow-x-auto">
        <div className="min-w-[520px]">
          <div
            className="grid gap-0.5 mb-1"
            style={{ gridTemplateColumns: `130px repeat(${WEEKS}, 1fr)` }}
          >
            <div className="text-[10px] text-gray-600 font-semibold px-1">
              Team Member
            </div>
            {weeks.map((w) => (
              <div
                key={w.label}
                className="text-[9px] text-gray-600 text-center font-semibold truncate"
              >
                {w.label}
              </div>
            ))}
          </div>
          {activeUsers.map((user) => {
            const cap = (user.weeklyHours * user.availabilityPct) / 100;
            const allocated = allocations
              .filter((a) => a.userId === user.id)
              .reduce((s, a) => s + a.weeklyCapHours, 0);
            const basePct = cap > 0 ? Math.round((allocated / cap) * 100) : 0;
            return (
              <div
                key={user.id}
                className="grid gap-0.5 mb-0.5"
                style={{
                  gridTemplateColumns: `130px repeat(${WEEKS}, 1fr)`,
                }}
              >
                <div className="flex items-center gap-1.5 px-1 py-1">
                  <div className="size-5 rounded-full bg-accent/20 flex items-center justify-center text-[9px] font-bold text-accent shrink-0">
                    {user.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <span className="text-[10px] font-medium text-gray-800 truncate">
                    {user.name.split(" ")[0]}
                  </span>
                </div>
                {weeks.map((w, wi) => {
                  const jitter =
                    ((user.id.charCodeAt(user.id.length - 1) + wi * 7) % 15) -
                    7;
                  const pct = Math.max(0, basePct + jitter);
                  const color = cellColor(pct);
                  const textColor = cellTextColor(pct);
                  return (
                    <motion.div
                      key={`${user.id}-w${wi}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: wi * 0.03 + 0.1 }}
                      title={`${user.name} week of ${w.label}: ${pct}%`}
                      className="rounded-sm py-1 text-center text-[9px] font-bold cursor-default"
                      style={{
                        background: `${color}${pct > 0 ? "cc" : "33"}`,
                        color: pct > 0 ? textColor : "#6b7280",
                      }}
                    >
                      {pct > 0 ? `${pct}%` : "—"}
                    </motion.div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
