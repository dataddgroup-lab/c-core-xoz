# Backup & Restore Plan

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Operations Reference Document

---

## 1. Overview

### 1.1 Purpose

This document defines the backup strategy, schedules, restore procedures, and verification protocols for the BQE CORE Clone application. Because the application runs on the Internet Computer (ICP) blockchain, the backup model differs significantly from traditional database backups:

**Key difference from traditional systems:**  
ICP provides **automatic, protocol-level state preservation** through subnet consensus checkpointing. Every committed write is automatically replicated to 13+ nodes. However, application-level backups are still essential for:
- Point-in-Time Recovery (PITR) for user error correction
- Compliance data retention
- Forensic investigation capability
- Cross-canister consistency validation
- External compliance exports

### 1.2 What Is Being Protected

| Data Category | Storage Location | Backup Strategy | Retention |
|--------------|-----------------|-----------------|-----------|
| Time entries (all statuses) | Canister stable memory | EventLog + Snapshot | 7 years |
| Approved invoices | Canister stable memory | EventLog + Snapshot | 7 years |
| Payroll records | Canister stable memory | EventLog + Snapshot | 7 years |
| Expense reports | Canister stable memory | EventLog + Snapshot | 7 years |
| Project data | Canister stable memory | EventLog + Snapshot | 10 years |
| GL journal entries | Canister stable memory | EventLog + Snapshot | 7 years |
| Audit logs | Separate AuditLog canister | Immutable + Export | 7 years |
| Firm settings | Canister stable memory | Snapshot | 3 years |
| User/role assignments | Canister stable memory | Snapshot | 3 years |
| Client records | Canister stable memory | Snapshot | 10 years |

### 1.3 RPO Guarantees

The backup strategy is designed to meet **RPO = 0** for all production data:
- Any write that returns success to the client is persisted in ICP consensus (cannot be lost)
- EventLog captures every write as an event — provides full history even if state is rolled back
- Snapshots provide fast restore baselines to minimize RTO

---

## 2. Backup Strategy

### Layer 1: ICP Protocol Checkpointing (Automatic)

**What it is:**  
The Internet Computer protocol automatically checkpoints canister state as part of its consensus mechanism. This is not "backup" in the traditional sense — it is the **baseline durability guarantee** of the platform.

**How it works:**
```
ICP Consensus Flow:
  1. Update call submitted
  2. BFT consensus round (13 nodes agree)
  3. State transition applied to canister state
  4. State checkpointed across all 13 nodes
  5. Checkpoint stored in node's local storage (replicated)
  
Checkpoint frequency: approximately every 500 consensus rounds
                      (~10-20 minutes under normal load)
                      
Checkpoint storage: each of 13 nodes stores the checkpoint
                    independently in their local storage
                    
Recovery from checkpoint: ICP node restart automatically
                          loads the latest checkpoint
```

**No application code required.** This layer operates entirely at the protocol level.

**Limitations:**
- Checkpoints are managed by ICP protocol, not the application
- Cannot request a checkpoint at a specific application-level event
- Checkpoints represent state at a specific block height, not at a specific business event
- Access to ICP checkpoints for manual restore requires DFINITY/node provider support

### Layer 2: Application Snapshots (SnapshotManager)

**What it is:**  
Application-level full state serialization to a compact representation, stored in a separate "snapshot" stable variable. Enables fast restore without replaying the full EventLog.

**Snapshot contents:**
```motoko
public type SnapshotPayload = {
  metadata : SnapshotMetadata;
  timeEntries : [(Text, TimeEntry)];
  projects : [(Text, Project)];
  invoices : [(Text, Invoice)];
  expenses : [(Text, Expense)];
  clients : [(Text, Client)];
  users : [(Text, UserProfile)];
  firms : [(Text, Firm)];
  payrollBatches : [(Text, PayrollBatch)];
  journalEntries : [(Text, JournalEntry)];
  projectPhases : [(Text, ProjectPhase)];
  billingRates : [(Text, BillingRate)];
  eventSequenceAtSnapshot : Nat;  // EventLog sequence number
  checksum : Text;                // SHA256 of all entities
};

public type SnapshotMetadata = {
  id : Text;
  createdAt : Int;
  createdBy : Text;
  firmId : ?Text;  // null = global (all firms)
  entityCounts : {
    timeEntries : Nat;
    projects : Nat;
    invoices : Nat;
    expenses : Nat;
    clients : Nat;
    users : Nat;
    firms : Nat;
  };
  eventSequence : Nat;
  schemaVersion : Nat;
  checksum : Text;
  isVerified : Bool;
};
```

