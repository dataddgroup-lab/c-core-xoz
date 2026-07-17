import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import type {
  ComplianceDocStatus,
  ComplianceDocType,
} from "@/contexts/HRContext";
import { useHR } from "@/contexts/HRContext";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";

const NAME_MAP: Record<string, string> = {
  "emp-user-1": "Alexandra Reid",
  "emp-user-2": "Marcus Chen",
  "emp-user-3": "Sofia Alvarez",
};

const DOC_TYPE_LABEL: Record<ComplianceDocType, string> = {
  w4: "W-4",
  i9: "I-9",
  nda: "NDA",
  certification: "Certification",
  contract: "Contract",
  handbook_ack: "Handbook Ack.",
  other: "Other",
};

const STATUS_STYLE: Record<ComplianceDocStatus, string> = {
  active: "bg-success/15 text-success border-success/25",
  expiring_soon: "bg-warning/15 text-warning border-warning/25",
  expired: "bg-destructive/10 text-destructive border-destructive/20",
};

export function HRComplianceTab() {
  const { complianceDocuments, employeeProfiles } = useHR();
  const { user } = useAuth();

  const [filterEmployee, setFilterEmployee] = useState("all");
  const [filterDocType, setFilterDocType] = useState<"all" | ComplianceDocType>(
    "all",
  );
  const [filterStatus, setFilterStatus] = useState<"all" | ComplianceDocStatus>(
    "all",
  );

  const isAdmin = user?.role === "admin";

  const visibleProfiles = isAdmin
    ? employeeProfiles
    : employeeProfiles.filter(
        (ep) => ep.managerId === user?.id || ep.userId === user?.id,
      );

  const visibleIds = new Set(visibleProfiles.map((ep) => ep.id));

  const visibleDocs = complianceDocuments.filter((d) =>
    visibleIds.has(d.employeeId),
  );

  const filtered = visibleDocs.filter((d) => {
    if (filterEmployee !== "all" && d.employeeId !== filterEmployee)
      return false;
    if (filterDocType !== "all" && d.docType !== filterDocType) return false;
    if (filterStatus !== "all" && d.status !== filterStatus) return false;
    return true;
  });

  const expired = visibleDocs.filter((d) => d.status === "expired");
  const expiringSoon = visibleDocs.filter((d) => d.status === "expiring_soon");

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Compliance Documents
        </h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          {visibleDocs.length} total · {expired.length} expired ·{" "}
          {expiringSoon.length} expiring soon
        </p>
      </div>

      {/* Alert Banners */}
      {(expired.length > 0 || expiringSoon.length > 0) && (
        <div className="space-y-2">
          {expired.length > 0 && (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-destructive/8 border border-destructive/20">
              <TriangleAlert className="size-5 text-destructive shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-destructive">
                  {expired.length} expired document
                  {expired.length !== 1 ? "s" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {expired
                    .map(
                      (d) =>
                        `${NAME_MAP[d.employeeId] ?? d.employeeId}: ${DOC_TYPE_LABEL[d.docType]}`,
                    )
                    .join(" · ")}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-destructive/30 text-destructive hover:bg-destructive/10"
                onClick={() => setFilterStatus("expired")}
                data-ocid="btn-filter-expired"
              >
                View All
              </Button>
            </div>
          )}
          {expiringSoon.length > 0 && (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-warning/8 border border-warning/20">
              <AlertTriangle className="size-5 text-warning shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-warning">
                  {expiringSoon.length} expiring soon
                </p>
                <p className="text-xs text-muted-foreground">
                  {expiringSoon
                    .map(
                      (d) =>
                        `${NAME_MAP[d.employeeId] ?? d.employeeId}: ${DOC_TYPE_LABEL[d.docType]}`,
                    )
                    .join(" · ")}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-warning/30 text-warning hover:bg-warning/10"
                onClick={() => setFilterStatus("expiring_soon")}
                data-ocid="btn-filter-expiring"
              >
                View All
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={filterEmployee} onValueChange={setFilterEmployee}>
          <SelectTrigger
            className="h-9 text-xs w-44"
            data-ocid="filter-compliance-employee"
          >
            <SelectValue placeholder="All Employees" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Employees</SelectItem>
            {visibleProfiles.map((ep) => (
              <SelectItem key={ep.id} value={ep.id} className="text-xs">
                {NAME_MAP[ep.id] ?? ep.jobTitle}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filterDocType}
          onValueChange={(v) => setFilterDocType(v as typeof filterDocType)}
        >
          <SelectTrigger
            className="h-9 text-xs w-40"
            data-ocid="filter-compliance-type"
          >
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {(Object.keys(DOC_TYPE_LABEL) as ComplianceDocType[]).map(
              (type) => (
                <SelectItem key={type} value={type} className="text-xs">
                  {DOC_TYPE_LABEL[type]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>

        <Select
          value={filterStatus}
          onValueChange={(v) => setFilterStatus(v as typeof filterStatus)}
        >
          <SelectTrigger
            className="h-9 text-xs w-40"
            data-ocid="filter-compliance-status"
          >
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expiring_soon">Expiring Soon</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
          </SelectContent>
        </Select>

        {(filterEmployee !== "all" ||
          filterDocType !== "all" ||
          filterStatus !== "all") && (
          <Button
            size="sm"
            variant="ghost"
            className="h-9 text-xs text-muted-foreground"
            onClick={() => {
              setFilterEmployee("all");
              setFilterDocType("all");
              setFilterStatus("all");
            }}
            data-ocid="btn-clear-compliance-filters"
          >
            Clear filters
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b border-border">
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Employee
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Doc Type
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  File Name
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Uploaded
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Expiry
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Status
                </th>
                <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc) => {
                const isExpired = doc.status === "expired";
                const isExpiringSoon = doc.status === "expiring_soon";
                return (
                  <tr
                    key={doc.id}
                    className={cn(
                      "border-b border-border/50 last:border-0 hover:bg-muted/20 transition-colors",
                      isExpired && "bg-destructive/3",
                      isExpiringSoon && "bg-warning/3",
                    )}
                  >
                    <td className="px-4 py-3 text-sm font-medium text-foreground whitespace-nowrap">
                      {NAME_MAP[doc.employeeId] ?? doc.employeeId}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {DOC_TYPE_LABEL[doc.docType]}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground/80 max-w-xs truncate">
                      <div className="flex items-center gap-1.5">
                        <FileText
                          className={cn(
                            "size-3.5 shrink-0",
                            isExpired
                              ? "text-destructive"
                              : isExpiringSoon
                                ? "text-warning"
                                : "text-muted-foreground",
                          )}
                        />
                        {doc.fileName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(doc.uploadedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {doc.expiryDate ? (
                        <span
                          className={cn(
                            isExpired
                              ? "text-destructive font-semibold"
                              : isExpiringSoon
                                ? "text-warning font-semibold"
                                : "text-muted-foreground",
                          )}
                        >
                          {new Date(doc.expiryDate).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric", year: "numeric" },
                          )}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">No expiry</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {isExpired || isExpiringSoon ? (
                          <AlertTriangle
                            className={cn(
                              "size-3.5",
                              isExpired ? "text-destructive" : "text-warning",
                            )}
                          />
                        ) : (
                          <CheckCircle2 className="size-3.5 text-success" />
                        )}
                        <Badge
                          className={cn(
                            "text-xs border",
                            STATUS_STYLE[doc.status],
                          )}
                        >
                          {doc.status.replace("_", " ")}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-muted-foreground hover:text-foreground"
                          data-ocid={`btn-view-doc-${doc.id}`}
                        >
                          View
                        </Button>
                        {(isExpired || isExpiringSoon) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-warning/30 text-warning hover:bg-warning/10"
                            data-ocid={`btn-upload-new-${doc.id}`}
                          >
                            Upload New
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <FileText className="size-10 text-muted-foreground/25 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      No documents match your filters
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
