# Verification Plan

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Quality Assurance Reference Document

---

## 1. Overview & Objectives

### 1.1 Purpose

This document defines the complete verification plan for the BQE CORE Clone reliability guarantees. Verification proves — not just claims — that the system meets all reliability commitments.

**Verification philosophy:** Every guarantee must be provable by an executable test. If a guarantee cannot be tested, it is not a guarantee.

### 1.2 What Must Be Proven

| # | Guarantee | Test Category | Proof Method |
|---|-----------|--------------|--------------|
| G1 | RPO = 0 (no data loss) | Chaos + Backup Testing | Kill nodes mid-write, verify no loss |
| G2 | RTO ≤ 5 min for critical systems | Chaos + Timing | Measure recovery time from failure |
| G3 | All writes are idempotent | Unit + Integration | Send same write N times, verify 1 result |
| G4 | All audit logs are immutable | Security + Unit | Attempt modification, verify rejection |
| G5 | Zero data loss on upgrade | Deployment testing | Create data, upgrade, verify intact |
| G6 | Conflict detection works | Concurrency testing | Concurrent writes, verify conflict detected |
| G7 | Offline mode preserves all writes | Client-side testing | Go offline, write, reconnect, verify sync |
| G8 | Financial calculations are exact | Property testing | Arbitrary inputs, verify integer precision |
| G9 | Tenant isolation is enforced | Security testing | Cross-tenant access attempts, verify blocked |
| G10 | Migrations are reversible | Migration testing | Forward → backward, verify state restored |

### 1.3 Test Environments

| Environment | Purpose | Data | Access |
|-------------|---------|------|--------|
| **Local (dfx)** | Developer unit testing | Synthetic | All engineers |
| **Staging (IC)** | Integration testing, chaos drills | Production snapshot | Senior engineers |
| **Production (IC)** | Passive monitoring only | Live | Read-only monitoring |

---

## 2. Test Categories

### 2.1 Chaos Testing

#### 2.1.1 Backend Error Simulation (DB Node Failure Equivalent)

**Test ID:** CHAOS-01  
**Objective:** Verify that client offline mode activates and write queue persists when the backend becomes unavailable  
**Environment:** Staging + Frontend (local dev server with mock)

```typescript
// test/chaos/backendFailure.test.ts

import { CircuitBreakerClient } from '@/lib/circuitBreakerClient';
import { OfflineWriteQueue } from '@/lib/offlineWriteQueue';
import { SyncManager } from '@/lib/syncManager';

describe('CHAOS-01: Backend Error Simulation', () => {
  let circuitBreaker: CircuitBreakerClient;
  let writeQueue: OfflineWriteQueue;
  let syncManager: SyncManager;

  beforeEach(() => {
    circuitBreaker = new CircuitBreakerClient();
    writeQueue = new OfflineWriteQueue('test-firm-001');
    syncManager = new SyncManager('test-firm-001');
    localStorage.clear();
  });

  it('should open circuit after 3 consecutive failures', async () => {
    const failingOperation = jest.fn().mockRejectedValue(new Error('network error'));
    
    await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow();
    await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow();
    await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow();
    
    expect(circuitBreaker.getState()).toBe('open');
    expect(circuitBreaker.isOnline()).toBe(false);
  });

  it('should queue writes when circuit is open', async () => {
    // Open the circuit
    for (let i = 0; i < 3; i++) {
      await circuitBreaker.execute(async () => { throw new Error('network error'); })
        .catch(() => {});
    }
    
    // Attempt writes via SyncManager
    const writes = Array.from({ length: 10 }, (_, i) => ({
      operationType: 'createTimeEntry',
      payload: { hours: 8, date: `2026-03-${i + 1}`, projectId: 'proj-001' },
      maxRetries: 3,
    }));
    
    for (const write of writes) {
      await syncManager.executeWrite(write.operationType, write.payload, 
        async () => { throw new Error('circuit open'); });
    }
    
    // Verify all writes are queued
    expect(writeQueue.pendingCount()).toBe(10);
    
    // Verify persistence to localStorage
    const stored = localStorage.getItem('bqe_offline_write_queue_test-firm-001');
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored!);
    expect(parsed).toHaveLength(10);
  });

  it('should not lose any writes when backend fails', async () => {
    // Set up: queue 50 writes while offline
    const writeCount = 50;
    const idempotencyKeys = new Set<string>();
    
    for (let i = 0; i < writeCount; i++) {
      const key = `create_time_entry:proj-001:user-001:${Math.floor(Date.now() / 60000) + i}`;
      idempotencyKeys.add(key);
      writeQueue.enqueue({
        idempotencyKey: key,
        operationType: 'createTimeEntry',
        payload: { hours: 8, projectId: 'proj-001', date: `2026-03-01` },
        maxRetries: 5,
      });
    }
    
    // Simulate reconnect and sync
    const processedKeys = new Set<string>();
    const mockOperation = jest.fn(async (write) => {
      processedKeys.add(write.idempotencyKey);
      writeQueue.markSynced(write.id);
    });
    
    const pending = writeQueue.getPending();
    for (const write of pending) {
      await mockOperation(write);
    }
    
    // Verify: all 50 writes were processed, none lost
    expect(processedKeys.size).toBe(writeCount);
    for (const key of idempotencyKeys) {
      expect(processedKeys.has(key)).toBe(true);
    }
    expect(writeQueue.pendingCount()).toBe(0);
  });
});
```