**Snapshot creation code:**
```motoko
public shared(msg) func createSnapshot(firmId : ?Text) : async Result.Result<Text, Text> {
  requireAdminOrSystem(msg.caller);
  
  // Collect all entities (filtered by firmId if specified)
  let filteredTimeEntries = switch firmId {
    case null timeEntries.entries();
    case (?fid) Iter.filter(timeEntries.entries(), func(_, e : TimeEntry) { e.firmId == fid });
  };
  
  let snapshotId = generateUUID();
  let payload : SnapshotPayload = {
    metadata = {
      id = snapshotId;
      createdAt = Time.now();
      createdBy = Principal.toText(msg.caller);
      firmId;
      entityCounts = {
        timeEntries = Iter.size(filteredTimeEntries);
        // ... other counts
      };
      eventSequence = eventSequenceCounter;
      schemaVersion = currentSchemaVersion;
      checksum = ""; // filled below
      isVerified = false;
    };
    timeEntries = Iter.toArray(filteredTimeEntries);
    // ... other entities
    eventSequenceAtSnapshot = eventSequenceCounter;
    checksum = ""; // filled below
  };
  
  let checksum = computePayloadChecksum(payload);
  let verifiedPayload = {
    payload with
    metadata = { payload.metadata with checksum; isVerified = true };
    checksum;
  };
  
  snapshots.put(snapshotId, verifiedPayload);
  #ok(snapshotId)
};
```

### Layer 3: Event Log (Continuous)

**What it is:**  
An append-only log of every write operation, with the complete entity state included in the `payload` field. This is the most granular backup layer.

**Key properties:**
- Every successful write creates an EventLog entry
- The EventLog `payload` field contains JSON of the entity state BEFORE and AFTER the change
- The EventLog forms a complete history of all state changes
- Hash chain links entries — any tampering is detectable
- EventLog is never truncated or purged (compliance requirement: 7 years)

**Event capture pattern:**
```motoko
// Every write function follows this pattern
public shared(msg) func updateProjectBudget(
  projectId : Text,
  newBudget : Int,
  expectedVersion : Nat,
  idempotencyKey : Text
) : async Result.Result<Project, Text> {
  // 1. Load current state
  let project = switch (projects.get(projectId)) {
    case null { return #err("Project not found") };
    case (?p) p;
  };
  
  // 2. Optimistic lock check
  if (project.version != expectedVersion) {
    return #err("Conflict: version mismatch");
  };
  
  // 3. Business validation
  if (newBudget < 0) { return #err("Budget cannot be negative") };
  
  // 4. Compute new state
  let before = toJSON(project);
  let updated = { project with budget = newBudget; version = project.version + 1; updatedAt = Time.now() };
  let after = toJSON(updated);
  
  // 5. Write event FIRST (source of truth)
  let eventResult = await eventLog.appendEvent(
    project.firmId,
    #ProjectBudgetUpdated,
    toJSON({ projectId; before = project.budget; after = newBudget; changedBy = Principal.toText(msg.caller) }),
    ?idempotencyKey
  );
  
  // 6. Update state (derived from event)
  projects.put(projectId, updated);
  
  // 7. Audit log
  ignore await auditLog.append({
    action = "PROJECT_BUDGET_UPDATED";
    before = ?before;
    after = ?after;
    // ...
  });
  
  #ok(updated)
};
```

### Layer 4: Manual Export (Admin-Triggered)

**What it is:**  
Admin-triggered export of all firm data to a portable format for external storage, compliance filing, or migration purposes.

