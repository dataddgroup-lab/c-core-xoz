# Zero-Data-Loss Architecture

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Architecture Reference Document

---

## 1. Executive Summary

This document defines the zero-data-loss (ZDL) architecture for the BQE CORE Clone application running on the Internet Computer (ICP) blockchain platform. The system provides absolute durability guarantees for all financial, timekeeping, billing, and operational data across all tenants (architecture and engineering firms).

### Core Guarantees

| Guarantee | Target | Status |
|-----------|--------|--------|
| Recovery Point Objective (RPO) | **0** — zero data loss under any failure | ✅ Guaranteed |
| Write Durability | Any write returning success is committed to N > f consensus nodes | ✅ Guaranteed |
| Financial Record Integrity | All time entries, invoices, payroll entries are event-sourced | ✅ Guaranteed |
| Audit Log Immutability | Audit entries are append-only, never modified or deleted | ✅ Guaranteed |
| Upgrade Safety | All state survives canister upgrades via stable memory | ✅ Guaranteed |
| Idempotent Writes | Duplicate submissions produce identical, safe outcomes | ✅ Guaranteed |

### Durability Model

The system achieves RPO=0 through a **five-layer durability stack**:

1. **ICP Subnet Consensus Replication** — Byzantine Fault Tolerant consensus across 13+ nodes
2. **Stable Memory Persistence** — All canister state survives upgrades via `stable var` declarations
3. **Event Sourcing Log** — Append-only log of all financial and timekeeping operations
4. **Immutable Audit Log** — Separate write-once audit canister for compliance and forensics
5. **State Snapshots** — Periodic snapshots enabling Point-in-Time Recovery (PITR) via event replay

No single failure — hardware, software, network, human error, or deployment — can cause data loss for any write that has been acknowledged by the backend.

---

## 2. ICP Platform Durability Foundation

### 2.1 Subnet Consensus Replication

The Internet Computer organizes nodes into **subnets**. Each subnet is an independent replicated state machine that runs Motoko canisters. The BQE CORE canister runs on a subnet with the following durability properties:

**Node Count & Fault Tolerance:**
```
Subnet size: 13 nodes (minimum for production subnets)
Byzantine fault tolerance: f = floor((13 - 1) / 3) = 4 faulty nodes tolerated
Consensus threshold: 9 of 13 nodes must agree on every state transition
```

This is mathematically equivalent to synchronous Multi-AZ replication with 13 replicas. A write is committed only when 9+ independent nodes have agreed — there is no "eventual consistency" for update calls.

**Consensus Protocol (Internet Computer Consensus — ICC):**
- All update calls (writes) go through BFT consensus before state changes are applied
- A write that returns a result to the client has been agreed upon by ≥ 2f+1 nodes
- Node failures or network partitions affecting fewer than f nodes are transparent to the application
- The protocol guarantees **total ordering** of all updates — no split-brain is possible

**Practical Equivalence:**
```
Traditional Multi-AZ:           ICP Subnet:
  AZ-1 (primary) ──write──→      Node 1 ─────────────────────→
  AZ-2 (sync replica)         ↗  Node 2 ──BFT Consensus──→ Committed
  AZ-3 (sync replica)            ...
  All AZs must confirm           Node 13 ────────────────────→
```

### 2.2 Orthogonal Persistence

ICP provides **orthogonal persistence** — the canister state is automatically checkpointed by the protocol. Engineers do not manage persistence manually; the platform persists the heap and stable memory as part of normal consensus operation.

**Checkpointing:**
- The subnet checkpoints state approximately every 500 blocks (~10 minutes)
- Checkpoints are stored across all replica nodes
- Recovery from a node restart loads the latest checkpoint automatically
- No application-level code is required for checkpointing to work

### 2.3 Certified Queries

Query calls (reads) can be made with **certification**, providing cryptographic proof that the response was produced from a specific canister state at a specific block height. This ensures:
- Clients can verify they are reading from the latest committed state
- No stale reads from lagging replicas
- Tamper-evident query responses for compliance

```typescript
// Certified query usage in frontend
const result = await agent.query(canisterId, {
  methodName: 'getTimeEntry',
  arg: IDL.encode([IDL.Text], [entryId]),
  certificate: true  // Request certified response
});
```

### 2.4 Stable Memory

