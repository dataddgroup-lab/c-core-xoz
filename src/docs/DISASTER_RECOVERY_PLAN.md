# Disaster Recovery Plan

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Operations Reference Document

---

## 1. DR Objectives

### 1.1 Recovery Targets

| Objective | Target | Justification |
|-----------|--------|---------------|
| **RPO (Recovery Point Objective)** | **0** | ICP consensus replication + EventLog captures every write |
| **RTO — Critical systems** | **≤ 5 minutes** | Circuit breaker + offline mode + feature flags |
| **RTO — Non-critical systems** | **≤ 30 minutes** | PITR + snapshot restore procedures |
| **Maximum tolerated downtime (critical)** | 8.77 hours/year | 99.9% uptime target |
| **Data retention for recovery** | 90 days (snapshots) / 7 years (events) | Legal and compliance requirements |

### 1.2 Disaster Categories

| Severity | Definition | Examples | Response Team |
|----------|-----------|---------|---------------|
| **P1 — Critical** | Complete service unavailability OR financial data corruption | Subnet failure, payroll miscalculation, security breach | Incident Commander + Full DR Team |
| **P2 — High** | Partial service unavailability OR data inconsistency | Feature failure, deployment failure, integration outage | On-call Engineer + Tech Lead |
| **P3 — Medium** | Degraded performance OR minor data quality issue | Slow queries, clock drift, data drift | On-call Engineer |
| **P4 — Low** | Single user impacted OR cosmetic issue | Missing UI data, caching issue | Standard engineering response |

### 1.3 Decision Authority

| Action | Authority Required |
|--------|-------------------|
| Activate read-only mode | On-call Engineer |
| Perform PITR restore | Senior Engineer approval |
| Deploy emergency rollback | Incident Commander + Tech Lead |
| Notify clients of data issue | Principal/Owner approval |
| Contact DFINITY support | Incident Commander |
| Waive security check for emergency | Two-person rule: IC + Principal |

---

## 2. Disaster Scenarios & Response Playbooks

### Scenario 1: Canister Logic Bug (Silent Data Corruption)

**Trigger:** Finance team reports invoice totals are incorrect for the past 3 days. An audit shows a code change 3 days ago introduced a billing rate lookup bug.

**Severity:** P1 — Critical (financial data corruption)

#### Detection

```
Indicators:
  - Finance reports: "Our invoice for Acme Corp shows $124,000 but should be $146,000"
  - Reconciliation report shows 8% discrepancy in March 2026 invoice total
  - EventLog query shows the billing rate calculation changed 3 days ago
  - AuditLog shows a canister upgrade was deployed 3 days ago
  
Automated detection (should have caught this):
  - Daily reconciliation job: compares total billable hours × rate to invoice total
  - Property test: verifies billing calculation on 10,000 random inputs
  - If tests were failing, CI/CD should have blocked the deployment
```

#### Immediate Response (Minutes 0-5)

```
MINUTE 0: Incident declared. Incident Commander (IC) assigned.

MINUTE 1: Activate read-only mode to prevent further incorrect invoices:
  dfx canister call bqecore setReadOnlyMode '(true)'
  Verify: all write endpoints return "System is in read-only mode"

MINUTE 2: Identify exact change that caused the bug:
  git log --since="3 days ago" --oneline
  Review billing rate calculation changes

MINUTE 3: Assess scope:
  - Which firms are affected?
  - How many invoices were generated with wrong amounts?
  - Were any invoices sent to clients?
  - Were any payments received against wrong invoices?
  
  dfx canister call bqecore getAffectedInvoices '(bugStartTimestamp, currentTimestamp)'

MINUTE 4: Notify stakeholders (see Communication Plan, Section 3)

MINUTE 5: If bug scope is contained: prepare fix
         If scope is large: consider PITR restore
```

#### Recovery (Minutes 5-30)

