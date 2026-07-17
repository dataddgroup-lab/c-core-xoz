# High-Availability Architecture

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Architecture Reference Document

---

## 1. Executive Summary

This document defines the high-availability (HA) architecture for the BQE CORE Clone application on the Internet Computer (ICP) platform. The system is designed to meet the following availability targets:

### HA Targets

| Metric | Target | Basis |
|--------|--------|-------|
| Recovery Time Objective (RTO) — Critical | **≤ 5 minutes** | Circuit breaker + offline mode |
| Recovery Time Objective (RTO) — Non-critical | **≤ 30 minutes** | Manual recovery procedures |
| Recovery Point Objective (RPO) | **0** | ICP consensus replication |
| Uptime SLA | **99.9%** | < 8.77 hours downtime/year |
| Canister Availability | **99.99%** | ICP protocol guarantee |
| Write Latency (p99) | **< 5 seconds** | ICP consensus overhead |
| Read Latency (p99) | **< 500 ms** | Query calls, no consensus |

### Key Architectural Advantage

Unlike traditional cloud applications that require explicit Multi-AZ and multi-region infrastructure setup, the Internet Computer provides **intrinsic high availability** at the protocol level. ICP subnets are Byzantine Fault Tolerant replicated state machines — the canister is always running on 13+ independent nodes simultaneously. There is no primary/secondary distinction; all nodes are active participants in consensus.

This means:
- **No failover is required** — the system continues without intervention when individual nodes fail
- **No warm standby to promote** — all nodes are always hot
- **No replication lag** — all nodes agree on state before any write completes
- **No split-brain** — BFT consensus protocol prevents this by design

---

## 2. ICP Native HA Foundation

### 2.1 Subnet Consensus Architecture

The Internet Computer Consensus (ICC) protocol provides the foundation for HA:

```
CONSENSUS ROUND STRUCTURE:
─────────────────────────────────────────────────────────────────
Round N:
  1. Block Proposal
     - Elected leader creates block with pending update calls
     - Block includes: messages, previous hash, timestamp
  
  2. Notarization Phase
     - Each node independently validates the proposed block
     - Valid blocks are signed and broadcast to other nodes
     - First block to receive 2f+1 notarization shares is notarized
  
  3. Finalization Phase
     - Finalized block is committed to all nodes
     - State transition is applied to canister state
     - Response is returned to calling client
  
  Timing: ~2 seconds per round (network permitting)
─────────────────────────────────────────────────────────────────
```

**Fault tolerance at each node count:**

| Subnet Size | Max Faulty Nodes (f) | Min Nodes for Consensus | Availability |
|-------------|---------------------|------------------------|--------------|
| 13 | 4 | 9 | 99.98%+ |
| 28 | 9 | 19 | 99.99%+ |
| 34 | 11 | 23 | 99.99%+ |
| 40 | 13 | 27 | 99.999%+ |

For a 13-node subnet: losing 4 simultaneous nodes (30.7% of the subnet) still allows full operation. This is a higher fault tolerance threshold than most traditional 3-AZ deployments.

### 2.2 Node Provider Diversity

ICP subnets are assigned nodes from different **node providers** in different **data centers** across multiple geographic regions. For a 13-node subnet:

```
Node Provider Diversity Requirements:
- No single node provider supplies more than 3 nodes
- No single data center hosts more than 2 nodes
- Nodes span multiple countries and continents
- Geographic regions: Americas, Europe, Asia-Pacific

Example 13-node subnet distribution:
  Node 1-2: Tier-4 DC, Frankfurt, Germany (Provider: A)
  Node 3-4: Tier-4 DC, Zurich, Switzerland (Provider: B)
  Node 5-6: Tier-4 DC, Tokyo, Japan (Provider: C)
  Node 7-8: Tier-4 DC, San Francisco, USA (Provider: D)
  Node 9-10: Tier-4 DC, Amsterdam, Netherlands (Provider: E)
  Node 11: Tier-4 DC, London, UK (Provider: F)
  Node 12: Tier-4 DC, Singapore (Provider: G)
  Node 13: Tier-4 DC, Toronto, Canada (Provider: H)
```