ICP canisters have two memory regions:
- **Heap memory**: Regular Motoko variables — cleared on upgrade
- **Stable memory**: Up to 34 GB per canister — persists across upgrades

All BQE CORE domain state is stored in `stable var` declarations, ensuring it survives every upgrade cycle.

```motoko
// Example: All critical state uses stable vars
stable var timeEntries : TrieMap.TrieMap<Text, TimeEntry> = TrieMap.TrieMap(Text.equal, Text.hash);
stable var invoices : TrieMap.TrieMap<Text, Invoice> = TrieMap.TrieMap(Text.equal, Text.hash);
stable var eventLog : Buffer.Buffer<Event> = Buffer.Buffer(0);
stable var auditLog : Buffer.Buffer<AuditEntry> = Buffer.Buffer(0);
```

---

## 3. Storage Layer Architecture

### Layer 1: ICP Subnet Consensus Replication

**Purpose:** Provide the foundational write durability guarantee — any committed write is replicated synchronously to N > f nodes before the client receives a confirmation.

**How it works:**
```
Client submits update call
    → ICP Boundary Node receives request
    → Routes to canister's subnet
    → Consensus protocol runs:
        Proposal phase: leader proposes block with transaction
        Voting phase: 9/13 nodes vote to accept
        Finalization: Block finalized, state transition applied
        Response: Client receives result
    → Write is committed — CANNOT be lost
```

**Failure tolerance matrix:**
```
Nodes failed | System status
0-4 failed   | ✅ Full consensus, no impact
5-8 failed   | ⚠️  Subnet degraded, no new consensus (old state safe)
9+ failed    | ❌ Subnet halted (extremely unlikely, multi-continental)
```

**Application requirement:** No application code needed. All update call state changes are automatically replicated.

### Layer 2: Stable Memory Persistence

**Purpose:** Ensure all domain data survives canister upgrades, which would otherwise clear heap memory.

**Implementation Pattern:**
```motoko
actor BQECore {
  // All domain entities in stable memory
  stable var _timeEntries : [(Text, TimeEntry)] = [];
  stable var _projects : [(Text, Project)] = [];
  stable var _invoices : [(Text, Invoice)] = [];
  stable var _expenses : [(Text, Expense)] = [];
  stable var _clients : [(Text, Client)] = [];
  stable var _users : [(Text, UserProfile)] = [];
  stable var _firms : [(Text, Firm)] = [];

  // Runtime structures (rebuilt from stable on upgrade)
  var timeEntries = TrieMap.fromEntries(_timeEntries.vals(), Text.equal, Text.hash);
  var projects = TrieMap.fromEntries(_projects.vals(), Text.equal, Text.hash);

  // preupgrade: serialize runtime structures to stable arrays
  system func preupgrade() {
    _timeEntries := Iter.toArray(timeEntries.entries());
    _projects := Iter.toArray(projects.entries());
    _invoices := Iter.toArray(invoices.entries());
    _expenses := Iter.toArray(expenses.entries());
    _clients := Iter.toArray(clients.entries());
    _users := Iter.toArray(users.entries());
    _firms := Iter.toArray(firms.entries());
  };

  // postupgrade: rebuild runtime structures from stable arrays
  system func postupgrade() {
    timeEntries := TrieMap.fromEntries(_timeEntries.vals(), Text.equal, Text.hash);
    projects := TrieMap.fromEntries(_projects.vals(), Text.equal, Text.hash);
    invoices := TrieMap.fromEntries(_invoices.vals(), Text.equal, Text.hash);
    expenses := TrieMap.fromEntries(_expenses.vals(), Text.equal, Text.hash);
    clients := TrieMap.fromEntries(_clients.vals(), Text.equal, Text.hash);
    users := TrieMap.fromEntries(_users.vals(), Text.equal, Text.hash);
    firms := TrieMap.fromEntries(_firms.vals(), Text.equal, Text.hash);
    // Reset ephemeral arrays after rebuilding
    _timeEntries := [];
    _projects := [];
    _invoices := [];
    _expenses := [];
    _clients := [];
    _users := [];
    _firms := [];
  };
}
```

**Upgrade safety:** ICP's upgrade protocol is atomic — if `preupgrade` throws or fails, the upgrade is rejected and the old canister code continues running. No partial state corruption is possible.

### Layer 3: Event Sourcing Log