```
OPTION A: Selective Correction (preferred if < 50 invoices affected)

  1. Keep current state (no PITR restore)
  2. Deploy code fix to production (after staging validation)
  3. Query EventLog for all affected invoice creation events
  4. For each affected invoice:
     a. Recalculate correct amount using fixed formula
     b. Create adjustment transaction: adjustInvoiceAmount(invoiceId, correctAmount, reason)
     c. Each adjustment creates an AuditLog entry
  5. Generate correction report for Finance
  6. Finance reviews and approves corrections
  7. Re-send corrected invoices to affected clients

OPTION B: PITR Restore (if > 50 invoices or corrections are complex)

  1. Identify the last good state timestamp (just before the deployment)
     TARGET = deployment_timestamp - 60s
  
  2. Find EventLog sequence at that time:
     dfx canister call bqecore findEventNearTimestamp '(TARGET)'
  
  3. Create current-state backup (in case restore needs to be undone):
     dfx canister call bqecore createSnapshot '(null)'
  
  4. Restore from last snapshot before deployment:
     dfx canister call bqecore restoreFromSnapshot '("pre-deployment-snapshot-id")'
  
  5. Replay EventLog events up to TARGET:
     dfx canister call bqecore replayEventsUntil '(snapshotSequence, TARGET)'
  
  6. Deploy the code fix:
     dfx deploy --network ic bqecore
  
  7. Deactivate read-only mode:
     dfx canister call bqecore setReadOnlyMode '(false)'
  
  8. Verify all invoices are correct:
     dfx canister call bqecore runReconciliation '()'
```

#### Verification

```
After recovery (either option):
  1. Run full reconciliation: 
     dfx canister call bqecore runReconciliation '()'
     Expected: all firms show 0 discrepancy
  
  2. Run EventLog integrity check:
     dfx canister call bqecore verifyEventLogIntegrity '(0, currentSequence)'
  
  3. Finance team: manually verify 5 random invoices against time entries
  
  4. Check entity counts match expected
  
  5. Deactivate read-only mode only after verification passes
```

---

### Scenario 2: Accidental Mass Deletion (Human Error)

**Trigger:** An admin user accidentally deletes all time entries for March 2026 while trying to delete draft entries only. 847 approved and submitted time entries are deleted.

**Severity:** P1 — Critical (significant data loss for multiple firms)

#### Detection

```
Indicators:
  - AuditLog shows bulk delete operation at 14:32 UTC by admin principal abc123
  - Time entry count drops from 847 to 0 in 2 minutes
  - Staff report: "All my March time entries are gone"
  - Project Manager report: "March utilization shows 0 hours"

Automated detection:
  - Entity count monitoring: time_entry_count drops > 10% in < 5 minutes → ALERT
  - AuditLog anomaly: delete operations for > 50 records in < 60 seconds → ALERT
```

#### Immediate Response (Minutes 0-3)

```
MINUTE 0: Incident declared. DO NOT attempt manual re-entry — PITR will restore all data.

MINUTE 1: Activate read-only mode:
  dfx canister call bqecore setReadOnlyMode '(true)'
  This prevents any further writes while recovery is in progress.

MINUTE 2: Get the exact deletion timestamp from AuditLog:
  dfx canister call bqecore getAuditEntries '({
    firmId = null;
    action = ?"TIME_ENTRY_BULK_DELETED";
    from = 1742040000000000000; // rough start time
    to = currentTimestamp;
  })'
  
  Record: TARGET_TIMESTAMP = timestamp of the first deletion event - 1 second

MINUTE 3: Communicate to users: 
  "We are aware of an issue with time entries. Please do not re-enter data. 
   Recovery is in progress. ETA: 15 minutes."
```

#### Recovery (Minutes 3-20)