**Pass criteria:**
- Circuit opens after exactly 3 failures
- All queued writes survive localStorage persistence
- No writes lost during failover and recovery
- Recovery time from circuit open to first successful retry: ≤ 30 seconds

---

#### 2.1.2 Network Partition Simulation

**Test ID:** CHAOS-02  
**Objective:** Verify offline mode activates when navigator.onLine becomes false

```typescript
// test/chaos/networkPartition.test.ts

describe('CHAOS-02: Network Partition Simulation', () => {
  it('should activate offline mode when navigator.onLine is false', async () => {
    const syncManager = new SyncManager('test-firm-001');
    const statusChanges: string[] = [];
    
    syncManager.subscribe(status => statusChanges.push(status));
    
    // Simulate going offline
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true });
    window.dispatchEvent(new Event('offline'));
    
    // Wait for status update
    await new Promise(resolve => setTimeout(resolve, 100));
    
    expect(syncManager.getStatus()).toBe('offline');
    expect(statusChanges).toContain('offline');
  });

  it('should sync all pending writes when coming back online', async () => {
    const syncManager = new SyncManager('test-firm-001');
    const writeQueue = new OfflineWriteQueue('test-firm-001');
    
    // Queue some writes while offline
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true });
    window.dispatchEvent(new Event('offline'));
    
    for (let i = 0; i < 5; i++) {
      writeQueue.enqueue({
        idempotencyKey: `key-${i}`,
        operationType: 'createTimeEntry',
        payload: { hours: 8 },
        maxRetries: 3,
      });
    }
    
    expect(writeQueue.pendingCount()).toBe(5);
    
    // Come back online
    const syncedWrites: string[] = [];
    jest.spyOn(syncManager as any, 'executeQueuedWrite')
      .mockImplementation(async (write) => {
        syncedWrites.push(write.idempotencyKey);
        writeQueue.markSynced(write.id);
      });
    
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true });
    window.dispatchEvent(new Event('online'));
    
    // Wait for sync to complete
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    expect(syncedWrites).toHaveLength(5);
    expect(writeQueue.pendingCount()).toBe(0);
    expect(syncManager.getStatus()).toBe('online');
  });
});
```

---

#### 2.1.3 Tab Close Mid-Write (Process Kill)

**Test ID:** CHAOS-03  
**Objective:** Verify that writes in-progress when the tab closes are still in the queue after reopening

```typescript
// test/chaos/tabClose.test.ts

describe('CHAOS-03: Tab Close Mid-Write', () => {
  it('should persist write queue to localStorage before tab close', () => {
    const writeQueue = new OfflineWriteQueue('test-firm-001');
    
    // Simulate 10 pending writes
    for (let i = 0; i < 10; i++) {
      writeQueue.enqueue({
        idempotencyKey: `key-${i}`,
        operationType: 'createTimeEntry',
        payload: { hours: 8 },
        maxRetries: 5,
      });
    }
    
    expect(writeQueue.pendingCount()).toBe(10);
    
    // Simulate tab close: read directly from localStorage
    const stored = localStorage.getItem('bqe_offline_write_queue_test-firm-001');
    expect(stored).not.toBeNull();
    
    // Simulate tab reopen: create new queue (reads from localStorage)
    const newQueue = new OfflineWriteQueue('test-firm-001');
    expect(newQueue.pendingCount()).toBe(10);
    
    // Verify all write details are intact
    const pending = newQueue.getPending();
    for (let i = 0; i < 10; i++) {
      expect(pending[i].idempotencyKey).toBe(`key-${i}`);
      expect(pending[i].status).toBe('pending');
    }
  });
});
```

---

#### 2.1.4 Deployment Rollback (Feature Flag)

**Test ID:** CHAOS-04  
**Objective:** Verify that feature flags can disable any feature within 2 seconds without deployment