```motoko
public type ComplianceExport = {
  exportId : Text;
  firmId : Text;
  exportedAt : Int;
  exportedBy : Text;
  dataRange : { from : Int; to : Int };
  format : Text;  // "json" | "csv"
  contents : {
    timeEntries : [TimeEntry];
    invoices : [Invoice];
    payrollBatches : [PayrollBatch];
    journalEntries : [JournalEntry];
    expenses : [Expense];
    events : [Event];
    auditEntries : [AuditEntry];
  };
  checksum : Text;
};

public shared(msg) func exportForCompliance(
  firmId : Text,
  from : Int,
  to : Int
) : async Result.Result<ComplianceExport, Text> {
  requireFinanceOrAdmin(msg.caller, firmId);
  // ... export implementation
};
```

---

## 3. Backup Schedule

### 3.1 Continuous (Every Write)

| Trigger | Action | Storage | Retention |
|---------|--------|---------|-----------|
| Every successful write | `EventLog.appendEvent()` called | Canister stable memory | 7 years |
| Every authorization failure | `AuditLog.append()` called | AuditLog canister stable memory | 7 years |
| Every successful write | `AuditLog.append()` called | AuditLog canister stable memory | 7 years |

### 3.2 Every 15 Minutes (Incremental Snapshot)

```motoko
system func heartbeat() : async () {
  let now = Time.now();
  let FIFTEEN_MINUTES : Int = 15 * 60 * 1_000_000_000_000; // nanoseconds
  
  let lastSnapshotTime = switch (latestSnapshot) {
    case null 0;
    case (?s) s.metadata.createdAt;
  };
  
  if (now - lastSnapshotTime >= FIFTEEN_MINUTES) {
    // Create incremental snapshot (changes since last full snapshot)
    ignore await createIncrementalSnapshot();
  };
};
```

**Incremental snapshot captures:**
- All entities modified since the last full snapshot (based on `updatedAt` timestamp)
- EventLog entries since last snapshot sequence number
- Delta checksum (hash of changes only)

### 3.3 Daily (Full Snapshot)

Triggered at midnight UTC via heartbeat:
```motoko
if (isNewDay(now, lastFullSnapshotTime)) {
  ignore await createSnapshot(null); // Full global snapshot
};
```

**Full snapshot captures:**
- All entities in all firms
- Complete EventLog summary
- Entity counts for verification
- Full checksum

### 3.4 Weekly (Compliance Export)

Every Sunday at 00:00 UTC:
- Full JSON export of all data for all firms
- Stored in Compliance Export buffer
- Available for admin download via `getComplianceExports()`
- Retained for 7 years (then auto-purged if within compliance window)

### 3.5 Schedule Summary

| Frequency | Type | Trigger | Content | Retention |
|-----------|------|---------|---------|-----------|
| **Every write** | EventLog entry | Every update call | Full event with before/after | 7 years |
| **Every write** | Audit entry | Every update call | Security audit trail | 7 years |
| **Every 15 min** | Incremental snapshot | Heartbeat | Changed entities + event delta | 90 days |
| **Daily** | Full snapshot | Heartbeat (midnight UTC) | All entities + full checksum | 1 year |
| **Weekly** | Compliance export | Heartbeat (Sunday midnight) | Full JSON data package | 7 years |
| **On-demand** | Admin snapshot | Manual admin trigger | All entities or per-firm | Until deleted |
| **Pre-upgrade** | Pre-upgrade snapshot | Automated, before each deploy | Full entities + events | 30 days |

---

## 4. Restore Procedures

### 4.1 Restore from Full Snapshot

**Use case:** Recovering from a major data corruption or accidental bulk deletion  
**Estimated time:** 5-20 minutes depending on data volume  
**Skill required:** Senior engineer or on-call operator

**Prerequisites:**
- Have Admin principal credentials
- Have dfx CLI configured for the production canister
- Identify the target snapshot ID (use `listSnapshots()`)

**Step-by-step procedure:**