```
MINUTE 3-5: Prepare PITR restore

  1. Find EventLog sequence just before the deletion:
     dfx canister call bqecore findEventNearTimestamp '(TARGET_TIMESTAMP)'
     Note: TARGET_SEQUENCE = {the returned sequence}
  
  2. Find the snapshot closest to but before TARGET_TIMESTAMP:
     dfx canister call bqecore getLastFullSnapshotBefore '(TARGET_TIMESTAMP)'
     Note: SNAPSHOT_ID = {snapshot id} and SNAPSHOT_SEQUENCE = {sequence}
  
  3. Create backup of current state (optional, for audit purposes):
     dfx canister call bqecore createSnapshot '(null)'
     Note this as POST_DELETION_SNAPSHOT_ID for audit trail

MINUTE 5-10: Execute PITR restore

  1. Restore from baseline snapshot:
     dfx canister call bqecore restoreFromSnapshot '(SNAPSHOT_ID)'
     Expected: "Snapshot applied. Restored X entities. Event sequence: SNAPSHOT_SEQUENCE."
  
  2. Replay events from snapshot to TARGET_SEQUENCE:
     dfx canister call bqecore replayEventRange '(SNAPSHOT_SEQUENCE, TARGET_SEQUENCE)'
     Expected: "Replayed Y events. New event sequence: TARGET_SEQUENCE."

MINUTE 10-15: Verify recovery

  1. Count time entries:
     dfx canister call bqecore countTimeEntries '({ firmId = null; status = null })'
     Expected: should be close to pre-deletion count (847)
  
  2. Spot check specific entries that were reported missing:
     dfx canister call bqecore getTimeEntry '("known-entry-id")'
     Expected: entry is present with correct data
  
  3. Run consistency check:
     dfx canister call bqecore runConsistencyCheck '()'
     Expected: all checks pass

MINUTE 15-18: Deactivate read-only mode

  dfx canister call bqecore setReadOnlyMode '(false)'

MINUTE 18-20: Notify users

  "Recovery complete. All 847 time entries have been restored.
   Please verify your data and report any remaining issues."
```

#### Post-Recovery Actions

```
  1. Investigate root cause: How was bulk delete available without confirmation?
  2. Add two-person confirmation requirement for bulk delete operations
  3. Add dry-run mode: show count before deleting
  4. Add rate limit: max 20 deletes per minute for any principal
  5. Consider soft-delete: mark as deleted but retain in EventLog
  6. Document the incident in post-incident report
```

---

### Scenario 3: Failed Canister Upgrade

**Trigger:** A canister upgrade is deployed. The new wasm has a type mismatch in the stable variable shape. The `preupgrade()` hook throws a runtime error.

**Severity:** P2 — High (deployment failure, but no data loss)

#### Detection

```
Indicators:
  - dfx deploy returns: "preupgrade hook failed: type mismatch on field 'projectPhases'"
  - CI/CD pipeline shows upgrade rejected
  - Automated post-deploy health check fails to connect (deployment was rejected, canister is on old wasm)
  
Automated detection:
  - Post-deploy health check: dfx canister call bqecore fullHealthCheck '()'
    If this fails or returns unhealthy: ALERT immediately
  - Canister upgrade monitoring: check if wasm hash matches deployed version
```

#### Immediate Response (Minutes 0-3)

```
MINUTE 0: Receive CI/CD notification: "Deployment FAILED - preupgrade error"

MINUTE 1: Verify old version is still running:
  dfx canister call bqecore fullHealthCheck '()'
  Expected: #ok({ status = "healthy"; ... }) — old version still running
  
  NOTE: ICP upgrade is ATOMIC. If preupgrade() fails, the upgrade is AUTOMATICALLY REJECTED.
        The old wasm module is STILL RUNNING. No data was modified. No user impact.

MINUTE 2: Confirm with users: "Any user impact?" 
  Expected answer: No — the old version is serving requests normally.

MINUTE 3: Assess the error:
  - What field caused the type mismatch?
  - Was it a stable var shape change?
  - Is there a data migration needed?
```