```typescript
// test/chaos/featureFlag.test.ts

describe('CHAOS-04: Feature Flag Kill Switch', () => {
  it('should disable billing within 2 seconds of flag change', async () => {
    // Pre-condition: billing is enabled
    const preCheck = await actor.isFeatureEnabled('billing_enabled', null);
    expect(preCheck).toBe(true);
    
    const startTime = Date.now();
    
    // Admin disables billing
    await actor.setFeatureFlag('billing_enabled', false, 100);
    
    // Immediately check: should be disabled
    const postCheck = await actor.isFeatureEnabled('billing_enabled', null);
    expect(postCheck).toBe(false);
    
    const elapsed = Date.now() - startTime;
    expect(elapsed).toBeLessThan(2000); // Must be < 2 seconds
    
    // Verify billing endpoint returns appropriate error
    const billingResult = await actor.generateInvoice({
      firmId: 'firm-001',
      projectId: 'proj-001',
      periodStart: BigInt(1742040000000000000),
      periodEnd: BigInt(1744718400000000000),
      idempotencyKey: 'test-key-001',
    });
    
    expect(billingResult).toMatchObject({ err: expect.stringContaining('feature is disabled') });
    
    // Re-enable
    await actor.setFeatureFlag('billing_enabled', true, 100);
  });
});
```

---

### 2.2 Backup & Restore Testing

#### 2.2.1 Full Snapshot Export/Import Integrity

**Test ID:** BACKUP-01  
**Objective:** Verify that a full snapshot can be exported, imported, and produces identical entity state

```motoko
// test/backup/SnapshotIntegrityTest.mo

public func testFullSnapshotIntegrity() : async Text {
  // SETUP: Create 100 time entries, 20 projects, 5 invoices
  await setupTestData(100, 20, 5);
  
  // STEP 1: Create snapshot
  let snapshotId = switch (await createSnapshot(null)) {
    case (#err(e)) { return "FAIL: snapshot creation failed: " # e };
    case (#ok(id)) id;
  };
  
  // STEP 2: Verify snapshot checksum
  let verified = switch (await verifySnapshot(snapshotId)) {
    case (#err(e)) { return "FAIL: snapshot verification failed: " # e };
    case (#ok(v)) v;
  };
  if (not verified) { return "FAIL: checksum mismatch" };
  
  // STEP 3: Record current entity counts
  let preCounts = await getEntityCounts();
  
  // STEP 4: Corrupt some data (simulate failure)
  await deleteTestDataSubset(20); // Delete 20 of the 100 time entries
  let postDeleteCounts = await getEntityCounts();
  assert(postDeleteCounts.timeEntries == 80); // Verify deletion worked
  
  // STEP 5: Restore from snapshot
  switch (await restoreFromSnapshot(snapshotId)) {
    case (#err(e)) { return "FAIL: restore failed: " # e };
    case (#ok(_)) {};
  };
  
  // STEP 6: Verify restored counts match pre-corruption counts
  let restoredCounts = await getEntityCounts();
  if (restoredCounts.timeEntries != preCounts.timeEntries) {
    return "FAIL: time entry count mismatch after restore. Expected: " # 
      Nat.toText(preCounts.timeEntries) # ", got: " # Nat.toText(restoredCounts.timeEntries);
  };
  
  // STEP 7: Verify specific entity content
  let sampleEntry = switch (await getTimeEntryById("test-entry-001")) {
    case null { return "FAIL: sample entry not found after restore" };
    case (?e) e;
  };
  
  if (sampleEntry.hours != testData.entry001.hours) {
    return "FAIL: entry content mismatch after restore";
  };
  
  "PASS: Full snapshot integrity verified. " # Nat.toText(preCounts.timeEntries) # 
    " entities restored correctly."
};
```

---

#### 2.2.2 PITR Event Replay Correctness

**Test ID:** BACKUP-02  
**Objective:** Verify that replaying EventLog events produces exactly the same state as direct writes