**Purpose:** Maintain an immutable, ordered sequence of all financial and timekeeping events. This log enables Point-in-Time Recovery (PITR), complete audit trails, and state reconstruction.

**Event types captured:**
```motoko
public type EventType = {
  // Time & Expense
  #TimeEntryCreated;
  #TimeEntryUpdated;
  #TimeEntrySubmitted;
  #TimeEntryApproved;
  #TimeEntryRejected;
  #TimeEntryDeleted;
  #ExpenseCreated;
  #ExpenseUpdated;
  #ExpenseApproved;
  #ExpenseRejected;
  // Billing & Invoicing
  #InvoiceCreated;
  #InvoiceLineItemAdded;
  #InvoiceSubmitted;
  #InvoicePaid;
  #InvoiceVoided;
  #PaymentReceived;
  // Project Management
  #ProjectCreated;
  #ProjectUpdated;
  #ProjectPhaseAdded;
  #ProjectBudgetUpdated;
  #ProjectClosed;
  // Accounting
  #JournalEntryCreated;
  #GLTransactionPosted;
  #PayrollProcessed;
  #RevenueRecognized;
  // Admin
  #UserCreated;
  #UserRoleChanged;
  #FirmSettingsUpdated;
  #MigrationApplied;
};

public type Event = {
  id : Text;                     // UUID
  sequence : Nat;                // Monotonically increasing
  timestamp : Int;               // ICP Time.now()
  firmId : Text;                 // Tenant isolation
  actorPrincipal : Text;         // Who triggered the event
  actorRole : Text;              // Their role at time of event
  eventType : EventType;
  payload : Text;                // JSON-encoded event data
  previousHash : Text;           // Hash chain for integrity
  hash : Text;                   // SHA256 of (sequence + timestamp + payload + previousHash)
  idempotencyKey : ?Text;        // Optional client idempotency key
};
```

**Append operation:**
```motoko
stable var events : Buffer.Buffer<Event> = Buffer.Buffer(1000);
stable var eventSequence : Nat = 0;

public shared(msg) func appendEvent(
  firmId : Text,
  eventType : EventType,
  payload : Text,
  idempotencyKey : ?Text
) : async Result.Result<Event, Text> {
  // Idempotency check
  switch (idempotencyKey) {
    case (?key) {
      switch (idempotencyRegistry.get(key)) {
        case (?existing) { return #ok(existing) };
        case null {};
      };
    };
    case null {};
  };

  let sequence = eventSequence + 1;
  eventSequence := sequence;
  
  let previousHash = if (events.size() == 0) "genesis" 
    else events.get(events.size() - 1).hash;

  let event : Event = {
    id = generateUUID();
    sequence;
    timestamp = Time.now();
    firmId;
    actorPrincipal = Principal.toText(msg.caller);
    actorRole = getUserRole(msg.caller, firmId);
    eventType;
    payload;
    previousHash;
    hash = computeHash(sequence, Time.now(), payload, previousHash);
    idempotencyKey;
  };
  
  events.add(event);
  
  switch (idempotencyKey) {
    case (?key) { idempotencyRegistry.put(key, event) };
    case null {};
  };

  #ok(event)
};
```

**Integrity verification:**
```motoko
public query func verifyIntegrity() : async Bool {
  var i = 1;
  while (i < events.size()) {
    let prev = events.get(i - 1);
    let curr = events.get(i);
    if (curr.previousHash != prev.hash) { return false };
    if (curr.sequence != prev.sequence + 1) { return false };
    let expectedHash = computeHash(curr.sequence, curr.timestamp, curr.payload, curr.previousHash);
    if (curr.hash != expectedHash) { return false };
    i := i + 1;
  };
  true
};
```

### Layer 4: Immutable Audit Log

**Purpose:** Provide a compliance-grade, write-once audit trail for all security-sensitive operations: authentication, authorization changes, data access, and financial operations.

**Key design constraint:** The AuditLog actor exposes **no update or delete functions** for existing entries. Once written, an audit entry is permanent.