#### Recovery (Minutes 3-30)

```
MINUTE 3-15: Investigate and fix the bug

  1. Read the deployment error log:
     The preupgrade() error indicates which stable var field has the wrong type
     Example: "expected type [(Text, ProjectPhase)], got type [ProjectPhase]"
  
  2. Fix the stable var shape in the new code:
     Option A: Revert the stable var change (simplest)
     Option B: Write a compatible preupgrade() that handles both old and new shapes
  
  3. Test fix locally:
     dfx canister install bqecore --mode=upgrade --network=local
     Verify no errors
  
  4. Test on staging:
     dfx canister install bqecore-staging --mode=upgrade --network=ic
     Verify: health check passes, entity counts match before/after
  
MINUTE 15-25: Deploy the fix

  dfx canister install bqecore --mode=upgrade --network=ic
  
  Verify immediately:
  dfx canister call bqecore fullHealthCheck '()'
  Expected: #ok({ status = "healthy"; schemaVersion = N+1; ... })

MINUTE 25-30: Verify all functionality

  1. Run smoke tests (time entry create/approve/invoice workflow)
  2. Check entity counts match pre-deployment
  3. Run EventLog integrity check
  4. Notify team: "Deployment successful. All systems healthy."
```

---

### Scenario 4: ICP Subnet Issues

**Trigger:** The ICP subnet hosting the BQE canister experiences a protocol-level issue. Requests begin failing intermittently, then consistently.

**Severity:** P1 — Critical (complete service unavailability)

#### Detection

```
Indicators:
  - Client circuit breakers open: multiple users report "unable to connect"
  - Health check endpoint unreachable
  - ICP status page shows subnet issue
  - Boundary node error rates spike
  
Automated detection:
  - CircuitBreakerClient opens after 3 failures (30 seconds)
  - OfflineBanner.tsx displays immediately
  - SyncManager enters offline mode
  - OfflineWriteQueue begins capturing all writes
```

#### Client-Side Response (Automatic, 0-30 seconds)

```
This is AUTOMATIC — no engineer action needed for this phase:

Second 0: First request fails
Second 10: Second request fails  
Second 20: Third request fails → CircuitBreakerClient opens
Second 21: OfflineBanner displays: "You are offline — changes are being saved locally"
Second 22: SyncManager status = 'offline'
Second 25: All subsequent writes → OfflineWriteQueue (localStorage)
Second 30: Write queue processing begins with exponential backoff
```

#### Operations Response (Minutes 0-5)

```
MINUTE 0: Alert received. On-call engineer paged.

MINUTE 1: Check ICP status page: https://status.internetcomputer.org
  Case A: Subnet issue acknowledged by ICP → wait for recovery
  Case B: No known issue → investigate further

MINUTE 2: Post status update:
  "We are currently experiencing connectivity issues due to network infrastructure 
   maintenance. All data you enter is being saved locally and will sync automatically 
   when service is restored. Time to resolution: monitoring, ETA unknown."

MINUTE 3-5: If subnet issue (Case A):
  - Monitor ICP status page
  - No application-level action possible or needed
  - Data is SAFE: all nodes hold the last committed state
  - All pending writes are in client OfflineWriteQueue with localStorage persistence
  
  If no known issue (Case B):
  - Check boundary node availability from multiple geographic locations
  - Attempt direct canister call via IC SDK: dfx canister call --network ic bqecore getHealth '()'
  - If canister responds: issue is with boundary routing, not subnet
  - Escalate to ICP community forum if boundary node issue
```

#### Recovery (When Subnet Recovers)