This distribution means:
- A regional power outage affects at most 2 nodes
- An entire country going offline affects at most 2-3 nodes
- No realistic scenario takes out 5+ nodes simultaneously

### 2.3 Boundary Node Global Distribution

Client requests reach the ICP through **boundary nodes** — load-balanced entry points distributed globally:

```
GLOBAL BOUNDARY NODE TOPOLOGY:
─────────────────────────────────────────────────────────────────
Americas:
  - San Francisco, CA (primary west coast)
  - Toronto, Canada
  - São Paulo, Brazil

Europe:
  - Frankfurt, Germany (primary EU)
  - London, UK
  - Amsterdam, Netherlands
  - Zurich, Switzerland

Asia-Pacific:
  - Tokyo, Japan (primary APAC)
  - Singapore
  - Sydney, Australia

Automatic routing:
  Client → nearest boundary node → canister subnet
  Latency optimization via anycast routing
─────────────────────────────────────────────────────────────────
```

Boundary nodes provide:
- **Global load balancing** — requests distributed across available boundary nodes
- **DDoS protection** — rate limiting and attack mitigation at the edge
- **TLS termination** — HTTPS to boundary node, IC protocol internally
- **Query acceleration** — read queries served directly from boundary node cache

---

## 3. Multi-AZ Equivalent: ICP Subnet Architecture

Traditional cloud Multi-AZ requires explicit configuration of primary and standby instances with replication. ICP's subnet model provides the equivalent natively:

### Mapping: Traditional Multi-AZ → ICP Subnet

| Traditional Multi-AZ | ICP Subnet Equivalent |
|---------------------|----------------------|
| Primary DB in AZ-1 | All 13+ nodes are primaries |
| Synchronous replica in AZ-2 | All nodes participate in consensus |
| Synchronous replica in AZ-3 | Geographic distribution enforced by protocol |
| Failover takes 30-120 seconds | No failover — consensus continues automatically |
| Replication lag possible during failover | No lag — consensus requires agreement before commit |
| Manual intervention sometimes required | Zero operator intervention |

### Canister Execution Model

```
UPDATE CALL (write):
Client → Boundary Node → Block Proposal → BFT Consensus → All Nodes Apply → Response
                                             ↑
                              All 13+ nodes must agree
                              Write is only committed when 9+ nodes agree
                              Any node failure ≤ f = transparent

QUERY CALL (read):
Client → Boundary Node → Single Node Execution → Response
                                ↑
                         Served from boundary node
                         No consensus overhead
                         Latency: ~50-100ms globally
```

### Subnet Recovery Mechanisms

If a subnet falls below the consensus threshold (loses more than f nodes):
1. The subnet halts (no new writes are accepted)
2. ICP NNS (Network Nervous System) can orchestrate subnet recovery
3. Nodes can be replaced via NNS governance proposals
4. The subnet resumes from its last finalized state — zero data loss

---

## 4. Multi-Region Equivalent: ICP Topology

### Geographic Availability

ICP boundary nodes operate in multiple regions, providing equivalent coverage to multi-region cloud deployments:

```
TRAFFIC FLOW: Global User → Regional Boundary Node → Any Subnet Node
                                                           ↓
                                              (subnet nodes are globally distributed)

Americas user: routes through SF/Toronto boundary nodes
EU user: routes through Frankfurt/London/Amsterdam boundary nodes
APAC user: routes through Tokyo/Singapore boundary nodes

ALL boundary nodes route to THE SAME canister state
No regional divergence possible — one source of truth
```

### RPO = 0 Multi-Region Guarantee

Traditional multi-region setups require async replication between regions, introducing potential data loss. ICP's architecture eliminates this:

- **All nodes hold full state** — every subnet node has the complete canister state
- **Any node can answer queries** — reads are always from current committed state
- **No regional primary/secondary** — all nodes participate equally
- **RPO = 0 globally** — a "region outage" means some consensus participants are offline, but the remaining nodes continue serving requests and no data is lost