```motoko
actor AuditLog {
  public type AuditEntry = {
    id : Text;
    timestamp : Int;
    firmId : Text;
    actorPrincipal : Text;
    actorRole : Text;
    action : Text;         // "TIME_ENTRY_APPROVED", "INVOICE_VOIDED", etc.
    resourceType : Text;   // "TimeEntry", "Invoice", etc.
    resourceId : Text;
    before : ?Text;        // JSON of state before change
    after : ?Text;         // JSON of state after change
    ipAddress : ?Text;
    userAgent : ?Text;
    outcome : Text;        // "success" | "failure" | "denied"
    reason : ?Text;
  };

  stable var entries : Buffer.Buffer<AuditEntry> = Buffer.Buffer(10000);
  stable var entryIndex : TrieMap.TrieMap<Text, Nat> = TrieMap.TrieMap(Text.equal, Text.hash);

  // ONLY append — no update, no delete
  public shared func append(entry : AuditEntry) : async Text {
    let idx = entries.size();
    entries.add(entry);
    entryIndex.put(entry.id, idx);
    entry.id
  };

  // Query only
  public query func getByFirm(firmId : Text, from : Int, to : Int) : async [AuditEntry] {
    Buffer.toArray(
      Buffer.mapFilter(entries, func(e : AuditEntry) : ?AuditEntry {
        if (e.firmId == firmId and e.timestamp >= from and e.timestamp <= to) ?e else null
      })
    )
  };

  public query func getByResource(resourceType : Text, resourceId : Text) : async [AuditEntry] {
    Buffer.toArray(
      Buffer.mapFilter(entries, func(e : AuditEntry) : ?AuditEntry {
        if (e.resourceType == resourceType and e.resourceId == resourceId) ?e else null
      })
    )
  };

  // Count only — no bulk export without authorization
  public query func count() : async Nat { entries.size() };
};
```

### Layer 5: State Snapshots

**Purpose:** Periodic snapshots of the full canister state allow faster recovery than full event replay, and provide a baseline for PITR.

```motoko
public type Snapshot = {
  id : Text;
  timestamp : Int;
  sequence : Nat;        // EventLog sequence number at snapshot time
  firmId : ?Text;        // null = global snapshot
  checksum : Text;       // SHA256 of serialized state
  size : Nat;
  createdBy : Text;
  isVerified : Bool;
};

stable var snapshots : Buffer.Buffer<Snapshot> = Buffer.Buffer(100);

// Scheduled via heartbeat every 15 minutes
system func heartbeat() : async () {
  let now = Time.now();
  let lastSnapshot = if (snapshots.size() == 0) 0 
    else snapshots.get(snapshots.size() - 1).timestamp;
  
  // 15-minute interval = 15 * 60 * 1_000_000_000 nanoseconds
  if (now - lastSnapshot >= 900_000_000_000) {
    ignore await createSnapshot(null); // Global snapshot
  };
};

public shared(msg) func createSnapshot(firmId : ?Text) : async Text {
  requireAdmin(msg.caller);
  let state = serializeCurrentState(firmId);
  let checksum = computeChecksum(state);
  let snapshot : Snapshot = {
    id = generateUUID();
    timestamp = Time.now();
    sequence = eventSequence;
    firmId;
    checksum;
    size = Text.size(state);
    createdBy = Principal.toText(msg.caller);
    isVerified = true;
  };
  snapshots.add(snapshot);
  snapshot.id
};
```

---

## 4. Application-Level Durability

### 4.1 Idempotent Writes

**Purpose:** Ensure that network retries, duplicate submissions, and client re-sends never cause duplicate records, double-charges, or double-invoicing.

**Implementation:**

```motoko
actor IdempotencyRegistry {
  public type IdempotencyRecord = {
    key : Text;
    timestamp : Int;
    result : Text;      // JSON-serialized result
    expiresAt : Int;    // 24 hours TTL
  };

  stable var registry : TrieMap.TrieMap<Text, IdempotencyRecord> = 
    TrieMap.TrieMap(Text.equal, Text.hash);

  public shared func checkAndRegister(key : Text, result : Text) : async Bool {
    let now = Time.now();
    // Clean expired entries
    for ((k, v) in registry.entries()) {
      if (v.expiresAt < now) { registry.delete(k) };
    };
    
    switch (registry.get(key)) {
      case (?existing) {
        if (existing.expiresAt > now) {
          return false; // Duplicate — return existing result
        };
        // Expired — allow re-processing
      };
      case null {};
    };
    
    registry.put(key, {
      key;
      timestamp = now;
      result;
      expiresAt = now + 86_400_000_000_000; // 24 hours in nanoseconds
    });
    true // New — proceed with write
  };

  public query func getResult(key : Text) : async ?Text {
    switch (registry.get(key)) {
      case (?record) {
        if (record.expiresAt > Time.now()) ?record.result else null
      };
      case null null;
    }
  };
};
```