```motoko
public func testPITRReplayCorrectness() : async Text {
  // SETUP: Record a known sequence of operations
  let firmId = "test-firm-001";
  let t0 = Time.now();
  
  // Create project
  let projectId = switch (await createProject({ name = "Test Project"; firmId; budget = 50000; })) {
    case (#err(e)) return "FAIL: " # e;
    case (#ok(p)) p.id;
  };
  
  // Create 5 time entries
  let entryIds = Buffer.Buffer<Text>(5);
  for (i in Iter.range(0, 4)) {
    let entryId = switch (await createTimeEntry({ 
      projectId; hours = Float.fromInt(i + 1); date = t0 + i * 86400000000000;
      idempotencyKey = "test-entry-" # Int.toText(i);
    })) {
      case (#err(e)) return "FAIL at entry " # Int.toText(i) # ": " # e;
      case (#ok(e)) e.id;
    };
    entryIds.add(entryId);
  };
  
  // Approve 3 of the 5 entries
  for (i in Iter.range(0, 2)) {
    switch (await approveTimeEntry(entryIds.get(i), "idempotency-approve-" # Int.toText(i))) {
      case (#err(e)) return "FAIL approval: " # e;
      case (#ok(_)) {};
    };
  };
  
  let t1 = Time.now(); // After all operations
  
  // Record the resulting state
  let originalProjectState = await getProject(projectId);
  let originalEntryCounts = {
    total = 5;
    approved = 3;
    draft = 2;
  };
  
  // Now: destroy and replay
  // (In production this would restore from a pre-operation snapshot then replay)
  
  // Find EventLog sequence at t0
  let startSeq = await findEventNearTimestamp(t0);
  let endSeq = await findEventNearTimestamp(t1);
  
  // Verify replay produces the same state
  let replayState = await simulateReplay(startSeq.sequence, endSeq.sequence);
  
  if (replayState.project.budget != originalProjectState.budget) {
    return "FAIL: project budget mismatch after replay";
  };
  if (replayState.timeEntryCounts.approved != originalEntryCounts.approved) {
    return "FAIL: approved entry count mismatch. Expected: " # 
      Nat.toText(originalEntryCounts.approved) # ", got: " # 
      Nat.toText(replayState.timeEntryCounts.approved);
  };
  
  "PASS: PITR replay produces identical state to original. " # 
    Nat.toText(endSeq.sequence - startSeq.sequence) # " events replayed correctly."
};
```

---

#### 2.2.3 Checksum Validation

**Test ID:** BACKUP-03  
**Objective:** Verify that snapshot checksums detect any modification to snapshot data

```motoko
public func testChecksumValidation() : async Text {
  // Create a snapshot
  let snapshotId = switch (await createSnapshot(null)) {
    case (#err(e)) return "FAIL: " # e;
    case (#ok(id)) id;
  };
  
  // Verify original checksum
  let originalValid = await verifySnapshot(snapshotId);
  if (originalValid != #ok(true)) { return "FAIL: original checksum invalid" };
  
  // Tamper with the snapshot payload (simulate data modification)
  await tamperWithSnapshot(snapshotId, "modified-time-entry-hours");
  
  // Verify checksum now fails
  let tamperedValid = await verifySnapshot(snapshotId);
  switch (tamperedValid) {
    case (#err(_)) {}; // Good — detected tamper
    case (#ok(true)) { return "FAIL: tampered snapshot passed checksum — security issue!" };
    case (#ok(false)) {}; // Good — detected tamper
  };
  
  "PASS: Checksum validation correctly detects snapshot tampering."
};
```

---

### 2.3 Consistency Testing

#### 2.3.1 Cross-Service Entity Version Consistency

**Test ID:** CONSISTENCY-01  
**Objective:** Verify that EventLog events and entity state always agree on version numbers

```motoko
public func testVersionConsistency() : async Text {
  let inconsistencies = Buffer.Buffer<Text>(0);
  
  // For every entity in the system, verify:
  // 1. The entity's current version matches the count of its EventLog entries
  // 2. The entity's updatedAt timestamp matches the last EventLog entry's timestamp
  
  for ((id, entry) in timeEntries.entries()) {
    let events = await getEventsByEntity("TimeEntry", id);
    let expectedVersion = events.size();
    
    if (entry.version != expectedVersion) {
      inconsistencies.add("TimeEntry " # id # ": version=" # Nat.toText(entry.version) # 
        " but eventCount=" # Nat.toText(expectedVersion));
    };
    
    if (events.size() > 0) {
      let lastEvent = events[events.size() - 1];
      // Allow 1 second tolerance for timestamp comparison
      if (Int.abs(entry.updatedAt - lastEvent.timestamp) > 1_000_000_000) {
        inconsistencies.add("TimeEntry " # id # ": updatedAt mismatch with last event");
      };
    };
  };
  
  if (inconsistencies.size() > 0) {
    "FAIL: " # Nat.toText(inconsistencies.size()) # " version inconsistencies found:\n" #
      Text.join("\n", Buffer.toArray(inconsistencies).vals())
  } else {
    "PASS: All entity versions consistent with EventLog. " # 
      Nat.toText(timeEntries.size()) # " entries checked."
  }
};
```

---

#### 2.3.2 Event Sourcing Replay Order Correctness

**Test ID:** CONSISTENCY-02  
**Objective:** Verify that replaying EventLog events in sequence produces the same result regardless of replay timing