### Effective Multi-Region RTO

| Scenario | Traditional Cloud | ICP |
|----------|------------------|-----|
| Single node failure | RTO: 0s (standby serves traffic) | RTO: 0s (consensus continues) |
| Single AZ failure | RTO: 30-120s (failover) | RTO: 0s (other nodes continue) |
| Primary region failure | RTO: 5-15 min (failover to DR) | RTO: 0s (global nodes continue) |
| Full subnet failure (>f nodes) | RTO: depends on DR setup | RTO: variable (NNS recovery) |

---

## 5. Canister-Level HA

### 5.1 Circuit Breaker

The circuit breaker prevents cascade failures when the backend is degraded:

```motoko
// src/backend/CircuitBreaker.mo
actor CircuitBreaker {
  public type CircuitState = { #Closed; #Open; #HalfOpen };

  public type BreakerConfig = {
    failureThreshold : Nat;      // Open circuit after N failures
    successThreshold : Nat;      // Close circuit after N successes in half-open
    timeoutMs : Int;             // How long to stay open before trying half-open
    monitorInterval : Int;       // How often to check metrics
  };

  stable var state : CircuitState = #Closed;
  stable var failureCount : Nat = 0;
  stable var successCount : Nat = 0;
  stable var lastFailureTime : Int = 0;
  stable var lastStateChange : Int = 0;
  stable var config : BreakerConfig = {
    failureThreshold = 5;
    successThreshold = 2;
    timeoutMs = 60_000_000_000; // 60 seconds in nanoseconds
    monitorInterval = 10_000_000_000; // 10 seconds
  };

  public shared func recordSuccess() : async () {
    switch state {
      case #HalfOpen {
        successCount += 1;
        if (successCount >= config.successThreshold) {
          state := #Closed;
          failureCount := 0;
          successCount := 0;
          lastStateChange := Time.now();
        };
      };
      case #Closed {
        // Reset failure count on consecutive successes
        if (failureCount > 0) { failureCount -= 1 };
      };
      case #Open {};
    };
  };

  public shared func recordFailure() : async () {
    failureCount += 1;
    lastFailureTime := Time.now();
    if (failureCount >= config.failureThreshold and state == #Closed) {
      state := #Open;
      lastStateChange := Time.now();
    };
  };

  public query func isAvailable() : async Bool {
    switch state {
      case #Closed { true };
      case #Open {
        // Check if timeout has elapsed → transition to half-open
        Time.now() - lastStateChange >= config.timeoutMs
      };
      case #HalfOpen { true }; // Allow one test request
    }
  };

  public query func getState() : async CircuitState { state };
};
```

**Client-side circuit breaker:**
```typescript
// src/frontend/src/lib/circuitBreakerClient.ts

export type CircuitState = 'closed' | 'open' | 'half-open';

export class CircuitBreakerClient {
  private state: CircuitState = 'closed';
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime = 0;
  private readonly failureThreshold = 3;
  private readonly successThreshold = 2;
  private readonly timeoutMs = 30000; // 30 seconds

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.timeoutMs) {
        this.state = 'half-open';
      } else {
        throw new Error('Circuit breaker is open — entering offline mode');
      }
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    if (this.state === 'half-open') {
      this.successCount++;
      if (this.successCount >= this.successThreshold) {
        this.state = 'closed';
        this.failureCount = 0;
        this.successCount = 0;
      }
    } else {
      this.failureCount = Math.max(0, this.failureCount - 1);
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold) {
      this.state = 'open';
    }
  }

  getState(): CircuitState { return this.state; }
  isOnline(): boolean { return this.state !== 'open'; }
}
```

### 5.2 Feature Flags (Kill Switches)

Feature flags allow immediate disabling of any feature without a deployment:

```motoko
// src/backend/FeatureFlagStore.mo
actor FeatureFlagStore {
  public type FeatureFlag = {
    key : Text;
    enabled : Bool;
    rolloutPercent : Nat; // 0-100 for canary rollouts
    description : Text;
    updatedAt : Int;
    updatedBy : Text;
  };

  stable var flags : TrieMap.TrieMap<Text, FeatureFlag> = 
    TrieMap.TrieMap(Text.equal, Text.hash);

  // Pre-populated flags for circuit-break scenarios
  stable var defaultFlags : [(Text, Bool)] = [
    ("billing_enabled", true),
    ("payroll_enabled", true),
    ("expense_approval_enabled", true),
    ("time_entry_enabled", true),
    ("invoice_generation_enabled", true),
    ("read_only_mode", false),
    ("maintenance_mode", false),
    ("new_ui_enabled", false),
  ];

  public shared(msg) func setFlag(key : Text, enabled : Bool, rolloutPercent : Nat) : async () {
    requireAdmin(msg.caller);
    flags.put(key, {
      key;
      enabled;
      rolloutPercent;
      description = "";
      updatedAt = Time.now();
      updatedBy = Principal.toText(msg.caller);
    });
  };

  public query func isEnabled(key : Text, userId : ?Text) : async Bool {
    switch (flags.get(key)) {
      case null {
        // Fall through to defaults
        switch (Array.find(defaultFlags, func((k, _) : (Text, Bool)) : Bool { k == key })) {
          case (?((_, v))) v;
          case null true; // Unknown flags default to enabled
        }
      };
      case (?flag) {
        if (not flag.enabled) { return false };
        if (flag.rolloutPercent >= 100) { return true };
        // Deterministic rollout based on userId hash
        switch (userId) {
          case null { flag.rolloutPercent > 50 };
          case (?uid) {
            let hash = Nat32.toNat(Text.hash(uid));
            (hash % 100) < flag.rolloutPercent
          };
        }
      };
    }
  };

  public query func getAllFlags() : async [(Text, FeatureFlag)] {
    Iter.toArray(flags.entries())
  };
};
```

### 5.3 Health Checks

Comprehensive health check endpoint:

```motoko
// src/backend/HealthCheck.mo
actor HealthCheck {
  public type ComponentStatus = {
    name : Text;
    status : Text; // "healthy" | "degraded" | "unhealthy"
    latencyMs : ?Nat;
    message : ?Text;
  };

  public type HealthReport = {
    status : Text;       // "healthy" | "degraded" | "unhealthy"
    timestamp : Int;
    version : Text;
    schemaVersion : Nat;
    components : [ComponentStatus];
    uptime : Int;        // nanoseconds since deployment
    cyclesBalance : Nat; // remaining ICP cycles
    memoryUsed : Nat;    // bytes
    memoryAvailable : Nat;
  };

  stable var deployedAt : Int = Time.now();
  stable var version : Text = "1.0.0";

  public shared func fullHealthCheck() : async HealthReport {
    let components = Buffer.Buffer<ComponentStatus>(8);

    // Check EventLog
    let eventLogStatus = await checkEventLog();
    components.add(eventLogStatus);

    // Check IdempotencyRegistry
    let idempotencyStatus = await checkIdempotencyRegistry();
    components.add(idempotencyStatus);

    // Check CircuitBreaker state
    let circuitStatus = await checkCircuitBreaker();
    components.add(circuitStatus);

    // Check cycles balance
    let cyclesBalance = ExperimentalCycles.balance();
    let cyclesStatus : ComponentStatus = {
      name = "cycles";
      status = if (cyclesBalance > 1_000_000_000_000) "healthy"
               else if (cyclesBalance > 100_000_000_000) "degraded"
               else "unhealthy";
      latencyMs = null;
      message = ?"Balance: " # Nat.toText(cyclesBalance / 1_000_000_000_000) # "T cycles";
    };
    components.add(cyclesStatus);

    // Determine overall status
    let hasUnhealthy = Buffer.contains(components, {name = ""; status = "unhealthy"; latencyMs = null; message = null},
      func(a : ComponentStatus, _) : Bool { a.status == "unhealthy" });
    let hasDegraded = Buffer.contains(components, {name = ""; status = "degraded"; latencyMs = null; message = null},
      func(a : ComponentStatus, _) : Bool { a.status == "degraded" });

    let overallStatus = if (hasUnhealthy) "unhealthy"
                        else if (hasDegraded) "degraded"
                        else "healthy";

    {
      status = overallStatus;
      timestamp = Time.now();
      version;
      schemaVersion = currentSchemaVersion;
      components = Buffer.toArray(components);
      uptime = Time.now() - deployedAt;
      cyclesBalance;
      memoryUsed = Prim.rts_memory_size();
      memoryAvailable = 34_000_000_000 - Prim.rts_memory_size(); // 34GB limit
    }
  };
};
```