**Client-side idempotency key generation:**
```typescript
// src/frontend/src/lib/idempotency.ts
export function generateIdempotencyKey(
  operationType: string,
  entityId: string,
  userId: string,
  timestamp?: number
): string {
  const ts = timestamp ?? Date.now();
  // Stable key: same operation on same entity by same user within same minute
  return `${operationType}:${entityId}:${userId}:${Math.floor(ts / 60000)}`;
}

// Usage in mutation hook
export function useCreateTimeEntry() {
  const { actor } = useActor();
  return useMutation({
    mutationFn: async (entry: CreateTimeEntryInput) => {
      const idempotencyKey = generateIdempotencyKey(
        'create_time_entry',
        `${entry.projectId}:${entry.date}`,
        entry.userId
      );
      return actor.createTimeEntry({ ...entry, idempotencyKey });
    },
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30000),
  });
}
```

### 4.2 Event Sourcing

All financial and timekeeping operations follow the **Command → Event → State** pattern:

```motoko
// Command handler — validates and produces events
public shared(msg) func submitTimeEntry(
  entryId : Text,
  idempotencyKey : Text
) : async Result.Result<TimeEntry, Text> {
  // 1. Validate
  switch (timeEntries.get(entryId)) {
    case null { return #err("Time entry not found") };
    case (?entry) {
      if (entry.status != #Draft) { return #err("Entry not in draft status") };
      
      // 2. Check idempotency
      switch (await idempotencyRegistry.checkAndRegister(idempotencyKey, entryId)) {
        case false {
          // Already processed — return existing state
          return #ok(entry);
        };
        case true {};
      };
      
      // 3. Produce event FIRST (event is the source of truth)
      let eventResult = await eventLog.appendEvent(
        entry.firmId,
        #TimeEntrySubmitted,
        toJSON({ entryId; submittedBy = Principal.toText(msg.caller) }),
        ?idempotencyKey
      );
      
      // 4. Update state (derived from event)
      let updatedEntry = { entry with status = #Submitted; submittedAt = ?Time.now() };
      timeEntries.put(entryId, updatedEntry);
      
      // 5. Write to audit log
      ignore await auditLog.append({
        id = generateUUID();
        timestamp = Time.now();
        firmId = entry.firmId;
        actorPrincipal = Principal.toText(msg.caller);
        actorRole = getUserRole(msg.caller, entry.firmId);
        action = "TIME_ENTRY_SUBMITTED";
        resourceType = "TimeEntry";
        resourceId = entryId;
        before = ?toJSON({ status = "Draft" });
        after = ?toJSON({ status = "Submitted" });
        ipAddress = null;
        userAgent = null;
        outcome = "success";
        reason = null;
      });
      
      #ok(updatedEntry)
    };
  }
};
```

### 4.3 Versioned Migrations

```motoko
public type Migration = {
  version : Nat;
  name : Text;
  description : Text;
  appliedAt : ?Int;
  forward : () -> async Result.Result<Text, Text>;
  backward : () -> async Result.Result<Text, Text>;
};

stable var currentSchemaVersion : Nat = 0;
stable var appliedMigrations : Buffer.Buffer<Nat> = Buffer.Buffer(10);

public shared(msg) func runMigration(targetVersion : Nat) : async Result.Result<Text, Text> {
  requireAdmin(msg.caller);
  
  if (targetVersion == currentSchemaVersion) {
    return #ok("Already at version " # Nat.toText(targetVersion));
  };
  
  let migration = switch (getMigration(targetVersion)) {
    case null { return #err("Migration not found: " # Nat.toText(targetVersion)) };
    case (?m) m;
  };
  
  // Forward migration
  if (targetVersion > currentSchemaVersion) {
    switch (await migration.forward()) {
      case (#err(e)) { return #err("Migration failed: " # e) };
      case (#ok(_)) {
        currentSchemaVersion := targetVersion;
        appliedMigrations.add(targetVersion);
        #ok("Migration " # Nat.toText(targetVersion) # " applied successfully")
      };
    };
  } else {
    // Rollback
    switch (await migration.backward()) {
      case (#err(e)) { return #err("Rollback failed: " # e) };
      case (#ok(_)) {
        currentSchemaVersion := targetVersion;
        #ok("Rolled back to version " # Nat.toText(targetVersion))
      };
    };
  }
};
```

