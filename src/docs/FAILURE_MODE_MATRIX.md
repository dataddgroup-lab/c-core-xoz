# Failure-Mode & Mitigation Matrix

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Operations Reference Document

---

## 1. Matrix Overview

This matrix provides a complete failure mode analysis for all 17 identified threats from the Threat Model. For each failure mode, it defines:
- **Detection Method**: How the failure is identified (automated or manual)
- **Automated Response**: What the system does automatically
- **Manual Response**: What on-call engineers must do
- **RTO**: Recovery Time Objective — maximum acceptable time to restore service
- **RPO**: Recovery Point Objective — maximum acceptable data loss window
- **Residual Risk**: Risk level after all mitigations are applied

### SLA Targets
- **Critical systems RTO**: ≤ 5 minutes
- **Non-critical systems RTO**: ≤ 30 minutes
- **All systems RPO**: **0** (zero data loss — ICP consensus guarantees)

### RTO Classification

| System Component | Criticality | Justification |
|-----------------|-------------|---------------|
| Time entry submission | Critical | Revenue-generating, affects billing cycles |
| Invoice generation | Critical | Client-facing, revenue recognition |
| Payroll processing | Critical | Legal obligation, employee payment |
| Project data read | Critical | Core workflow dependency |
| User authentication | Critical | Gate for all other functions |
| Expense submission | High | Affects employee reimbursement |
| Reports & dashboards | Medium | Operational, not blocking |
| Admin settings | Low | Configuration, not workflow |
| Audit log queries | Low | Compliance, not real-time |

---

## 2. Complete Failure-Mode Matrix

### FM-01: Hardware Node Failure

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | One or more ICP subnet nodes experience hardware failure (disk, CPU, RAM, power, network interface) |
| **Failure Scenario** | Node 4 of 13 in the BQE canister subnet experiences a disk failure at 2:00 AM UTC |
| **Detection Method** | ICP protocol: the failed node stops participating in consensus rounds. Remaining nodes detect missing notarization shares. ICP monitoring dashboard shows node offline. Application: no observable impact if ≤ f nodes. HealthCheck canister heartbeat still responds. |
| **Automated Response** | ICP consensus continues automatically with remaining nodes (12/13). All update and query calls continue without interruption. No application-layer action required. |
| **Manual Response** | If the node count drops below a warning threshold, ICP node provider is notified. If >f nodes fail simultaneously, on-call engineer monitors ICP dashboard for subnet recovery. NNS governance proposal may be needed to replace failed node. |
| **RTO** | **0 seconds** (single node failure — transparent to users) |
| **RPO** | **0** (no writes were in-flight on the failed node; consensus committed state to all nodes before returning) |
| **Residual Risk** | **Low** — BFT consensus absorbs up to 4 simultaneous node failures on a 13-node subnet with zero user impact |

---

### FM-02: Network Partition

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Network partition splits the subnet or disconnects a group of nodes from the rest |
| **Failure Scenario** | Transatlantic fiber cut isolates European ICP nodes. European nodes represent 4 of 13 subnet nodes. |
| **Detection Method** | Client-side: ICP agent requests begin timing out or returning network errors. CircuitBreakerClient records 3+ failures → opens circuit. SyncManager receives `window.offline` event or circuit breaker open state → transitions to offline mode. HealthCheck canister becomes unreachable. |
| **Automated Response** | CircuitBreakerClient opens after 3 consecutive failures (within 30 seconds). SyncManager transitions to 'offline' status. OfflineBanner.tsx displays "You are offline — changes are being saved locally." All write operations are queued to OfflineWriteQueue (localStorage-backed). Read operations use cached data. Retry with exponential backoff begins (1s, 2s, 4s, 8s, 16s, 30s max). On reconnect: SyncManager flushes the write queue, applying all pending writes with idempotency keys. |
| **Manual Response** | None required if client offline mode is functioning. On-call engineer monitors ICP status page. If partition persists > 30 minutes: communicate to users via status page that writes are being queued locally. |
| **RTO** | **< 5 minutes** (client enters offline mode within 30s; service fully resumes within 5 minutes of network restoration including sync) |
| **RPO** | **0** (all writes queued locally with idempotency keys; sync on reconnect writes all with guaranteed deduplication) |
| **Residual Risk** | **Low** — Client offline mode is transparent and automatic. If partition affects more than f nodes, subnet may halt, but data is preserved. |