### 5.4 Graceful Degradation

```motoko
// Read-only mode: activated via feature flag
public shared(msg) func setReadOnlyMode(enabled : Bool) : async () {
  requireAdmin(msg.caller);
  await featureFlags.setFlag("read_only_mode", enabled, 100);
  ignore await auditLog.append({
    id = generateUUID();
    timestamp = Time.now();
    firmId = "system";
    actorPrincipal = Principal.toText(msg.caller);
    actorRole = "admin";
    action = if (enabled) "READ_ONLY_MODE_ACTIVATED" else "READ_ONLY_MODE_DEACTIVATED";
    resourceType = "System";
    resourceId = "global";
    before = null;
    after = null;
    ipAddress = null;
    userAgent = null;
    outcome = "success";
    reason = null;
  });
};

// Guard: check read-only mode before any write
private func requireWriteMode() : Result.Result<(), Text> {
  let readOnly = featureFlags.isEnabledSync("read_only_mode");
  if (readOnly) {
    #err("System is in read-only mode. All changes are temporarily disabled.")
  } else {
    #ok(())
  }
};
```

---

## 6. Deployment HA

### 6.1 Zero-Downtime Canister Upgrades

ICP canister upgrades are **atomic** — the old version continues running until the new version is ready:

```
UPGRADE SEQUENCE:
─────────────────────────────────────────────────────────────────
1. New wasm module compiled and validated
2. Upgrade call submitted to NNS or controller
3. ICP consensus runs the upgrade atomically:
   a. preupgrade() called on old actor → serializes state to stable memory
   b. If preupgrade() succeeds → new wasm module loaded
   c. postupgrade() called on new actor → deserializes from stable memory
   d. Upgrade committed atomically

4. If preupgrade() throws → upgrade REJECTED, old version continues
5. If postupgrade() throws → upgrade REJECTED, old wasm rollback attempted
6. Zero downtime: no request window during upgrade
─────────────────────────────────────────────────────────────────
```

**Upgrade validation checklist:**
```typescript
// dfx deploy pre-flight checks
async function validateUpgrade(canisterId: string): Promise<void> {
  // 1. Verify schema version compatibility
  const currentVersion = await actor.getCurrentSchemaVersion();
  const targetVersion = NEW_SCHEMA_VERSION;
  if (targetVersion - currentVersion > 1) {
    throw new Error(`Cannot skip schema versions: ${currentVersion} → ${targetVersion}`);
  }

  // 2. Verify stable var shape compatibility
  // (enforced by Motoko compiler type system)

  // 3. Health check pre-upgrade
  const preHealth = await actor.fullHealthCheck();
  if (preHealth.status === 'unhealthy') {
    throw new Error('Cannot upgrade unhealthy canister');
  }

  // 4. Create snapshot before upgrade
  await actor.createSnapshot(null);

  console.log(`✅ Pre-upgrade validation passed. Proceeding with upgrade.`);
}
```

### 6.2 Blue/Green Equivalent: Feature Flags + Staged Rollout