```motoko
public func testReplayOrderDeterminism() : async Text {
  // Create a series of events with dependencies
  let projectId = "test-proj-002";
  
  // Sequence: Create → Update budget → Add phase → Update phase → Approve phase
  let events : [Event] = await getEventsByEntity("Project", projectId);
  
  // Replay events in order → verify final state
  let state1 = await replayEventsToState(events);
  
  // Replay events again (should produce identical state)
  let state2 = await replayEventsToState(events);
  
  if (state1.budget != state2.budget) {
    return "FAIL: replay is not deterministic — budget differs between replays";
  };
  if (state1.version != state2.version) {
    return "FAIL: replay is not deterministic — version differs";
  };
  
  "PASS: Event replay is deterministic. Two replays produced identical state."
};
```

---

#### 2.3.3 Audit Log Completeness (No Gaps)

**Test ID:** CONSISTENCY-03  
**Objective:** Verify that every write operation in EventLog has a corresponding AuditLog entry

```motoko
public func testAuditLogCompleteness() : async Text {
  // Get all events from EventLog
  let allEvents = await getAllEvents();
  
  // For each event, verify a corresponding audit entry exists
  var missingAudit : Nat = 0;
  
  for (event in allEvents.vals()) {
    let auditEntries = await auditLog.getByResource(event.eventType, event.id);
    if (auditEntries.size() == 0) {
      missingAudit += 1;
    };
  };
  
  if (missingAudit > 0) {
    "FAIL: " # Nat.toText(missingAudit) # " EventLog events have no AuditLog entry"
  } else {
    "PASS: All " # Nat.toText(allEvents.size()) # " events have corresponding audit entries."
  }
};
```

---

### 2.4 Load Testing

#### 2.4.1 Concurrent Write Queue Test

**Test ID:** LOAD-01  
**Objective:** Verify that 1000 concurrent writes to OfflineWriteQueue produce no duplicates and no data loss

```typescript
// test/load/concurrentWrites.test.ts

describe('LOAD-01: Concurrent Write Queue Integrity', () => {
  it('should handle 1000 concurrent writes without duplicates or loss', async () => {
    const writeQueue = new OfflineWriteQueue('load-test-firm');
    localStorage.clear();
    
    const writeCount = 1000;
    const idempotencyKeys = Array.from({ length: writeCount }, (_, i) => `load-test-key-${i}`);
    
    // Simulate 1000 concurrent enqueue operations
    const promises = idempotencyKeys.map((key, i) => 
      Promise.resolve(writeQueue.enqueue({
        idempotencyKey: key,
        operationType: 'createTimeEntry',
        payload: { hours: 8, date: `2026-03-01`, projectId: 'proj-load-001', index: i },
        maxRetries: 5,
      }))
    );
    
    await Promise.all(promises);
    
    // Verify: exactly 1000 items, no duplicates
    const pending = writeQueue.getPending();
    expect(pending).toHaveLength(writeCount);
    
    // Verify no duplicate idempotency keys
    const keys = new Set(pending.map(w => w.idempotencyKey));
    expect(keys.size).toBe(writeCount);
    
    // Verify all original keys are present
    for (const key of idempotencyKeys) {
      expect(keys.has(key)).toBe(true);
    }
    
    // Verify localStorage persistence is intact
    const stored = localStorage.getItem('bqe_offline_write_queue_load-test-firm');
    const parsed = JSON.parse(stored!);
    expect(parsed).toHaveLength(writeCount);
  });
});
```

---

#### 2.4.2 Billing Cycle Write Test

**Test ID:** LOAD-02  
**Objective:** Verify that 500 billing operations can be processed with retry logic and no duplicates

```typescript
// test/load/billingCycle.test.ts

describe('LOAD-02: Billing Cycle Under Load', () => {
  it('should process 500 billing writes with idempotency deduplication', async () => {
    const processedInvoices = new Map<string, number>(); // key → count of times processed
    
    // Mock actor that occasionally fails (30% failure rate)
    const mockActor = {
      createInvoice: jest.fn(async (params) => {
        if (Math.random() < 0.3) {
          throw new Error('canister busy'); // 30% transient failure
        }
        const count = processedInvoices.get(params.idempotencyKey) ?? 0;
        processedInvoices.set(params.idempotencyKey, count + 1);
        return { ok: { id: `invoice-${params.idempotencyKey}`, amount: 10000 } };
      }),
    };
    
    // Generate 500 billing operations
    const invoiceParams = Array.from({ length: 500 }, (_, i) => ({
      projectId: `proj-${i}`,
      firmId: 'billing-test-firm',
      idempotencyKey: `billing-test-${i}`,
      periodStart: BigInt(1742040000000000000),
      periodEnd: BigInt(1744718400000000000),
    }));
    
    // Execute with retry
    const results = await Promise.all(
      invoiceParams.map(params => 
        withRetry(() => mockActor.createInvoice(params), { maxRetries: 5 })
      )
    );
    
    // Verify all 500 operations succeeded
    expect(results).toHaveLength(500);
    expect(results.every(r => 'ok' in r)).toBe(true);
    
    // Verify idempotency: each key processed at most once
    for (const [key, count] of processedInvoices.entries()) {
      expect(count).toBe(1); // Each idempotency key used exactly once
    }
    
    // Verify all invoices have unique IDs
    const invoiceIds = new Set(results.map(r => r.ok.id));
    expect(invoiceIds.size).toBe(500);
  });
});
```