---

### FM-03: Region Outage

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | An entire geographic region (data centers in EU, Americas, or APAC) experiences a catastrophic outage |
| **Failure Scenario** | All Frankfurt and Amsterdam data centers lose power. These host 2-3 ICP subnet nodes and the EU ICP boundary nodes. |
| **Detection Method** | Boundary node health monitoring shows EU endpoints unresponsive. Anycast routing automatically switches to US/APAC endpoints. Application: if only boundary nodes are affected, service continues from other regions. If subnet nodes are affected (≤ f), consensus continues. |
| **Automated Response** | Anycast DNS routing automatically redirects EU clients to US or APAC boundary nodes (within seconds). If ≤ f subnet nodes are offline, consensus continues without interruption. Client connection is transparently re-established through a different boundary node. |
| **Manual Response** | Monitor ICP subnet health dashboard. If affected nodes exceed f: escalate to ICP node provider, initiate NNS recovery procedure. Post status update to users if extended disruption (>5 minutes). |
| **RTO** | **< 5 minutes** (anycast rerouting: seconds. If subnet nodes affected ≤ f: 0 seconds. If >f: variable, depends on NNS recovery.) |
| **RPO** | **0** (all committed writes are on all subnet nodes globally; regional outage does not affect durability) |
| **Residual Risk** | **Minimal** — Node diversity requirements prevent any region from hosting more than 3 nodes. Regional outage cannot alone breach fault tolerance. |

---

### FM-04: Data Corruption

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Stable memory corruption due to hardware fault (bit flip), silent disk error, or storage layer bug |
| **Failure Scenario** | ECC memory fails to correct a multi-bit error in stable memory on one node, corrupting a time entry record |
| **Detection Method** | EventLog.verifyIntegrity() hash chain check fails for the corrupted entry. HealthCheck reports degraded status. Canister may panic when deserializing corrupted data. Daily integrity check job detects hash mismatch. |
| **Automated Response** | ICP consensus: if only one node has corruption, that node's state diverges from consensus and is overridden. The corrupted node cannot contribute to consensus until its state is restored from a valid checkpoint. Application: if a query request routes to the corrupted node and returns wrong data, the client circuit breaker may open if response validation fails. |
| **Manual Response** | Run `EventLog.verifyIntegrity()` — identify the corrupted range. Identify the last valid snapshot before the corruption. Apply snapshot restore. Replay EventLog events from snapshot sequence number to current. Run integrity check again to confirm clean state. |
| **RTO** | **< 30 minutes** (PITR recovery from snapshot + event replay) |
| **RPO** | **0** (EventLog captures every write; replay restores all events) |
| **Residual Risk** | **Low** — ICP consensus prevents single-node corruption from propagating. ECC memory minimizes occurrence. EventLog + PITR provides complete recovery. |

---

### FM-05: Human Error (Accidental Data Deletion)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Administrator accidentally bulk-deletes records, runs a migration with incorrect parameters, or overwrites critical configuration |
| **Failure Scenario** | Finance admin runs a bulk-delete on "Draft" invoices but the filter was misconfigured, deleting 3 months of approved-but-unqueued invoices |
| **Detection Method** | AuditLog entry shows bulk delete operation with unusually high count. EventLog shows `#InvoiceDeleted` events with deletion in rapid sequence. Daily entity count monitoring shows anomalous drop. User reports: staff can no longer find invoices. |
| **Automated Response** | All deletions create AuditLog entries (who, when, what). EventLog records every deletion event with the full invoice state in the `payload` field. Read-only mode can be activated to halt further writes while investigation proceeds. |
| **Manual Response** | 1. Activate read-only mode: `setReadOnlyMode(true)`. 2. Identify the exact EventLog sequence before the deletion (using timestamp from AuditLog). 3. Run PITR: `restoreToSequence(targetSequence)`. 4. Verify restored invoice count matches expected. 5. Run `EventLog.verifyIntegrity()` to confirm clean state. 6. Deactivate read-only mode: `setReadOnlyMode(false)`. 7. Notify affected users. |
| **RTO** | **< 30 minutes** (PITR recovery procedure) |
| **RPO** | **0** (EventLog contains all deleted records; PITR restores exact pre-deletion state) |
| **Residual Risk** | **Medium** — Recovery is possible but requires manual intervention. Prevention: two-person confirmation for bulk deletes, dry-run mode for bulk operations. |