```
STAGED ROLLOUT PROCEDURE:
─────────────────────────────────────────────────────────────────
Phase 1: Shadow deployment (0% users)
  - Deploy new code
  - Activate feature flag: rolloutPercent = 0
  - Monitor logs, error rates, latency
  
Phase 2: Canary (5% users)
  - setFlag("new_billing_workflow", true, 5)
  - Monitor error rates for 24 hours
  - Compare billing accuracy between old/new
  
Phase 3: Expanded canary (25% users)
  - setFlag("new_billing_workflow", true, 25)
  - Monitor for 48 hours
  
Phase 4: Majority (75% users)
  - setFlag("new_billing_workflow", true, 75)
  - Monitor for 24 hours
  
Phase 5: Full rollout (100% users)
  - setFlag("new_billing_workflow", true, 100)
  - Remove old code path in next release
  
Automatic rollback:
  - If error rate > 1%: setFlag("new_billing_workflow", false, 0)
  - Instant — no redeployment needed
─────────────────────────────────────────────────────────────────
```

### 6.3 Migration Rollback

```motoko
// Rollback to previous schema version
public shared(msg) func rollbackMigration() : async Result.Result<Text, Text> {
  requireAdmin(msg.caller);
  
  if (currentSchemaVersion == 0) {
    return #err("Already at base version, cannot roll back");
  };
  
  let targetVersion = currentSchemaVersion - 1;
  let migration = switch (getMigration(currentSchemaVersion)) {
    case null { return #err("Migration record not found") };
    case (?m) m;
  };
  
  switch (await migration.backward()) {
    case (#err(e)) { #err("Rollback failed: " # e) };
    case (#ok(msg)) {
      currentSchemaVersion := targetVersion;
      ignore await auditLog.append({
        action = "SCHEMA_ROLLBACK";
        resourceId = Nat.toText(currentSchemaVersion + 1) # "→" # Nat.toText(targetVersion);
        // ... other fields
      });
      #ok("Rolled back to schema version " # Nat.toText(targetVersion))
    };
  }
};
```

---

## 7. Load Handling

### 7.1 Query vs. Update Calls

ICP distinguishes between two call types with different performance characteristics:

```
QUERY CALLS (reads):
  - Served by a SINGLE boundary node (no consensus)
  - Latency: ~50-200ms globally
  - Throughput: effectively unlimited (horizontal scaling via boundary nodes)
  - No cycles consumed
  - Can be certified for tamper-evidence

UPDATE CALLS (writes):
  - Require BFT consensus across subnet
  - Latency: ~2-5s per call (consensus overhead)
  - Throughput: ~500-1000 update calls/second per subnet
  - Consumes cycles
  - Guaranteed durable on success

OPTIMIZATION STRATEGY:
  - Maximize query calls for all read operations
  - Batch related update calls where possible
  - Use query calls for dashboard data, reports, time entry drafts
  - Reserve update calls for committed state changes
```

**BQE CORE call classification:**
```typescript
// Read-only operations → query calls
actor.getTimeEntriesByProject(projectId);
actor.getInvoicesByFirm(firmId, period);
actor.getDashboardMetrics(firmId);
actor.searchProjects(query);

// State-changing operations → update calls  
actor.createTimeEntry(entry);
actor.approveTimeEntry(entryId);
actor.generateInvoice(params);
actor.processPayroll(payrollId);
```

### 7.2 Cycles Management

Cycles are ICP's fuel for computation. Running out of cycles causes the canister to be "frozen" (stops serving requests):

```motoko
// Cycles monitoring
public query func getCyclesStatus() : async {
  balance : Nat;
  burnRate : Nat;  // cycles/day estimate
  daysRemaining : Nat;
  status : Text;
} {
  let balance = ExperimentalCycles.balance();
  let burnRate = estimateDailyBurnRate();
  let daysRemaining = if (burnRate > 0) balance / burnRate else 999999;
  
  {
    balance;
    burnRate;
    daysRemaining;
    status = if (daysRemaining > 30) "healthy"
             else if (daysRemaining > 7) "warning"
             else "critical";
  }
};

// Alert when cycles drop below threshold
system func heartbeat() : async () {
  let balance = ExperimentalCycles.balance();
  let CRITICAL_THRESHOLD = 500_000_000_000; // 0.5T cycles
  
  if (balance < CRITICAL_THRESHOLD) {
    // Emit alert via notification system
    ignore await notifyAdmin("CYCLES_CRITICAL", 
      "Canister cycles critically low: " # Nat.toText(balance / 1_000_000_000) # "B cycles");
  };
};
```