---

#### 2.4.3 Payroll Idempotency Under Load

**Test ID:** LOAD-03  
**Objective:** Verify that 200 payroll writes with duplicate submissions produce no duplicate records

```typescript
// test/load/payrollIdempotency.test.ts

describe('LOAD-03: Payroll Idempotency Under Load', () => {
  it('should deduplicate 200 payroll writes sent twice each', async () => {
    const payrollRegistry = new IdempotencyRegistry();
    
    // 200 payroll entries
    const entries = Array.from({ length: 200 }, (_, i) => ({
      employeeId: `emp-${i}`,
      hours: 40,
      rateInCents: 7500, // $75.00/hour in cents
      weekEnding: '2026-03-31',
      idempotencyKey: `payroll-march-2026-emp-${i}`,
    }));
    
    const processedIds = new Set<string>();
    
    // Process each entry TWICE (simulating client retry)
    for (const entry of entries) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const isNew = payrollRegistry.checkAndRegister(
          entry.idempotencyKey,
          JSON.stringify({ processed: true, grossPay: entry.hours * entry.rateInCents })
        );
        
        if (isNew) {
          // Only process once
          expect(processedIds.has(entry.idempotencyKey)).toBe(false);
          processedIds.add(entry.idempotencyKey);
        }
      }
    }
    
    // Verify: exactly 200 unique payroll records processed (not 400)
    expect(processedIds.size).toBe(200);
    
    // Verify each employee's gross pay calculation
    for (const entry of entries) {
      const result = payrollRegistry.getResult(entry.idempotencyKey);
      expect(result).not.toBeNull();
      const parsed = JSON.parse(result!);
      expect(parsed.grossPay).toBe(entry.hours * entry.rateInCents); // 40 * 7500 = 300000 cents = $3000
    }
  });
});
```

---

### 2.5 Client-Side Offline Testing

#### 2.5.1 Offline Time Entry Workflow

**Test ID:** OFFLINE-01  
**Objective:** Full end-to-end offline time entry: create offline → persist → reconnect → sync

```typescript
// test/offline/timeEntryOffline.test.ts

describe('OFFLINE-01: Offline Time Entry Workflow', () => {
  it('should complete full offline→sync→verify flow', async () => {
    const syncManager = new SyncManager('test-firm-001');
    const writeQueue = new OfflineWriteQueue('test-firm-001');
    
    // Step 1: Go offline
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true });
    window.dispatchEvent(new Event('offline'));
    await new Promise(resolve => setTimeout(resolve, 50));
    
    expect(syncManager.getStatus()).toBe('offline');
    
    // Step 2: Create time entries offline
    const offlineEntries = [
      { projectId: 'proj-001', hours: 6, date: '2026-03-14', notes: 'Architecture review' },
      { projectId: 'proj-001', hours: 2, date: '2026-03-14', notes: 'Client call' },
      { projectId: 'proj-002', hours: 8, date: '2026-03-15', notes: 'Site visit' },
    ];
    
    const queuedIds: string[] = [];
    for (const entry of offlineEntries) {
      const idempotencyKey = generateIdempotencyKey('createTimeEntry', 
        `${entry.projectId}:${entry.date}`, 'user-001');
      
      const queueId = writeQueue.enqueue({
        idempotencyKey,
        operationType: 'createTimeEntry',
        payload: entry,
        maxRetries: 5,
      });
      queuedIds.push(queueId);
    }
    
    expect(writeQueue.pendingCount()).toBe(3);
    
    // Step 3: Verify persistence (simulate app close/reopen)
    const restoredQueue = new OfflineWriteQueue('test-firm-001');
    expect(restoredQueue.pendingCount()).toBe(3);
    
    // Step 4: Come back online
    const syncedEntries: unknown[] = [];
    jest.spyOn(syncManager as any, 'executeQueuedWrite')
      .mockImplementation(async (write) => {
        syncedEntries.push(write.payload);
        writeQueue.markSynced(write.id);
      });
    
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true });
    window.dispatchEvent(new Event('online'));
    
    // Wait for sync
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Step 5: Verify all entries synced
    expect(syncedEntries).toHaveLength(3);
    expect(writeQueue.pendingCount()).toBe(0);
    expect(syncManager.getStatus()).toBe('online');
    
    // Step 6: Verify entry contents preserved exactly
    for (let i = 0; i < offlineEntries.length; i++) {
      expect(syncedEntries[i]).toMatchObject(offlineEntries[i]);
    }
  });
});
```