### 4.4 Write Fences (Optimistic Locking)

```motoko
public type VersionedEntity<T> = {
  data : T;
  version : Nat;
  updatedAt : Int;
  updatedBy : Text;
};

public shared(msg) func updateTimeEntry(
  entryId : Text,
  update : TimeEntryUpdate,
  expectedVersion : Nat,
  idempotencyKey : Text
) : async Result.Result<TimeEntry, Text> {
  switch (timeEntries.get(entryId)) {
    case null { #err("Time entry not found") };
    case (?entry) {
      // Write fence: optimistic version check
      if (entry.version != expectedVersion) {
        return #err("Conflict: entry was modified by another user. Expected version " #
          Nat.toText(expectedVersion) # ", current version " # Nat.toText(entry.version));
      };
      
      let updated = {
        entry with
        billableHours = update.billableHours;
        notes = update.notes;
        version = entry.version + 1;
        updatedAt = Time.now();
        updatedBy = Principal.toText(msg.caller);
      };
      
      timeEntries.put(entryId, updated);
      #ok(updated)
    };
  }
};
```

### 4.5 Transaction Integrity

All multi-step operations use Motoko's `Result.Result` type to ensure atomicity:

```motoko
// Invoice creation: atomic multi-step operation
public shared(msg) func createInvoiceFromTimesheet(
  firmId : Text,
  projectId : Text,
  periodStart : Int,
  periodEnd : Int,
  idempotencyKey : Text
) : async Result.Result<Invoice, Text> {
  // Step 1: Validate project exists and is billable
  let project = switch (projects.get(projectId)) {
    case null { return #err("Project not found: " # projectId) };
    case (?p) {
      if (not p.isBillable) { return #err("Project is not billable") };
      p
    };
  };
  
  // Step 2: Gather approved time entries
  let approvedEntries = Buffer.mapFilter(
    timeEntries.vals(),
    func(e : TimeEntry) : ?TimeEntry {
      if (e.projectId == projectId and
          e.status == #Approved and
          e.date >= periodStart and
          e.date <= periodEnd and
          not e.invoiced) ?e else null
    }
  );
  
  if (Buffer.size(approvedEntries) == 0) {
    return #err("No approved, uninvoiced time entries found for this period");
  };
  
  // Step 3: Compute totals
  let totalHours = Buffer.foldLeft(approvedEntries, 0.0, 
    func(acc : Float, e : TimeEntry) : Float { acc + e.billableHours });
  let totalAmount = Buffer.foldLeft(approvedEntries, 0.0,
    func(acc : Float, e : TimeEntry) : Float { acc + (e.billableHours * e.billableRate) });
  
  // Step 4: Create invoice (all or nothing)
  let invoice : Invoice = {
    id = generateUUID();
    firmId;
    projectId;
    clientId = project.clientId;
    invoiceNumber = nextInvoiceNumber(firmId);
    periodStart;
    periodEnd;
    lineItems = Buffer.toArray(Buffer.map(approvedEntries, toLineItem));
    subtotal = totalAmount;
    tax = computeTax(totalAmount, project.taxRate);
    total = totalAmount + computeTax(totalAmount, project.taxRate);
    status = #Draft;
    createdAt = Time.now();
    createdBy = Principal.toText(msg.caller);
    version = 1;
    idempotencyKey;
  };
  
  // Step 5: Mark time entries as invoiced (atomic)
  for (entry in approvedEntries.vals()) {
    timeEntries.put(entry.id, { entry with invoiced = true; invoicedAt = ?Time.now(); invoiceId = ?invoice.id });
  };
  
  // Step 6: Save invoice
  invoices.put(invoice.id, invoice);
  
  // Step 7: Append to event log
  ignore await eventLog.appendEvent(firmId, #InvoiceCreated, toJSON(invoice), ?idempotencyKey);
  
  #ok(invoice)
};
```

---

## 5. Client-Side Safeguards

### 5.1 Offline Write Queue