---

## 8. Client-Side HA

### 8.1 Offline Mode Architecture

```typescript
// src/frontend/src/lib/syncManager.ts

export type SyncStatus = 'online' | 'offline' | 'syncing' | 'error';

export class SyncManager {
  private status: SyncStatus = 'online';
  private writeQueue: OfflineWriteQueue;
  private circuitBreaker: CircuitBreakerClient;
  private syncInterval: number | null = null;
  private listeners: Array<(status: SyncStatus) => void> = [];

  constructor(firmId: string) {
    this.writeQueue = new OfflineWriteQueue(firmId);
    this.circuitBreaker = new CircuitBreakerClient();

    // Monitor online/offline events
    window.addEventListener('online', () => this.onOnline());
    window.addEventListener('offline', () => this.onOffline());
  }

  private onOnline(): void {
    this.setStatus('syncing');
    this.startSyncLoop();
  }

  private onOffline(): void {
    this.setStatus('offline');
    this.stopSyncLoop();
  }

  async executeWrite<T>(
    operationType: string,
    payload: unknown,
    operation: () => Promise<T>
  ): Promise<T | null> {
    if (!this.circuitBreaker.isOnline()) {
      // Queue for later
      this.writeQueue.enqueue({
        idempotencyKey: generateIdempotencyKey(operationType, JSON.stringify(payload), 'local'),
        operationType,
        payload,
        maxRetries: 5,
      });
      this.setStatus('offline');
      return null;
    }

    try {
      const result = await this.circuitBreaker.execute(operation);
      return result;
    } catch (error) {
      // Queue the write if backend is unavailable
      this.writeQueue.enqueue({
        idempotencyKey: generateIdempotencyKey(operationType, JSON.stringify(payload), 'local'),
        operationType,
        payload,
        maxRetries: 5,
      });
      this.setStatus('error');
      return null;
    }
  }

  private async processSyncQueue(): Promise<void> {
    const pending = this.writeQueue.getPending();
    if (pending.length === 0) {
      this.setStatus('online');
      return;
    }

    this.setStatus('syncing');

    for (const write of pending) {
      try {
        await this.circuitBreaker.execute(async () => {
          await executeQueuedWrite(write);
          this.writeQueue.markSynced(write.id);
        });
      } catch (error) {
        this.writeQueue.markFailed(write.id, String(error));
        if (!this.circuitBreaker.isOnline()) {
          break; // Stop trying if circuit is open
        }
      }
    }

    const remaining = this.writeQueue.pendingCount();
    this.setStatus(remaining === 0 ? 'online' : 'error');
  }

  private startSyncLoop(): void {
    this.stopSyncLoop();
    this.syncInterval = window.setInterval(() => {
      void this.processSyncQueue();
    }, 5000);
    void this.processSyncQueue(); // Immediate first attempt
  }

  private stopSyncLoop(): void {
    if (this.syncInterval !== null) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  private setStatus(status: SyncStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.listeners.forEach(fn => fn(status));
    }
  }

  subscribe(listener: (status: SyncStatus) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  getStatus(): SyncStatus { return this.status; }
  getPendingCount(): number { return this.writeQueue.pendingCount(); }
}
```

---

## 9. HA Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                        INTERNET COMPUTER HA TOPOLOGY                          │
└──────────────────────────────────────────────────────────────────────────────┘