```
Client-side recovery is AUTOMATIC:
  - window.online event fires
  - SyncManager onOnline() called
  - Circuit breaker enters half-open state
  - First write attempt: success → circuit breaker closes
  - SyncManager flushes OfflineWriteQueue
  - All pending writes applied with idempotency keys
  - OfflineBanner disappears
  - SyncManager status = 'online'

Engineer verification:
  1. Confirm health check passes: dfx canister call bqecore fullHealthCheck '()'
  2. Confirm write queue was flushed: check SyncManager status in UI
  3. Confirm EventLog continuity: no gaps in sequence numbers
  4. Post recovery notification: "Service has been fully restored."
```

---

### Scenario 5: Data Corruption (Hash Chain Integrity Failure)

**Trigger:** Daily EventLog integrity check reports a hash chain break at sequence 47,293.

**Severity:** P1 — Critical (potential data integrity compromise)

#### Detection

```
Automated detection:
  - Daily heartbeat job runs EventLog.verifyIntegrity()
  - Integrity check fails: "Hash mismatch at sequence 47,293. Expected: abc123, got: def456"
  - Alert sent to on-call engineer

Manual verification:
  dfx canister call bqecore verifyHashChain '(47200, 47400)'
  Returns: #err("Hash mismatch at sequence 47293: event payload does not match recorded hash")
```

#### Immediate Response (Minutes 0-10)

```
MINUTE 0: Incident declared. Severity: P1 (data integrity).

MINUTE 1: Activate read-only mode IMMEDIATELY:
  dfx canister call bqecore setReadOnlyMode '(true)'
  Reason: prevent any further writes until corruption scope is understood.

MINUTE 2-5: Assess the corruption scope:

  1. How many events are affected?
     dfx canister call bqecore verifyHashChain '(0, currentSequence)'
     This will identify all sequences where the chain breaks.
  
  2. What types of events are at the corruption points?
     dfx canister call bqecore getEventBySequence '(47293)'
     Look at eventType, payload, firmId — what was being done?
  
  3. Is the corruption isolated (single event) or systematic (multiple events)?
     If single event: likely a storage bit flip
     If multiple events: may indicate a software bug that computed wrong hashes
  
  4. What is the current entity state for the affected entity?
     dfx canister call bqecore getTimeEntry '("entry-id-from-corrupted-event")'
     Compare with the EventLog payload — are they consistent?

MINUTE 5-10: Determine recovery strategy:

  Case A: Single corrupted event, entity state is correct
    - The EventLog entry's hash is wrong, but the underlying state change was applied correctly
    - Recovery: replay EventLog and recompute correct hash (patch the corrupted entry's hash)
    - Risk: LOW — the actual entity data is intact
  
  Case B: Single corrupted event, entity state is also wrong
    - Both the EventLog hash and the entity state are corrupted
    - Recovery: PITR to restore correct entity state from before the corrupted event
    - Risk: MEDIUM — need to verify other entities in the same timeframe
  
  Case C: Multiple corrupted events across different firms
    - Systematic issue — may indicate a bug in hash computation
    - Recovery: PITR for all affected firms, deploy hash fix
    - Risk: HIGH — need thorough investigation
```

#### Recovery

```
For Case A (single event, state intact):
  1. Recompute the correct hash for the corrupted event:
     dfx canister call bqecore recomputeEventHash '(47293)'
     This recalculates the hash from the event payload and updates the chain
  
  2. Verify the chain is intact:
     dfx canister call bqecore verifyHashChain '(47290, 47300)'
     Expected: #ok("Hash chain valid. 10 events verified.")
  
  3. Deactivate read-only mode
  4. Monitor for further hash failures

For Case B (state also corrupted):
  1. Identify the last good snapshot before sequence 47293
  2. Follow PITR procedure (Section 4.3 of Backup & Restore Plan)
  3. Replay events from snapshot to sequence 47292 (excluding the corrupted event)
  4. Manually verify the entity state at the target time
  5. Write a corrective adjustment event if needed

For Case C (systematic corruption):
  1. Engage full DR team
  2. Take a full emergency snapshot of current (potentially corrupted) state
  3. Identify the earliest corrupted event
  4. PITR to just before the first corruption
  5. Deploy fixed code
  6. Verify hash computation logic in code
  7. Reprocess all events since the corruption point
```

