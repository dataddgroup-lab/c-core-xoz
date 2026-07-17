/**
 * DemoAnalyticsTab.tsx
 *
 * Admin-only settings tab showing demo user analytics from the canister.
 * Calls getDemoAnalyticsSummary + listDemoSessions via useBackendService.
 * "Reset Demo Data" and "Export CSV" are the two primary actions.
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import {
  type DemoAnalyticsSummary,
  type DemoSession,
  useBackendService,
} from "@/hooks/useBackendService";
import {
  Activity,
  Download,
  Loader2,
  RefreshCcw,
  Trash2,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// ── helpers ───────────────────────────────────────────────────────────────────

function fmtBigInt(n: bigint | undefined): string {
  if (n === undefined) return "—";
  return Number(n).toLocaleString();
}

function fmtTs(n: bigint | undefined): string {
  if (!n) return "—";
  const ms = Number(n) > 1e15 ? Number(n) / 1_000_000 : Number(n);
  return new Date(ms).toLocaleString();
}

function exportCSV(sessions: DemoSession[]): void {
  const header =
    "Session ID,User ID,Firm ID,Started At,Last Active,Page Count,Action Count,Features\n";
  const rows = sessions
    .map((s) =>
      [
        s.id,
        s.userId,
        s.firmId,
        fmtTs(s.startedAt),
        fmtTs(s.lastActiveAt),
        fmtBigInt(s.pageCount),
        fmtBigInt(s.actionCount),
        `"${s.featuresExplored.join(", ")}"`,
      ].join(","),
    )
    .join("\n");
  const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `demo-analytics-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function DemoAnalyticsTab() {
  const { user } = useAuth();
  const { getDemoAnalyticsSummary, listDemoSessions, nukeAllDemoData } =
    useBackendService();

  const [summary, setSummary] = useState<DemoAnalyticsSummary | null>(null);
  const [sessions, setSessions] = useState<DemoSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const firmId = user?.firmId ?? "firm-1";

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [s, sess] = await Promise.all([
        getDemoAnalyticsSummary(firmId),
        listDemoSessions(firmId),
      ]);
      setSummary(s);
      setSessions(sess ?? []);
    } catch {
      toast.error("Could not load demo analytics");
    } finally {
      setLoading(false);
    }
  }, [user, firmId, getDemoAnalyticsSummary, listDemoSessions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReset = async () => {
    setResetting(true);
    try {
      const result = await nukeAllDemoData(firmId, user?.role ?? "admin");
      if (result.success) {
        toast.success("Demo data cleared");
        setSummary(null);
        setSessions([]);
      } else {
        toast.error(result.message);
      }
    } finally {
      setResetting(false);
      setConfirmReset(false);
    }
  };

  return (
    <TabsContent value="demo-analytics" className="space-y-6 max-w-4xl">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Demo Analytics
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track how demo users explore the app. Data is stored separately from
            production.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            data-ocid="demo-analytics.refresh_button"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCcw className="size-3.5" />
            )}
            <span className="ml-1.5">Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportCSV(sessions)}
            disabled={sessions.length === 0}
            data-ocid="demo-analytics.export_button"
          >
            <Download className="size-3.5 mr-1.5" />
            Export CSV
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setConfirmReset(true)}
            data-ocid="demo-analytics.reset_button"
          >
            <Trash2 className="size-3.5 mr-1.5" />
            Reset Demo Data
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      {loading && !summary ? (
        <div className="flex items-center justify-center h-32 text-muted-foreground">
          <Loader2 className="size-5 animate-spin mr-2" />
          Loading analytics…
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="border-border/60">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wide font-medium flex items-center gap-1.5">
                  <Activity className="size-3.5 text-accent" />
                  Total Sessions
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-2xl font-bold font-mono text-foreground">
                  {fmtBigInt(summary.totalSessions)}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border/60">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wide font-medium flex items-center gap-1.5">
                  <Users className="size-3.5 text-primary" />
                  Unique Users
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-2xl font-bold font-mono text-foreground">
                  {fmtBigInt(summary.uniqueUsers)}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border/60">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wide font-medium flex items-center gap-1.5">
                  <Activity className="size-3.5 text-orange-500" />
                  Total Interactions
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-2xl font-bold font-mono text-foreground">
                  {fmtBigInt(summary.totalEvents)}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border/60">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wide font-medium">
                  Top Features
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-2xl font-bold font-mono text-foreground">
                  {summary.featuresExplored.length}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Top pages */}
          {summary.topPages.length > 0 && (
            <Card className="border-border/60">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Most Visited Pages
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="flex flex-wrap gap-2">
                  {summary.topPages.slice(0, 10).map(([page, count]) => (
                    <Badge
                      key={page}
                      variant="secondary"
                      className="text-xs font-mono"
                    >
                      {page} × {fmtBigInt(count)}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Features explored */}
          {summary.featuresExplored.length > 0 && (
            <Card className="border-border/60">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Features Explored
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="flex flex-wrap gap-2">
                  {summary.featuresExplored.map((f) => (
                    <Badge key={f} variant="outline" className="text-xs">
                      {f}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <Card
          className="border-dashed border-border/60"
          data-ocid="demo-analytics.empty_state"
        >
          <CardContent className="flex flex-col items-center justify-center py-12 gap-2 text-center">
            <Activity className="size-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              No demo analytics data yet.
            </p>
            <p className="text-xs text-muted-foreground/60">
              Demo events are tracked when users with the "demo" or
              "demo_viewer" role interact with CARA.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Sessions table */}
      {sessions.length > 0 && (
        <Card className="border-border/60">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-foreground">
              Demo Sessions ({sessions.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-border/60">
                    <TableHead className="text-xs pl-4">User ID</TableHead>
                    <TableHead className="text-xs">Started</TableHead>
                    <TableHead className="text-xs text-right">Pages</TableHead>
                    <TableHead className="text-xs text-right">
                      Actions
                    </TableHead>
                    <TableHead className="text-xs">Features</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s, i) => (
                    <TableRow
                      key={s.id}
                      className="border-border/40"
                      data-ocid={`demo-analytics.session.${i + 1}`}
                    >
                      <TableCell className="pl-4 text-xs font-mono text-muted-foreground max-w-[120px] truncate">
                        {s.userId}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {fmtTs(s.startedAt)}
                      </TableCell>
                      <TableCell className="text-xs text-right font-mono">
                        {fmtBigInt(s.pageCount)}
                      </TableCell>
                      <TableCell className="text-xs text-right font-mono">
                        {fmtBigInt(s.actionCount)}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {s.featuresExplored.slice(0, 3).map((f) => (
                            <Badge
                              key={f}
                              variant="secondary"
                              className="text-[10px] py-0"
                            >
                              {f}
                            </Badge>
                          ))}
                          {s.featuresExplored.length > 3 && (
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0"
                            >
                              +{s.featuresExplored.length - 3}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirm reset dialog */}
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent
          className="max-w-sm"
          data-ocid="demo-analytics.reset_dialog"
        >
          <DialogHeader>
            <DialogTitle className="text-base">Reset Demo Data?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete all demo analytics sessions and events
            for this firm. Production data is not affected.
          </p>
          <div className="flex gap-2 mt-2">
            <Button
              variant="destructive"
              className="flex-1"
              onClick={handleReset}
              disabled={resetting}
              data-ocid="demo-analytics.confirm_button"
            >
              {resetting ? (
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
              ) : (
                <Trash2 className="size-3.5 mr-1.5" />
              )}
              Yes, delete all
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setConfirmReset(false)}
              disabled={resetting}
              data-ocid="demo-analytics.cancel_button"
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </TabsContent>
  );
}