```
STEP 1: Identify the target snapshot
  
  // List available snapshots (sorted by date, newest first)
  dfx canister call bqecore listSnapshots '(null)'
  
  // Expected output:
  // [
  //   { id = "snapshot-2026-03-14-00:00:00"; createdAt = ...; entityCounts = {...}; checksum = "..." },
  //   ...
  // ]
  
  // Choose the snapshot BEFORE the corruption event
  // Note the snapshot ID and eventSequence

STEP 2: Verify the snapshot integrity

  dfx canister call bqecore verifySnapshot '("snapshot-2026-03-14-00:00:00")'
  
  // Expected: #ok("Snapshot verified. Checksum matches. 1,247 entities.")
  // If #err: choose a different snapshot

STEP 3: Activate read-only mode (prevent new writes during restore)

  dfx canister call bqecore setReadOnlyMode '(true)'
  
  // Verify: all write endpoints return "System is in read-only mode"

STEP 4: Apply the snapshot restore

  dfx canister call bqecore restoreFromSnapshot '("snapshot-2026-03-14-00:00:00")'
  
  // Expected: #ok("Snapshot applied. Restored 1,247 entities. Event sequence: 45,892.")
  // This replaces current state with snapshot state

STEP 5: Replay EventLog events after the snapshot (to recover events not in snapshot)

  // If the snapshot is from 14th and the incident was on 15th at 2pm,
  // replay events from snapshot sequence to the incident time
  
  dfx canister call bqecore replayEventsUntil '(45892, 1742040000000000000)' 
  // (startSequence, endTimestamp in nanoseconds)
  
  // Expected: #ok("Replayed 389 events. New event sequence: 46,281.")

STEP 6: Verify restored state

  // Check entity counts match expected
  dfx canister call bqecore getEntityCounts '()'
  
  // Run integrity check
  dfx canister call bqecore runIntegrityCheck '()'
  
  // Expected: #ok({ timeEntries = 1,842; invoices = 234; ... ; allChecksPass = true })

STEP 7: Deactivate read-only mode

  dfx canister call bqecore setReadOnlyMode '(false)'

STEP 8: Notify users

  Post to status page: "Service restored. All data recovered successfully."
  
STEP 9: Post-incident review

  Document: What failed? When? Which snapshot was used? Time taken? 
  What verification was performed? Were any events lost (should be zero)?
```

### 4.2 Restore from Incremental Snapshot

**Use case:** Recovering to a specific time within the last 24 hours  
**Estimated time:** 5-15 minutes

```
STEP 1: List incremental snapshots for the target time window

  dfx canister call bqecore listIncrementalSnapshots '(startTime, endTime)'

STEP 2: Find the last full snapshot before the target time

  dfx canister call bqecore getLastFullSnapshotBefore '(targetTimestamp)'

STEP 3: Restore from full snapshot (see 4.1 steps 2-4)

STEP 4: Apply incremental snapshots in order (from full snapshot to target time)

  for snapshot_id in incrementals:
    dfx canister call bqecore applyIncrementalSnapshot '("snapshot_id")'

STEP 5: Apply any remaining EventLog events not covered by incrementals

  dfx canister call bqecore replayEventsUntil '(lastSnapshotSequence, targetTimestamp)'

STEP 6: Verify and re-activate (see 4.1 steps 6-9)
```

### 4.3 Point-in-Time Recovery (PITR) via EventLog

**Use case:** Recovering to a precise moment between snapshots, or correcting a specific error  
**Estimated time:** 10-60 minutes (depends on event replay volume)  
**Best for:** Correcting accidental deletions where exact time is known

```
STEP 1: Identify the target recovery point

  // Option A: Use a timestamp
  TARGET_TIMESTAMP = 1742040000000000000  // nanoseconds (ICP time)
  
  // Option B: Use an event sequence number
  dfx canister call bqecore findEventNearTimestamp '(1742040000000000000)'
  // Returns: { sequence = 46,281; timestamp = ...; eventType = "TimeEntryApproved"; ... }

STEP 2: Find the last full snapshot before the target time

  dfx canister call bqecore getLastFullSnapshotBefore '(TARGET_TIMESTAMP)'
  // Returns: snapshot from midnight (sequence 45,892)

STEP 3: Activate read-only mode

  dfx canister call bqecore setReadOnlyMode '(true)'

STEP 4: Restore from the baseline snapshot

  dfx canister call bqecore restoreFromSnapshot '("snapshot-2026-03-14-00:00:00")'

STEP 5: Replay events from snapshot sequence to target sequence

  dfx canister call bqecore replayEventRange '(45892, 46281)'
  
  // This applies all 389 events between the snapshot and the target point
  // Each event recreates the exact state change it originally caused

STEP 6: Verify event log integrity

  dfx canister call bqecore verifyEventLogIntegrity '(45892, 46281)'
  // Expected: #ok("Hash chain verified. All 389 events valid.")

STEP 7: Verify entity state matches expected

  // Run spot checks on known entities:
  dfx canister call bqecore getTimeEntry '("entry-id-abc")'
  // Should return the state at the target point in time

STEP 8: Deactivate read-only mode

  dfx canister call bqecore setReadOnlyMode '(false)'
```