CLIENT TIER:
┌────────────────────────────────────────────────────┐
│  Browser (React SPA)                                │
│  ┌─────────────────┐  ┌────────────────────────┐  │
│  │ SyncManager     │  │ OfflineWriteQueue      │  │
│  │ CircuitBreaker  │  │ (localStorage backup)  │  │
│  └────────┬────────┘  └────────────────────────┘  │
└───────────┼────────────────────────────────────────┘
            │ HTTPS / IC Agent
            ▼
EDGE TIER (Boundary Nodes — Multi-Region):
┌────────────────────────────────────────────────────┐
│  🌍 Frankfurt  🌎 San Francisco  🌏 Tokyo          │
│  🌍 London     🌎 Toronto        🌏 Singapore      │
│  🌍 Amsterdam  🌎 São Paulo      🌏 Sydney         │
│                                                     │
│  Global anycast routing → nearest boundary node    │
│  DDoS protection, TLS termination, query cache     │
└────────────────────────┬───────────────────────────┘
                         │ ICP Protocol
                         ▼
CANISTER TIER (ICP Subnet — 13+ Nodes):
┌────────────────────────────────────────────────────┐
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ │
│ │  Node 1  │ │  Node 2  │ │  Node 3  │ │  ...   │ │
│ │Frankfurt │ │ Zurich   │ │  Tokyo   │ │Node 13 │ │
│ │          │ │          │ │          │ │Toronto │ │
│ └────┬─────┘ └────┬─────┘ └────┬─────┘ └───┬────┘ │
│      └────────────┴────────────┴────────────┘      │
│              BFT Consensus (9/13 required)          │
│                                                     │
│  BQE CORE CANISTER (all nodes hold full state):    │
│  ┌──────────────────────────────────────────────┐  │
│  │ Business Logic | EventLog | AuditLog         │  │
│  │ FeatureFlags | CircuitBreaker | HealthCheck  │  │
│  │ Stable Memory: ALL domain data               │  │
│  └──────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────┘

FAILURE SCENARIOS:
  1 node fails   → ✅ Consensus continues (12/13 nodes)
  4 nodes fail   → ✅ Consensus continues (9/13 nodes — minimum)
  5+ nodes fail  → ⚠️  Subnet halted, NNS recovery, RPO=0
  All boundary nodes in one region fail → ✅ Other regions serve traffic
```

---

## 10. HA Metrics & Targets

| Component | RTO | RPO | HA Mechanism | Notes |
|-----------|-----|-----|--------------|-------|
| **Canister (single node failure)** | 0s | 0 | BFT consensus continues | Transparent to users |
| **Canister (≤f node failures)** | 0s | 0 | BFT consensus continues | Up to 4 simultaneous failures on 13-node subnet |
| **Canister (>f node failures)** | Variable | 0 | NNS subnet recovery | Extremely rare, multi-continental outage required |
| **Boundary node failure** | < 5s | 0 | Anycast rerouting | DNS/anycast failover |
| **Client offline mode** | < 1s | 0 | OfflineWriteQueue + localStorage | User notified immediately |
| **Circuit breaker activation** | < 30s | 0 | Auto offline mode | Prevents cascade failures |
| **Sync after reconnect** | < 60s | 0 | SyncManager flush | All queued writes applied |
| **Feature flag kill switch** | < 2s | 0 | FeatureFlagStore | Instant, no redeployment |
| **Canister upgrade** | 0s | 0 | Atomic upgrade with stable vars | Zero downtime |
| **Schema migration rollback** | < 5 min | 0 | MigrationRegistry backward() | Admin-triggered |
| **Read-only mode activation** | < 2s | 0 | Feature flag | Writes rejected cleanly |
| **Event log recovery (PITR)** | < 30 min | 0 | EventLog replay | For data correction scenarios |
| **Full snapshot restore** | < 30 min | 0 | SnapshotManager | For disaster recovery |
| **Cycles top-up** | < 15 min | 0 | ICP NNS cycles top-up | Requires operator action |

---

*Document version 1.0 — BQE CORE Clone HA Architecture*  
*Maintained by: Platform Engineering Team*  
*Review cycle: Quarterly or on any architecture change*