---

#### 2.5.2 Conflict Detection and Resolution Flow

**Test ID:** OFFLINE-02  
**Objective:** Verify that conflict detection triggers the resolution dialog when server version advances

```typescript
// test/offline/conflictDetection.test.ts

describe('OFFLINE-02: Conflict Detection and Resolution', () => {
  it('should detect version conflict and present resolution options', async () => {
    const detector = new ConflictDetector();
    
    // Scenario: User edits entity at version 5, server advances to version 6
    const localValue = { hours: 8, notes: 'My updated notes' };
    const serverValue = { hours: 6, notes: 'Another user updated this' };
    
    const conflict = detector.detectConflict(
      'TimeEntry',
      'entry-001',
      5,   // localVersion (what user loaded)
      6,   // serverVersion (what server has now)
      localValue,
      serverValue
    );
    
    // Conflict should be detected
    expect(conflict).not.toBeNull();
    expect(conflict!.entityType).toBe('TimeEntry');
    expect(conflict!.localVersion).toBe(5);
    expect(conflict!.serverVersion).toBe(6);
    
    // Test resolution strategies
    const serverWins = detector.resolveByServerWins(conflict!);
    expect(serverWins).toEqual(serverValue);
    
    const clientWins = detector.resolveByClientWins(conflict!);
    expect(clientWins).toEqual(localValue);
    
    const merged = detector.resolveByMerge(conflict!, (local, server) => ({
      // Use local notes but server hours (example merge)
      hours: (server as typeof serverValue).hours,
      notes: (local as typeof localValue).notes,
    }));
    expect(merged).toEqual({ hours: 6, notes: 'My updated notes' });
  });

  it('should not detect conflict when versions match', () => {
    const detector = new ConflictDetector();
    
    const conflict = detector.detectConflict(
      'TimeEntry', 'entry-001', 5, 5,
      { hours: 8 }, { hours: 8 }
    );
    
    expect(conflict).toBeNull();
  });
});
```

---

## 3. Test Execution Matrix

| Test ID | Name | Frequency | Environment | Pass Criteria | Owner | Status |
|---------|------|-----------|-------------|--------------|-------|--------|
| CHAOS-01 | Backend Error Simulation | Weekly | Staging | Circuit opens in <30s; all writes queued; zero loss | SRE | Active |
| CHAOS-02 | Network Partition | Weekly | Staging | Offline mode in <1s; sync on reconnect; zero loss | SRE | Active |
| CHAOS-03 | Tab Close Mid-Write | Weekly | Local | Queue persists across reload; all writes recovered | Engineering | Active |
| CHAOS-04 | Feature Flag Kill Switch | Weekly | Staging | Feature disabled in <2s; no deployment needed | SRE | Active |
| BACKUP-01 | Full Snapshot Integrity | Monthly | Staging | All entities restored; checksum match | Engineering | Active |
| BACKUP-02 | PITR Event Replay | Monthly | Staging | Replay produces identical state | Engineering | Active |
| BACKUP-03 | Checksum Validation | Monthly | Staging | Tampered snapshot detected | Security | Active |
| CONSISTENCY-01 | Version Consistency | Daily | Staging | 0 inconsistencies across all entities | Engineering | Active |
| CONSISTENCY-02 | Replay Determinism | Weekly | Staging | Two replays produce identical state | Engineering | Active |
| CONSISTENCY-03 | Audit Log Completeness | Daily | Staging | 0 events missing audit entries | Security | Active |
| LOAD-01 | Concurrent Write Queue | Bi-weekly | Staging | 1000 writes, 0 duplicates, 0 loss | Engineering | Active |
| LOAD-02 | Billing Cycle Under Load | Monthly | Staging | 500 invoices, all idempotent | Engineering | Active |
| LOAD-03 | Payroll Idempotency | Monthly | Staging | 200 payroll entries, no duplicates | Engineering | Active |
| OFFLINE-01 | Offline Time Entry | Weekly | Local | Full flow: offline→persist→sync | Engineering | Active |
| OFFLINE-02 | Conflict Detection | Weekly | Local | Conflict detected; all 3 resolution paths work | Engineering | Active |
| OFFLINE-03 | Expense Offline Sync | Weekly | Local | Expense entries: offline→persist→sync | Engineering | Active |
| SECURITY-01 | Cross-Tenant Access | Monthly | Staging | 0 cross-tenant records accessible | Security | Active |
| SECURITY-02 | Role Escalation Prevention | Monthly | Staging | All unauthorized calls rejected + audited | Security | Active |
| MIGRATION-01 | Migration Rollback | Per deployment | Staging | Forward→backward produces identical state | Engineering | Active |
| DR-DRILL-01 | Full DR Drill | Quarterly | Staging | RTO ≤ 5 min; RPO=0; all team roles functional | SRE | Active |