---

### FM-06: Software Bug (Financial Calculation Error)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | A bug in billing rate lookup, overtime calculation, or tax computation produces incorrect monetary values in invoices or payroll |
| **Failure Scenario** | A code change introduces an off-by-one in the weekly overtime threshold: employees working 40+ hours are charged at regular rate instead of 1.5x |
| **Detection Method** | Automated: property tests catch calculation errors in CI/CD pipeline (should prevent deployment). Post-deployment: reconciliation reports show payroll totals differing from manual calculations. Finance review flags discrepancy. EventLog can be replayed to identify which entries were affected. |
| **Automated Response** | Feature flag kills the affected calculation path: `setFlag("payroll_overtime_enabled", false, 0)`. Affected payroll batch is halted. Alert generated for Finance team. |
| **Manual Response** | 1. Activate feature flag to disable affected feature. 2. Identify all affected records using EventLog (date range + event type). 3. Deploy fix with passing unit and property tests. 4. Replay EventLog to recalculate affected entries. 5. Generate correction invoices or adjustment payments. 6. Notify affected clients/employees. 7. Re-enable feature flag. |
| **RTO** | **< 5 minutes** (feature flag disables affected path). Full correction: **< 4 hours** (depending on affected volume) |
| **RPO** | **0** (EventLog preserves original data; correction is computed from the same events, not lost data) |
| **Residual Risk** | **Medium** — Bugs can reach production despite testing. Mitigated by: integer arithmetic, property tests, staging validation. The damage is containable via feature flags and correctable via PITR. |

---

### FM-07: Deployment Failure (Canister Upgrade Breaks State)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | A canister upgrade fails during `preupgrade` or `postupgrade`, or the new wasm introduces a logic error that corrupts state on first use |
| **Failure Scenario** | A developer adds a new field to `TimeEntry` stable var, but the `preupgrade` serialization code has a type mismatch that causes a runtime error |
| **Detection Method** | ICP upgrade submission returns an error indicating `preupgrade` failed. Health check immediately after upgrade (automated post-deploy check) returns unhealthy. |
| **Automated Response** | ICP protocol: if `preupgrade()` throws, the upgrade is **automatically rejected**. The old canister wasm continues running. No user impact. If `postupgrade()` throws, ICP attempts to restore the pre-upgrade state (rollback). The canister state is unchanged. |
| **Manual Response** | 1. Receive notification that upgrade was rejected. 2. Review preupgrade error in ICP logs. 3. Fix the serialization mismatch. 4. Test fix on local canister with same data shape. 5. Deploy corrected upgrade. 6. Verify health check passes post-upgrade. 7. Confirm schema version incremented. |
| **RTO** | **0 seconds** (ICP automatically keeps old version running — no user-visible impact) |
| **RPO** | **0** (upgrade rejection means no state was changed) |
| **Residual Risk** | **Low** — ICP's atomic upgrade guarantee eliminates deployment-induced data loss. Manual fix cycle adds a development delay, not a data loss event. |

---