#### Post-Recovery Verification

```
After any corruption recovery:
  1. Full hash chain verification (all sequences):
     dfx canister call bqecore verifyEventLogIntegrity '(0, currentSequence)'
     Expected: all hashes valid
  
  2. Entity spot checks (10+ random entities from affected period):
     All should match expected state from independent source (AuditLog before/after)
  
  3. Cross-check with AuditLog (immutable, separate storage):
     Every event in EventLog should have a corresponding AuditLog entry
     If AuditLog entries are present but EventLog hash is wrong → EventLog was tampered
     If both are wrong → investigate wider
  
  4. All entity counts match expectations
  5. Financial reconciliation passes (no discrepancies)
```

---

## 3. Communication Plan

### 3.1 Notification Matrix

| Event | Who to Notify | Channel | Timing |
|-------|--------------|---------|--------|
| P1 incident declared | Incident Commander, Tech Lead, Principal | Slack #incidents + PagerDuty | Immediate |
| P1 — data issue confirmed | All affected firm admins | In-app notification + email | Within 15 minutes |
| Recovery in progress | Status page update | status.bqecore.app | Every 15 minutes |
| Recovery complete | All users | In-app notification + email | Immediately after |
| P1 post-incident | All affected firms | Email from Principal | Within 24 hours |
| Monthly DR test results | Engineering team | Slack #reliability | After each test |

### 3.2 User Communication Templates

**Template A: Service Degradation (automated)**
```
Subject: BQE CORE — Temporary Service Disruption
Body:
  We are currently experiencing a service disruption affecting [feature/all features].
  
  YOUR DATA IS SAFE: All data you enter is being saved locally and will sync 
  automatically when service is restored. Please do not re-enter information.
  
  Current status: Investigating / Recovery in progress
  Estimated resolution: [ETA or "monitoring"]
  
  We will update you every 15 minutes. Status page: status.bqecore.app
```

**Template B: Data Issue Detected**
```
Subject: BQE CORE — Data Quality Notice [Action Required]
Body:
  We have identified a data quality issue affecting your firm's [time entries/invoices/etc.]
  from [date range].
  
  Impact: [specific description]
  
  We are actively correcting this issue. Your Finance team will receive a summary
  of all corrections within [timeframe]. No action is required from you at this time.
  
  If you have urgent billing concerns, please contact support@bqecore.app.
```

**Template C: Recovery Complete**
```
Subject: BQE CORE — Service Restored
Body:
  Service has been fully restored as of [timestamp].
  
  Summary of what occurred: [brief description]
  
  All data has been verified and is intact. [If corrections were made: 
  "A detailed correction report has been sent to your Finance administrator."]
  
  We apologize for the disruption. A post-incident report will be shared within 24 hours.
```

---

## 4. DR Team Roles

### 4.1 Role Definitions

| Role | Responsibility | Authority |
|------|---------------|-----------|
| **Incident Commander (IC)** | Coordinates the DR response. Single point of authority. Manages communication cadence. | Declare/close incidents. Authorize PITR restores. Contact clients. |
| **On-Call Engineer** | First responder. Executes technical steps. Reports to IC. | Activate read-only mode. Run health checks. Create snapshots. |
| **Senior Engineer** | Reviews and approves technical recovery steps. Provides expertise. | Approve PITR procedures. Sign off on recovery. |
| **Communications Lead** | Manages user-facing communication. Writes status updates. | Post to status page. Send user emails. |
| **Finance Liaison** | Validates financial data recovery. Reviews reconciliation. | Approve financial corrections. Sign off on billing data accuracy. |

### 4.2 Escalation Path