### 4.4 Emergency Restore from ICP Protocol State

**Use case:** Application-level backups are insufficient; need subnet-level recovery  
**Estimated time:** Hours to days (requires ICP support involvement)  
**Use this:** Only if all application-level restore procedures have failed AND the subnet checkpoint is the only option

```
ESCALATION PATH:
  1. Contact DFINITY Foundation support via:
     - ICP Developer Forum: forum.dfinity.org
     - DFINITY Support: support.dfinity.org
     - ICP Discord: #developer-support
  
  2. Provide:
     - Canister ID
     - Target recovery block height (if known)
     - Description of the failure scenario
     - Evidence that application-level recovery is not possible
  
  3. DFINITY/subnet teams can:
     - Provide the subnet state at a specific checkpoint
     - Assist with subnet recovery procedures
     - Guide canister state inspection
  
NOTE: This is an extreme measure. The ICP protocol guarantees that committed state
is preserved across all 13 nodes. If 13+ nodes have simultaneously failed (which
would require a catastrophic global event), DFINITY support is the appropriate path.
```

---

## 5. Backup Verification

### 5.1 Automated Verification (Daily)

```motoko
// Runs daily via heartbeat
private func runDailyVerification() : async () {
  // 1. Verify latest full snapshot checksum
  let snapshot = switch (latestFullSnapshot) {
    case null { return }; // No snapshot yet
    case (?s) s;
  };
  
  let checksumValid = await verifySnapshotChecksum(snapshot.id);
  if (not checksumValid) {
    // ALERT: snapshot checksum mismatch
    ignore await notifyAdmin("SNAPSHOT_CHECKSUM_FAILURE",
      "Daily snapshot checksum verification failed for: " # snapshot.id);
  };
  
  // 2. Verify EventLog hash chain (last 10,000 events)
  let recentSequence = eventSequenceCounter;
  let chainValid = await eventLog.verifyHashChain(
    Nat.max(0, recentSequence - 10000),
    recentSequence
  );
  if (not chainValid) {
    ignore await notifyAdmin("EVENTLOG_CHAIN_FAILURE",
      "EventLog hash chain verification failed in recent events");
  };
  
  // 3. Verify entity count consistency
  let consistency = await verifyEntityConsistency();
  if (not consistency.allPass) {
    ignore await notifyAdmin("CONSISTENCY_CHECK_FAILURE",
      "Entity consistency check failed: " # consistency.details);
  };
};
```

### 5.2 Monthly Restore Test

A restore test is performed monthly in the staging environment:

```
MONTHLY RESTORE TEST PROCEDURE:
  
  Date: First Sunday of each month, 02:00 UTC
  Environment: Staging canister (separate from production)
  
  1. Export production snapshot to staging:
     dfx canister call bqecore exportSnapshot '("latest-daily-snapshot")'
     // Outputs JSON blob of snapshot payload
  
  2. Import snapshot to staging:
     dfx canister call bqecore-staging importSnapshot '(snapshot_json)'
  
  3. Replay last 24 hours of EventLog events in staging:
     dfx canister call bqecore exportEventRange '(startSeq, endSeq)'
     dfx canister call bqecore-staging replayEventBatch '(events_json)'
  
  4. Run full verification in staging:
     dfx canister call bqecore-staging runFullVerification '()'
     // Expected: all checks pass
  
  5. Compare entity counts between production and staging:
     prod_counts = dfx canister call bqecore getEntityCounts '()'
     staging_counts = dfx canister call bqecore-staging getEntityCounts '()'
     // All counts should match within 24h of write activity
  
  6. Run sample data spot checks:
     - Get 5 random time entries from each firm
     - Compare between production and staging
     - All should match the snapshot point-in-time state
  
  7. Document results in: docs/restore-test-results/YYYY-MM-DD.md
  
  PASS CRITERIA: All entity counts match, all spot checks match, no checksum failures
  FAIL CRITERIA: Any mismatch → immediate alert + root cause investigation
```