### FM-08: Schema Migration Failure

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | A data migration that transforms stable data structures encounters unexpected data shapes, panics, or produces incorrect transformed data |
| **Failure Scenario** | Migration v5→v6 adds a `tenantCode` field to `Project` entities. The migration script assumes all projects have a `clientId`, but some legacy projects do not. Migration panics on null `clientId`. |
| **Detection Method** | `runMigration(6)` returns `#err("Migration failed: null field access at project_id:abc123")`. HealthCheck shows `schemaVersion` stuck at 5. Pre-migration staging test should have caught this (process failure if not caught). |
| **Automated Response** | MigrationRegistry: the failed migration is recorded as not applied. The canister remains at the previous schema version. No data was modified (migration code validates before modifying state). Snapshot taken before migration attempt is available for restore verification. |
| **Manual Response** | 1. Identify the offending data: `findProjectsWithoutClientId()`. 2. Fix the migration script to handle null `clientId` gracefully. 3. Run the fixed migration in staging against a snapshot of production data. 4. If staging passes: deploy fixed migration. 5. Run in production. 6. Verify schema version advanced. 7. Run entity consistency check. |
| **RTO** | **0 seconds for users** (migration failure doesn't affect running service at old schema version). Migration correction time: **< 2 hours** |
| **RPO** | **0** (failed migration does not modify state; no data loss occurs) |
| **Residual Risk** | **Low** — Backward migration provides rollback. Forward migration validates before modifying. Staging testing on production data snapshots prevents most failures. |

---

### FM-09: Data Drift (Entity Inconsistency)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Related entities become inconsistent — orphaned references, stale cached state, or derived state (invoice totals, project budgets) diverging from source data |
| **Failure Scenario** | A project's `actualHours` counter gets out of sync with the sum of individual time entry hours (due to a concurrent write bug that was fixed). Reports show wrong utilization. |
| **Detection Method** | `verifyConsistency()` endpoint reports mismatches between derived counters and source entries. Finance review notices invoice totals don't match line item sums. Reconciliation report shows discrepancy. |
| **Automated Response** | Daily scheduled consistency check: `verifyConsistency()` runs as heartbeat. Alert generated if any inconsistency is found. The inconsistency doesn't cause data loss — it's a stale computed value. |
| **Manual Response** | 1. Run `recomputeProjectMetrics(projectId)` to recalculate derived values from source data. 2. For widespread drift: run `recomputeAllMetrics()`. 3. Verify consistency check passes. 4. If drift is due to a bug: identify the bug, fix it, and review the period of drift using the EventLog to find all affected records. |
| **RTO** | **< 30 minutes** (recompute from source data is fast for most firm sizes) |
| **RPO** | **0** (source data — individual time entries — is never lost; only derived counters are stale) |
| **Residual Risk** | **Low** — Derived values are always recomputable from source events. EventLog provides authoritative history for reconciliation. |

---

### FM-10: Race Condition (Duplicate Invoice Generation)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Two Finance users simultaneously trigger invoice generation for the same project/period, resulting in duplicate invoices |
| **Failure Scenario** | Finance users Alice and Bob both click "Generate Invoice" for Project Alpha, March 2026 within 100ms of each other. |
| **Detection Method** | The second invoice creation call returns `#err("Invoice already exists for this period: PROJ-ALPHA-2026-03")`. The idempotency registry catches the duplicate if same idempotency key is used. Audit log shows two attempts with one successful and one rejected. |
| **Automated Response** | Idempotency registry check at the start of `createInvoice()`. If an invoice for the same `projectId + periodStart + periodEnd` already exists, the second call returns the existing invoice rather than creating a duplicate. ICP's serial message processing ensures true atomicity at the Motoko level — no true concurrent state mutation. |
| **Manual Response** | No action required if idempotency is working. If a duplicate slips through (pre-idempotency legacy): identify via audit log, void the duplicate invoice with an audit trail. |
| **RTO** | **0 seconds** (second call returns immediately with existing invoice — no disruption) |
| **RPO** | **0** (no data loss; existing invoice is preserved, duplicate is rejected) |
| **Residual Risk** | **Low** — ICP actor model serializes all update calls; idempotency registry provides application-level deduplication. |

---

### FM-11: Concurrency Conflict (Lost Update)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Two users simultaneously edit the same entity (project, time entry, client record). One user's changes are silently overwritten by the other's. |
| **Failure Scenario** | Project Manager Alex updates project budget to $150,000 (entity version 5). Simultaneously, Principal Dana updates the same project's billing rate (from version 5). Dana's save overwrites Alex's budget change. |
| **Detection Method** | Client-side: ConflictDetector compares local entity version with server response version. If server version > expected version after a successful write, a concurrent update occurred. Backend: optimistic lock check returns `#err("Conflict: expected version 5, current version 6")` for the second write. ConflictResolutionDialog.tsx appears in the UI. |
| **Automated Response** | Backend rejects the second write with version mismatch error. Client shows ConflictResolutionDialog with three options: (1) Keep my changes, (2) Accept server changes, (3) Manual merge. Client reloads latest version from server for comparison. |
| **Manual Response** | User reviews conflict dialog and chooses resolution strategy. For financial fields (budgets, rates): escalate to the responsible manager to determine correct value. |
| **RTO** | **< 1 minute** (user resolves conflict in UI — typical resolution time) |
| **RPO** | **0** (no data is lost; the conflict surfaces both versions for user review) |
| **Residual Risk** | **Low** — Optimistic locking prevents silent overwrites. Conflict dialog gives users control. The losing write is not lost — it is presented for user decision. |

---

### FM-12: Rogue Write (Unauthorized or Malformed Data)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Authenticated user submits data that violates business rules or attempts to access another tenant's data |
| **Failure Scenario** | A Staff-level user uses the browser developer tools to call `approveTimeEntry()` directly with their own time entry ID, bypassing the UI approval workflow |
| **Detection Method** | Canister role check: `requireRole(msg.caller, firmId, [#ProjectManager, #Principal])`. The Staff user's role is `#Staff`. The call returns `#err("Unauthorized: approval requires Project Manager or Principal role")`. AuditLog records the unauthorized attempt with outcome="denied". Repeated unauthorized attempts trigger rate limiting. |
| **Automated Response** | All authorization failures are logged to AuditLog immediately. Input validation rejects malformed payloads before any state change. Tenant isolation check prevents cross-firm access. Rate limiting may temporarily block the principal after repeated failures. |
| **Manual Response** | Review AuditLog for patterns of unauthorized access attempts. Investigate the user's account if repeated denied attempts suggest privilege escalation attempt. Escalate to security review if pattern is suspicious. |
| **RTO** | **0 seconds** (unauthorized calls are rejected; no state change occurs; no disruption to other users) |
| **RPO** | **0** (no state was modified; nothing to recover) |
| **Residual Risk** | **Low** — Cryptographic principal authentication prevents impersonation. Role checks in every function prevent privilege escalation. Tenant isolation is enforced at the data level. |

---

### FM-13: Integration Failure (External API Unavailable)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | An HTTP outcall to an external service (tax rate API, currency exchange, QuickBooks sync) fails with timeout, 5xx error, or connection refused |
| **Failure Scenario** | The external tax rate API used to calculate sales tax returns 503 for 20 minutes. Invoice generation in states requiring real-time tax lookup fails. |
| **Detection Method** | HTTP outcall returns non-2xx response or times out. CircuitBreaker for the integration opens after 3 failures within 60 seconds. Feature flag `tax_api_integration_enabled` monitors circuit state. Alert generated to integration monitoring dashboard. |
| **Automated Response** | Circuit breaker opens: subsequent calls return cached tax rate (up to 24-hour cache TTL). If cache is also stale, integration falls back to manually-configured tax rates in firm settings. Invoice generation continues with warning: "Tax rate from external source unavailable — using configured rate of X%." |
| **Manual Response** | Check external API status page. If issue persists >30 minutes: update firm's tax rate manually in settings. Notify Finance team that external tax lookup is temporarily unavailable. When API recovers: run `refreshTaxRates()` to update cache. |
| **RTO** | **< 5 minutes** (circuit breaker opens, fallback activates automatically) |
| **RPO** | **0** (no data is lost; integration failure affects real-time data freshness, not persistence) |
| **Residual Risk** | **Low** — Cached data and manually configured fallback ensure invoice generation continues. All integration failures are logged for post-incident review. |

---

### FM-14: Third-Party Outage (Internet Identity Unavailable)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Internet Identity service is unreachable or returning errors, preventing new user logins. |
| **Failure Scenario** | Internet Identity experiences a 45-minute service degradation. New users cannot log in. |
| **Detection Method** | Login page detects Internet Identity iframe failed to load. ICP status page shows Internet Identity degradation. Existing authenticated users notice no impact (sessions are Principal-based, not II-live). New login attempts show "Authentication service temporarily unavailable." |
| **Automated Response** | Login page shows user-friendly error with status page link. Existing sessions are unaffected — users already logged in continue working normally. No writes are blocked for authenticated users. |
| **Manual Response** | Post status update: "Login is temporarily affected. Users already logged in are unaffected. We are monitoring the situation." Link to ICP status page. No action available until II recovers. Consider session extension to reduce re-login frequency during the outage. |
| **RTO** | **0 seconds for authenticated users** (no impact). For new logins: matches II recovery time (external dependency, not controlled by this application). |
| **RPO** | **0** (no data loss — authentication is a gate, not a data operation) |
| **Residual Risk** | **Low** — Existing sessions persist. New logins blocked for II outage duration only. Consider future: multiple identity provider support. |

---

### FM-15: Billing/Payroll Miscalculation

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | A systematic error in billing rate application, overtime calculation, or tax computation produces incorrect financial amounts |
| **Failure Scenario** | Payroll for March 2026 incorrectly calculates overtime for all hourly employees (approximately 45 affected employees, ~$12,000 total impact) |
| **Detection Method** | Finance review of payroll summary detects anomaly. Automated reconciliation: compare computed payroll totals with reference calculation. Property tests in CI catch the formula error before deployment (primary prevention). Post-deployment: reconciliation report `comparePayrollToLedger()` shows discrepancy. |
| **Automated Response** | Feature flag `payroll_processing_enabled` set to false immediately. Payroll batch halted before disbursement if discrepancy is detected during the batch job. Notification sent to Finance team and Principal. |
| **Manual Response** | 1. Activate read-only mode. 2. Identify affected period and entries using EventLog. 3. Deploy fix with passing property tests. 4. Recalculate affected payroll entries from original EventLog data. 5. Generate correction report: list of all corrections needed. 6. Process corrections as adjustment transactions with full audit trail. 7. Notify affected employees. 8. Post-incident review of calculation code. |
| **RTO** | **< 5 minutes** (feature flag halts processing). Full correction: **< 8 hours** (calculation audit, fix, and reprocessing) |
| **RPO** | **0** (original event data preserved in EventLog; corrections computed from unmodified source data) |
| **Residual Risk** | **Low-Medium** — Integer arithmetic eliminates floating-point errors. Property tests required for 100% coverage of financial calculations. Risk remains because business rule bugs (wrong overtime threshold) are logic errors, not arithmetic errors. |

---

### FM-16: Clock Drift (Client-Server Time Discrepancy)

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Client browser clock is significantly off from ICP `Time.now()`. User submits time entry with date from last month (incorrect clock), or idempotency key based on client time allows duplicate submission |
| **Failure Scenario** | An employee's laptop clock is 8 hours behind UTC. All time entries submitted with incorrect date (appear as "yesterday" when they are "today"). |
| **Detection Method** | Time entry date validation rejects entries >7 days in the future or >90 days in the past. Entry arrives with `intentedDate = "2026-03-15"` but `Time.now()` says it's `2026-03-16`. A backend date-check warning is returned. UI shows a date warning to the user. |
| **Automated Response** | All authoritative timestamps set using `Time.now()` on the backend — client-provided timestamps are informational only for display. Backend validates `intendedDate` is within acceptable range (not >7 days future, not >90 days past). If out of range, returns validation error, not a silent acceptance. |
| **Manual Response** | User corrects their system clock. Submit time entry again with correct date. If entries were submitted with wrong dates: admin can correct dates on submitted (not approved) entries with an audit trail entry. |
| **RTO** | **0 seconds** (validation rejection is immediate; no write occurs for invalid dates) |
| **RPO** | **0** (rejected writes do not modify state; no data is lost) |
| **Residual Risk** | **Minimal** — Server-side timestamps for all authoritative records. Date range validation prevents most clock drift impact. User notification helps correct the underlying problem. |

---

### FM-17: Authentication/Authorization Failure

| Attribute | Detail |
|-----------|--------|
| **Failure Mode** | Role escalation attempt, cross-tenant data access, unauthorized function call, or compromised Internet Identity principal |
| **Failure Scenario** | A disgruntled former employee's Internet Identity principal was not removed from the firm after termination. They access the system and attempt to export all time entries for a competing firm pitch. |
| **Detection Method** | AuditLog shows data access by a former employee principal. Access time is outside normal business hours (anomaly). Data volume accessed is unusually high (export-level query). Access was last seen 45 days ago (anomaly). Alert generated by anomaly detection. |
| **Automated Response** | All access is logged to AuditLog. The principal can only access data for the firm(s) they are assigned to — tenant isolation enforced. If the principal was removed from the firm's user list, all their access calls return `#err("User not found in this firm")`. Role checks prevent accessing sensitive financial data if they were a Staff-level user. |
| **Manual Response** | 1. Immediately revoke the principal from the firm: `removeUserFromFirm(principal, firmId)`. 2. Review AuditLog for all operations by this principal in the past 90 days. 3. Assess data accessed: was any confidential data exported? 4. Report security incident per breach notification protocol. 5. Rotate any API keys or configurations the user may have had access to. 6. Post-incident review of offboarding procedure to add automatic deprovisioning. |
| **RTO** | **< 5 minutes** (revoke access immediately; no system restart needed) |
| **RPO** | **0** (no data was modified or deleted; data access is a breach concern, not a data loss event) |
| **Residual Risk** | **Low** — Cryptographic identity prevents impersonation. Tenant isolation limits blast radius. However, access control must be maintained manually — offboarding procedures are a process risk. |

---

## 3. Critical Path Analysis

Failures that could cascade to affect multiple systems:

```
CASCADE MAP:
──────────────────────────────────────────────────────────────────

FM-15 (Billing Bug) → FM-06 (Software Bug)
  └── If billing bug goes undetected, invoices are issued with wrong amounts
  └── Mitigation: Finance review + reconciliation catches discrepancy before client delivery

FM-05 (Human Error) → FM-09 (Data Drift)
  └── Accidental deletion may cause related entity orphaning
  └── Mitigation: verifyConsistency() detects orphans; PITR recovers deleted records

FM-07 (Deployment Failure) → FM-08 (Migration Failure)
  └── A broken upgrade may also carry a broken migration
  └── Mitigation: ICP rejects the upgrade atomically; migration doesn't run

FM-12 (Rogue Write) → FM-09 (Data Drift)
  └── Malformed data accepted (validation bypass) could corrupt derived counters
  └── Mitigation: Input validation is layered (client + server); both must be bypassed

FM-14 (II Outage) → FM-02 (Network Issues)
  └── If users try to refresh II sessions during a network partition, they may be locked out
  └── Mitigation: Session persistence; existing sessions survive network issues

FM-17 (Auth Failure) → FM-12 (Rogue Write)
  └── A compromised account could submit malicious data
  └── Mitigation: Role-based write restrictions limit damage even for compromised accounts

──────────────────────────────────────────────────────────────────
HIGHEST CASCADE RISK:
  FM-06 (Software Bugs) + FM-15 (Billing) → financial inaccuracies
  Mitigation: property tests, staging validation, integer arithmetic, feature flags
──────────────────────────────────────────────────────────────────
```

---

## 4. SLA Commitments

Based on this failure-mode analysis, the following SLAs are committed:

| Service | SLA | Basis |
|---------|-----|-------|
| **Data Durability (RPO)** | RPO = 0 for all committed writes | ICP consensus replication, EventLog, idempotency |
| **Critical Feature Availability (RTO)** | ≤ 5 minutes | Circuit breaker, offline mode, feature flags |
| **Non-Critical Feature Recovery (RTO)** | ≤ 30 minutes | PITR, snapshot restore procedures |
| **Uptime** | 99.9% (≤ 8.77 hours/year) | ICP subnet HA + circuit breaker + offline mode |
| **Auth Availability** | 99.9% for authenticated users | Session persistence (Internet Identity dependency for new logins only) |
| **Financial Calculation Accuracy** | 100% for integer amounts | Integer arithmetic, property tests, reconciliation |
| **Tenant Isolation** | 100% — zero cross-tenant data leakage | Enforced at canister level, tested via security suite |
| **Audit Log Completeness** | 100% — no audit entries dropped | AuditLog.append() called before state change confirmation |
| **Data Recovery (Human Error)** | PITR to any point in last 90 days | EventLog retention + snapshot history |

---

*Document version 1.0 — BQE CORE Clone Failure-Mode Matrix*  
*Maintained by: Platform Engineering and Site Reliability Team*  
*Review cycle: Quarterly, or after any production incident or architecture change*