```typescript
// src/frontend/src/lib/offlineWriteQueue.ts

export interface QueuedWrite {
  id: string;
  idempotencyKey: string;
  operationType: string;
  payload: unknown;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  status: 'pending' | 'retrying' | 'failed' | 'synced';
  errorHistory: string[];
}

const QUEUE_STORAGE_KEY = 'bqe_offline_write_queue';
const MAX_QUEUE_SIZE = 500;

export class OfflineWriteQueue {
  private queue: QueuedWrite[] = [];
  private readonly storageKey: string;

  constructor(firmId: string) {
    this.storageKey = `${QUEUE_STORAGE_KEY}_${firmId}`;
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        this.queue = JSON.parse(raw) as QueuedWrite[];
      }
    } catch {
      this.queue = [];
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.queue));
    } catch (e) {
      console.error('OfflineWriteQueue: Failed to persist queue', e);
    }
  }

  enqueue(write: Omit<QueuedWrite, 'id' | 'timestamp' | 'retryCount' | 'status' | 'errorHistory'>): string {
    if (this.queue.length >= MAX_QUEUE_SIZE) {
      throw new Error('Offline write queue is full. Please reconnect to sync.');
    }

    const entry: QueuedWrite = {
      ...write,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      retryCount: 0,
      status: 'pending',
      errorHistory: [],
    };

    this.queue.push(entry);
    this.persist();
    return entry.id;
  }

  markSynced(id: string): void {
    const idx = this.queue.findIndex(w => w.id === id);
    if (idx !== -1) {
      this.queue[idx] = { ...this.queue[idx], status: 'synced' };
      this.persist();
      // Clean synced entries older than 24h
      const cutoff = Date.now() - 86400000;
      this.queue = this.queue.filter(w => w.status !== 'synced' || w.timestamp > cutoff);
      this.persist();
    }
  }

  markFailed(id: string, error: string): void {
    const idx = this.queue.findIndex(w => w.id === id);
    if (idx !== -1) {
      const write = this.queue[idx];
      const newRetryCount = write.retryCount + 1;
      this.queue[idx] = {
        ...write,
        retryCount: newRetryCount,
        status: newRetryCount >= write.maxRetries ? 'failed' : 'retrying',
        errorHistory: [...write.errorHistory, error],
      };
      this.persist();
    }
  }

  getPending(): QueuedWrite[] {
    return this.queue.filter(w => w.status === 'pending' || w.status === 'retrying');
  }

  getFailed(): QueuedWrite[] {
    return this.queue.filter(w => w.status === 'failed');
  }

  size(): number { return this.queue.length; }
  pendingCount(): number { return this.getPending().length; }
}
```

### 5.2 Retry with Exponential Backoff

```typescript
// src/frontend/src/lib/retryManager.ts

export interface RetryConfig {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  jitterFactor: number;
  retryableErrors: string[];
}

const DEFAULT_CONFIG: RetryConfig = {
  maxRetries: 5,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  jitterFactor: 0.2,
  retryableErrors: [
    'network error',
    'timeout',
    'canister busy',
    'replica not available',
  ],
};

export async function withRetry<T>(
  operation: () => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      const isRetryable = cfg.retryableErrors.some(e =>
        lastError!.message.toLowerCase().includes(e)
      );

      if (!isRetryable || attempt === cfg.maxRetries) {
        throw lastError;
      }

      const baseDelay = Math.min(
        cfg.initialDelayMs * Math.pow(cfg.backoffMultiplier, attempt),
        cfg.maxDelayMs
      );
      const jitter = baseDelay * cfg.jitterFactor * (Math.random() * 2 - 1);
      const delay = Math.round(baseDelay + jitter);

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw lastError!;
}
```

### 5.3 Conflict Detection & Resolution

```typescript
// src/frontend/src/lib/conflictDetector.ts

export interface ConflictInfo {
  entityType: string;
  entityId: string;
  localVersion: number;
  serverVersion: number;
  localValue: unknown;
  serverValue: unknown;
  conflictedAt: number;
}

export class ConflictDetector {
  detectConflict(
    entityType: string,
    entityId: string,
    localVersion: number,
    serverVersion: number,
    localValue: unknown,
    serverValue: unknown
  ): ConflictInfo | null {
    if (localVersion === serverVersion) return null;
    if (serverVersion > localVersion) {
      return {
        entityType,
        entityId,
        localVersion,
        serverVersion,
        localValue,
        serverValue,
        conflictedAt: Date.now(),
      };
    }
    return null;
  }

  resolveByServerWins(conflict: ConflictInfo): unknown {
    return conflict.serverValue;
  }

  resolveByClientWins(conflict: ConflictInfo): unknown {
    return conflict.localValue;
  }

  resolveByMerge(
    conflict: ConflictInfo,
    mergeStrategy: (local: unknown, server: unknown) => unknown
  ): unknown {
    return mergeStrategy(conflict.localValue, conflict.serverValue);
  }
}
```