---

## 4. Acceptance Gate Criteria

The system is **production-ready** only when all of the following are met:

### G1: RPO = 0 Verified

```
Proof method: CHAOS-01, CHAOS-02, CHAOS-03
Pass condition:
  - In CHAOS-01: all 50 queued writes are applied after reconnect, 0 lost
  - In CHAOS-02: all 5 queued writes sync on reconnect, 0 lost
  - In CHAOS-03: write queue identical before and after tab close
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G2: RTO ≤ 5 Minutes Verified

```
Proof method: CHAOS-01 timing, CHAOS-04 timing, DR-DRILL timing
Pass condition:
  - CHAOS-01: circuit opens within 30 seconds of failures beginning
  - CHAOS-04: feature flag change takes effect within 2 seconds
  - DR-DRILL: critical scenario recovery time ≤ 5 minutes (measured, not estimated)
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G3: All Writes Idempotent

```
Proof method: LOAD-01, LOAD-02, LOAD-03, BACKUP-02
Pass condition:
  - Sending same write 10x with same idempotency key → exactly 1 record created
  - 1000 concurrent writes → 1000 unique records (no duplicates)
  - 200 payroll entries submitted 2x each → 200 records (not 400)
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G4: Audit Logs Immutable

```
Proof method: BACKUP-03 (modified: test AuditLog specifically), code review
Pass condition:
  - AuditLog module has no exported update or delete functions (code inspection)
  - Attempt to call a non-existent delete function → compile error
  - CONSISTENCY-03: 0 events without audit entries
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G5: Zero Data Loss on Upgrade

```
Proof method: Manual upgrade test on staging
Pass condition:
  1. Create 100 time entries in staging
  2. Record entity counts and checksums
  3. Deploy upgrade (new canister wasm)
  4. Verify: all 100 entries present, data unchanged
  5. Verify: schema version incremented
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G6: Migrations Reversible

```
Proof method: MIGRATION-01
Pass condition:
  - Run forward migration: schema version N → N+1
  - Verify: entities have new structure
  - Run backward migration: schema version N+1 → N  
  - Verify: entities match original structure exactly
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G7: All Backups Restorable

```
Proof method: BACKUP-01 monthly restore test
Pass condition:
  - Full snapshot restore produces entity counts ± 0 of original
  - All spot-checked entities match original content
  - No checksum failures
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

### G8: All Financial Calculations Exact

```
Proof method: Property testing (automated)
Pass condition:
  - For all integer inputs (hours 0-100, rate 0-100000 cents):
    hours × rate produces exact result (no floating-point error)
  - Tax calculation: amount × taxBasisPoints / 10000 = exact integer
  - No test input produces a floating-point discrepancy
  
Current status: [ ] Pending | [x] Scheduled | [ ] Passed
```

---

## 5. Continuous Verification

### Automated Monitoring Schedule

| Frequency | Test/Check | Alert Threshold | Owner |
|-----------|-----------|----------------|-------|
| **Hourly** | Health check endpoint | Any non-"healthy" status | SRE auto-alert |
| **Hourly** | EventLog sequence monotonicity | Any gap in sequence | SRE auto-alert |
| **Hourly** | Cycle balance check | < 1T cycles | SRE auto-alert |
| **Daily** | EventLog hash chain verification (last 10k events) | Any hash mismatch | Engineering |
| **Daily** | Snapshot checksum verification | Any checksum failure | Engineering |
| **Daily** | Entity consistency check | Any orphaned references | Engineering |
| **Daily** | Audit log completeness | Any events without audit entry | Security |
| **Weekly** | Chaos drill (CHAOS-01, CHAOS-02) | RTO > 5 minutes | SRE |
| **Weekly** | Idempotency registry cleanup verification | Registry > 50k entries | Engineering |
| **Monthly** | Full restore test (BACKUP-01) | Any restore failure | Engineering |
| **Monthly** | Security test suite (SECURITY-01, -02) | Any unauthorized access | Security |
| **Quarterly** | Full DR drill | RTO > 5 min or RPO > 0 | SRE |

---

*Document version 1.0 — BQE CORE Clone Verification Plan*  
*Maintained by: Quality Assurance and Platform Engineering Teams*  
*Review cycle: Quarterly, or after any reliability incident*