```
Alert fires
  │
  ▼
On-Call Engineer (0-5 min)
  │ Can resolve: P3/P4
  │ Cannot resolve or P1/P2: escalate
  ▼
Tech Lead / Senior Engineer (5-15 min)
  │ Can resolve: P2, some P1
  │ Cannot resolve or data breach: escalate
  ▼
Incident Commander (15+ min or P1)
  │ Manages full response
  │ Authorizes PITR, client communication
  ▼
Principal/CEO (P1 only, if client-impacting)
  Approves client notifications, legal review if needed
```

---

## 5. DR Testing Schedule

### 5.1 Quarterly Full DR Drill

**Schedule:** First Monday of Q1, Q2, Q3, Q4 at 09:00 UTC (staging environment)

**Drill scenarios (rotated quarterly):**
- Q1: Mass deletion recovery (Scenario 2)
- Q2: Failed upgrade recovery (Scenario 3)
- Q3: Logic bug with PITR (Scenario 1)
- Q4: Network partition + offline sync (Scenario 4)

**Drill procedure:**
```
1. Pre-drill: snapshot production data, import to staging
2. Execute the scenario (deliberately cause the failure in staging)
3. DR team responds as if production — measure actual RTO
4. Document: What worked? What took longer than expected?
5. Compare actual RTO to target RTO
6. Identify improvements
7. Update DR runbooks based on findings
```

**Pass criteria:**
- Critical scenario RTO ≤ 5 minutes
- Non-critical scenario RTO ≤ 30 minutes
- RPO = 0 (no data lost in drill recovery)
- All DR team roles filled and functional
- Communication templates sent on schedule
- Post-incident documentation complete within 1 hour

### 5.2 Monthly Restore Test

Automated restore test described in Backup & Restore Plan, Section 5.2. This verifies:
- Snapshots are restorable
- EventLog replay produces correct state
- All backup layers are functioning

### 5.3 Weekly Chaos Drill (Lightweight)

Every Wednesday at 14:00 UTC (staging):
- Rotate through 3 failure simulations (15 minutes each):
  - Circuit breaker activation and recovery
  - Feature flag kill switch
  - Offline write queue sync

---

## 6. Post-Incident Review Template

```markdown
# Post-Incident Review — [Incident ID]

**Date:** [YYYY-MM-DD]
**Duration:** [start time] - [end time] ([total duration])
**Severity:** P[1-4]
**IC:** [name]
**Engineers:** [names]

## Timeline

| Time (UTC) | Event |
|------------|-------|
| HH:MM | Alert fired / Issue first observed |
| HH:MM | On-call engineer engaged |
| HH:MM | [Key actions] |
| HH:MM | Recovery initiated |
| HH:MM | Service restored / Data verified |
| HH:MM | Incident closed |

## Impact Assessment

- **Users affected:** [number / percentage]
- **Firms affected:** [list]
- **Features affected:** [list]
- **Data affected:** [description — RPO confirmed = 0?]
- **Duration of disruption:** [minutes]

## Root Cause

[Technical description of what went wrong and why]

## Contributing Factors

- [Factor 1]
- [Factor 2]

## What Went Well

- [Thing 1]
- [Thing 2]

## What Needs Improvement

- [Issue 1 → Action Item → Owner → Due Date]
- [Issue 2 → Action Item → Owner → Due Date]

## Action Items

| Action | Owner | Priority | Due Date | Status |
|--------|-------|----------|----------|--------|
| [Action] | [Name] | P[1-4] | [Date] | Open |

## Metrics

- Time to detect: [minutes]
- Time to declare incident: [minutes]
- Time to first action: [minutes]
- Time to recovery: [minutes]
- RTO target met: Yes / No (actual: [minutes])
- RPO = 0 confirmed: Yes / No
```

---

*Document version 1.0 — BQE CORE Clone Disaster Recovery Plan*  
*Maintained by: Platform Engineering and Site Reliability Team*  
*Review cycle: Quarterly DR drill produces updates. Annual comprehensive review.*  
*Next DR drill: Q3 2026*