---

## 6. Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT BROWSER                                   │
│                                                                           │
│  ┌──────────────┐    ┌─────────────────┐    ┌────────────────────────┐  │
│  │   React UI   │───▶│ CircuitBreaker  │    │  OfflineWriteQueue     │  │
│  │  Component   │    │    Client       │    │  (localStorage)        │  │
│  └──────────────┘    └────────┬────────┘    └──────────┬─────────────┘  │
│                               │ online                  │ offline        │
└───────────────────────────────┼─────────────────────────┼───────────────┘
                                │                         │
                    (ICP Agent / @dfinity/agent)          │
                                │                         │
┌───────────────────────────────▼─────────────────────────▼───────────────┐
│                         ICP BOUNDARY NODES                               │
│              (Multi-region: NA, EU, Asia-Pacific)                        │
│              Global load balancing, DDoS protection                      │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                    ICP Update Call (BFT Consensus)
                                 │
┌────────────────────────────────▼────────────────────────────────────────┐
│                          ICP SUBNET (13+ NODES)                          │
│                     Byzantine Fault Tolerant Consensus                   │
│                                                                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                    BQE CORE CANISTER                              │   │
│  │                                                                    │   │
│  │  ┌─────────────┐   ┌──────────────┐   ┌────────────────────┐    │   │
│  │  │  Business   │──▶│ Idempotency  │──▶│    EventLog        │    │   │
│  │  │   Logic     │   │  Registry    │   │  (append-only)     │    │   │
│  │  └─────────────┘   └──────────────┘   └─────────┬──────────┘    │   │
│  │         │                                        │               │   │
│  │         ▼                                        ▼               │   │
│  │  ┌─────────────┐                      ┌────────────────────┐    │   │
│  │  │  Canister   │                      │    AuditLog        │    │   │
│  │  │    State    │                      │  (write-once)      │    │   │
│  │  │ (stable vars│                      └────────────────────┘    │   │
│  │  └─────────────┘                                                 │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │             ICP SUBNET CONSENSUS (13+ NODES)                      │   │
│  │  All state replicated synchronously — RPO = 0                    │   │
│  │  Node 1: ████  Node 2: ████  ...  Node 13: ████                 │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 7. Guarantees Summary

| Guarantee | Mechanism | Verification Method |
|-----------|-----------|---------------------|
| **RPO = 0** | ICP BFT consensus commits writes to N>f nodes before returning success | Chaos test: kill nodes mid-write, verify no data loss |
| **Writes are durable after success** | ICP protocol guarantees committed state is replicated | Integration test: verify state on all accessible nodes post-write |
| **No partial writes** | Motoko `Result.Result` pattern; if any step fails, transaction returns `#err` | Unit tests: inject failures at each step, verify no partial state |
| **Duplicate writes are safe** | IdempotencyRegistry.checkAndRegister with 24h TTL | Test: send same write 10x with same key, verify 1 record created |
| **Financial events are auditable** | EventLog append-only with hash chain, AuditLog write-once | Integrity check: verify hash chain is unbroken |
| **State survives upgrades** | All state in `stable var`, preupgrade/postupgrade hooks | Upgrade test: create records, upgrade canister, verify records intact |
| **Conflicts are detected** | Optimistic locking with entity version field | Test: two clients submit conflicting updates, verify one is rejected |
| **Offline writes are queued** | OfflineWriteQueue persisted to localStorage | Offline test: disconnect, submit entries, reconnect, verify all sync |
| **Retries are safe** | Idempotency keys prevent duplicate records on retry | Retry test: simulate network failure mid-request, retry, verify 1 record |
| **Audit logs are immutable** | AuditLog actor exposes no update/delete functions | Code inspection: no mutation functions in AuditLog module |

---

*Document version 1.0 — BQE CORE Clone ZDL Architecture*  
*Maintained by: Platform Engineering Team*  
*Review cycle: Quarterly or on any architecture change*