### 5.3 Verification Checklist

Before any production restore:
- [ ] Target snapshot identified (correct date/time)
- [ ] Target snapshot checksum verified
- [ ] Read-only mode activated
- [ ] EventLog integrity check passed (from snapshot to target time)
- [ ] Entity counts match expectation before restore
- [ ] Post-restore entity counts match expected
- [ ] Post-restore spot checks on 5+ random entities
- [ ] Read-only mode deactivated
- [ ] User notification sent
- [ ] Post-incident documentation filed

---

## 6. Recovery Time Estimates

| Restore Type | Data Volume (1 firm) | Estimated Time | Verification Time | Total RTO |
|-------------|---------------------|----------------|-------------------|-----------|
| Snapshot activate read-only | N/A | 5 seconds | N/A | 5s |
| Latest snapshot restore | 10,000 entities | ~2 minutes | ~3 minutes | ~5 minutes |
| Latest snapshot restore | 100,000 entities | ~5 minutes | ~10 minutes | ~15 minutes |
| PITR (1 hour of events) | 1,000 events | ~5 minutes | ~5 minutes | ~10 minutes |
| PITR (24 hours of events) | 10,000 events | ~15 minutes | ~10 minutes | ~25 minutes |
| PITR (7 days of events) | 70,000 events | ~45 minutes | ~15 minutes | ~60 minutes |
| Full compliance export | 100,000 entities | ~10 minutes | ~5 minutes | ~15 minutes |
| Monthly restore test | Full production copy | ~30 minutes | ~30 minutes | ~60 minutes |

---

## 7. Runbook: On-Call Engineer Restore Procedures

### Scenario A: User Reports "My data is gone"

```
1. DO NOT PANIC. Check first:
   a. Is the user looking in the right place? (correct firm, date range, status filter)
   b. Is there an in-progress sync? (check SyncManager status)
   c. Has the data been soft-deleted? (check AuditLog for deletion events)

2. If data was deleted (AuditLog shows deletion):
   a. Identify the deletion timestamp from AuditLog
   b. Confirm with user what data is missing (IDs, date range)
   c. Escalate to Senior Engineer for PITR procedure (Section 4.3)

3. If data was never created (user error):
   a. Confirm with user: was the data actually saved? Check write queue sync status.
   b. If write queue has pending items: trigger manual sync
   c. If data was never submitted: user must re-enter
```

### Scenario B: Finance Reports Billing Numbers Are Wrong

```
1. Identify the affected invoices/entries (date range, firm, client)
2. Check EventLog for the calculation event
3. Compare EventLog payload with current state — do they match?
4. If mismatch: trigger recompute for affected entities
5. If EventLog shows wrong calculation was originally written:
   a. Identify the bug (code review)
   b. Fix the calculation logic
   c. Identify all affected entries using EventLog query
   d. Apply corrections as new adjustment events
   e. No restore needed — corrections are applied on top of history
```

### Scenario C: Post-Deployment State Corruption

```
1. CHECK FIRST: ICP upgrade is atomic — if preupgrade failed, old version is still running
2. Run health check: dfx canister call bqecore fullHealthCheck '()'
3. If health check fails or shows degraded:
   a. Activate read-only mode immediately
   b. Identify when the issue started (post-upgrade timestamp)
   c. Check if a pre-upgrade snapshot exists
   d. Follow Section 4.1 procedure with the pre-upgrade snapshot
   e. Re-deploy the previous (known-good) wasm
```

### Scenario D: Cycles Exhaustion Warning

```
1. Monitor: cycles balance < 1T cycles (warning threshold)
2. Top up cycles via ICP NNS:
   a. Transfer ICP to NNS
   b. Burn ICP for cycles
   c. Send cycles to canister via dfx
3. If cycles are exhausted (canister frozen):
   a. NO DATA LOSS — frozen canisters retain stable memory
   b. Top up cycles (same as above)
   c. Canister resumes automatically
   d. Sync any queued offline writes
```

---

*Document version 1.0 — BQE CORE Clone Backup & Restore Plan*  
*Maintained by: Platform Engineering and Site Reliability Team*  
*Review cycle: Quarterly, or after any restore event*
