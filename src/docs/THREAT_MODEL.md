# Threat Model & Risk Inventory

**BQE CORE Clone — Internet Computer Platform**  
**Version:** 1.0 | **Status:** Production  
**Classification:** Security Architecture Document  
**Methodology:** STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege)

---

## 1. Scope & Methodology

### 1.1 Scope

This threat model covers the BQE CORE Clone application, a multi-tenant professional services management platform for architecture and engineering firms. The analysis covers:

- **Application layer**: Motoko canisters, React/TypeScript frontend, ICP Agent communication
- **Platform layer**: Internet Computer protocol, subnet consensus, boundary nodes
- **Data layer**: Canister stable memory, EventLog, AuditLog, client-side storage
- **User roles**: Principal/Owner, Project Manager, Staff, Finance, Admin

**In scope:**
- All 17 threat categories specified in the reliability architecture
- Data at rest in canister stable memory
- Data in transit between client and boundary nodes
- Authentication via Internet Identity (chain-key cryptography)
- Authorization enforcement in Motoko actor functions
- Financial calculations (time billing, invoicing, payroll)
- Tenant isolation (firm data partitioning)

**Out of scope:**
- ICP protocol-level attacks (DFINITY's responsibility)
- Physical security of node providers
- End-user device compromise beyond key theft

### 1.2 STRIDE Methodology

Each threat is classified by STRIDE category:
- **S** — Spoofing: impersonating another entity
- **T** — Tampering: modifying data or code
- **R** — Repudiation: denying an action occurred
- **I** — Information Disclosure: unauthorized data access
- **D** — Denial of Service: making system unavailable
- **E** — Elevation of Privilege: gaining unauthorized access level

### 1.3 Risk Scoring

**Likelihood:** 1 (Very Low) — 5 (Very High)  
**Impact:** 1 (Minimal) — 5 (Catastrophic)  
**Severity:** Likelihood × Impact

| Score | Rating |
|-------|--------|
| 1-4 | Low |
| 5-9 | Medium |
| 10-14 | High |
| 15-25 | Critical |

---

## 2. Asset Inventory

The following assets require protection:

| Asset | Classification | Description | Tenants Affected |
|-------|---------------|-------------|-----------------|
| **Time Entries** | Sensitive | Billable hours logged by staff | Per-firm |
| **Invoice Data** | Confidential | Client invoices, billing history | Per-firm |
| **Financial Records** | Confidential | GL entries, payroll, revenue data | Per-firm |
| **Payroll Data** | Highly Confidential | Employee compensation, benefits | Per-firm |
| **Client Data** | Confidential | Client contacts, project history | Per-firm |
| **Project Data** | Sensitive | Project budgets, scope, contracts | Per-firm |
| **Expense Reports** | Sensitive | Employee expense submissions | Per-firm |
| **User Credentials** | Critical | Internet Identity principals | Global |
| **Role Assignments** | Critical | Who has what access to what | Per-firm |
| **Audit Logs** | Confidential | All user actions (compliance) | Per-firm |
| **Event Log** | Critical | Source of truth for all changes | Per-firm |
| **Firm Settings** | Sensitive | Billing rates, tax config, integrations | Per-firm |
| **ICP Canister Controller Key** | Critical | Controls canister upgrades | Global |

---

## 3. Trust Boundaries

```
TRUST BOUNDARY MAP:
═══════════════════════════════════════════════════════════════════

[UNTRUSTED ZONE]
  │
  │  End user browser
  │  ├── React SPA (client-side code, not trusted)
  │  ├── localStorage (user-controlled, can be cleared/modified)
  │  └── Internet Identity wallet (user controls private key)
  │
  ║════ BOUNDARY 1: TLS + ICP Agent Signature ═══════════════════
  │
[SEMI-TRUSTED ZONE]
  │
  │  ICP Boundary Nodes
  │  ├── Route requests to subnet
  │  ├── DDoS protection
  │  └── Cannot modify message content (signed by user)
  │
  ║════ BOUNDARY 2: ICP Protocol + BFT Consensus ════════════════
  │
[TRUSTED ZONE]
  │
  │  ICP Subnet Execution Environment
  │  ├── Canister Wasm execution (deterministic)
  │  ├── Principal authentication (cryptographic)
  │  ├── Message ordering (consensus-guaranteed)
  │  └── Stable memory (protocol-protected)
  │
  │  BQE CORE Canister
  │  ├── All authorization checks performed here
  │  ├── Canister principal = verified identity
  │  └── Role checks: firmId + principal → role mapping
  │
  ║════ BOUNDARY 3: Canister Controller ════════════════════════
  │
[HIGHLY TRUSTED ZONE]
  │
  │  Canister Controller (admin)
  │  ├── Can upgrade canister code
  │  ├── Cannot modify stable memory directly
  │  └── Actions create audit log entries
  │
═══════════════════════════════════════════════════════════════════
```

**Key trust boundary properties:**
1. All messages from clients are **cryptographically signed** by the user's Internet Identity principal — spoofing is computationally infeasible
2. Boundary nodes **cannot modify** signed messages — they route only
3. Canister code executes **deterministically** — no undocumented side effects
4. The canister controller can upgrade code but **stable memory protects data** from being wiped

---

## 4. Threat Inventory

### T01: Hardware Failure

| Field | Value |
|-------|-------|
| **Threat ID** | T01 |
| **STRIDE Category** | D — Denial of Service |
| **Failure Mode** | One or more ICP subnet nodes experience hardware failure (disk failure, CPU failure, power loss, physical damage) |
| **Impact** | If ≤ f nodes fail: no impact (consensus continues). If > f nodes fail: subnet halts, no new writes accepted |
| **Severity** | Likelihood: 2 (individual node failures are common), Impact: 2 (single node = transparent) = **Score: 4 (Low)** |
| **Mitigation** | ICP BFT consensus tolerates f = floor((n-1)/3) simultaneous node failures. For a 13-node subnet, 4 nodes can fail simultaneously with zero impact. Node provider diversity ensures no single hardware batch affects multiple nodes. Hardware failures are expected and designed for. |
| **Verification** | Chaos test: simulate backend returning errors from multiple nodes. Verify write queue activates for >f failures. Verify circuit breaker opens. Verify offline mode activates with pending writes preserved. |

---

### T02: Network Partition

| Field | Value |
|-------|-------|
| **Threat ID** | T02 |
| **STRIDE Category** | D — Denial of Service |
| **Failure Mode** | Network partition splits the subnet into two groups that cannot communicate. One group has fewer than the quorum threshold. |
| **Impact** | The smaller partition cannot make progress (no consensus). The larger partition (≥ 2f+1 nodes) continues normally. If no partition has quorum, subnet halts. |
| **Severity** | Likelihood: 2 (rare for multi-continental subnet), Impact: 3 (temporary unavailability) = **Score: 6 (Medium)** |
| **Mitigation** | ICP consensus protocol is partition-safe by design (Byzantine Generals). The larger partition continues with full durability. Client circuit breaker opens when backend is unreachable. OfflineWriteQueue preserves all pending writes. SyncManager retries on reconnect with exponential backoff. |
| **Verification** | Chaos test: simulate navigator.onLine=false. Verify offline mode activates within 1 second. Verify writes are queued to localStorage. Verify sync occurs on reconnect. Verify no data loss. |

---

### T03: Region Outage

| Field | Value |
|-------|-------|
| **Threat ID** | T03 |
| **STRIDE Category** | D — Denial of Service |
| **Failure Mode** | An entire geographic region (e.g., all EU data centers) experiences an outage (power grid failure, natural disaster, ISP outage) |
| **Impact** | At most 2-3 subnet nodes affected (per node diversity requirements). Consensus continues on remaining 10+ nodes. Boundary nodes in other regions continue serving traffic. |
| **Severity** | Likelihood: 1 (extremely rare), Impact: 2 (minimal, few nodes affected) = **Score: 2 (Low)** |
| **Mitigation** | Node provider diversity ensures no single region holds more than 2-3 nodes of any subnet. ICP boundary nodes in NA, EU, and APAC provide geographic redundancy for client routing. Anycast routing automatically routes clients to the nearest available boundary node. |
| **Verification** | Review node distribution for BQE canister's subnet via ICP dashboard. Verify ≤ 3 nodes in any single geographic region. Chaos test: simulate EU boundary nodes unavailable. Verify US/APAC clients continue operating normally. |

---

### T04: Data Corruption

| Field | Value |
|-------|-------|
| **Threat ID** | T04 |
| **STRIDE Category** | T — Tampering |
| **Failure Mode** | Stable memory bit flip (cosmic ray, hardware fault), disk corruption on a subset of nodes, or silent data corruption in the storage layer |
| **Impact** | Corrupted state may produce incorrect query results, failed transactions, or application panics |
| **Severity** | Likelihood: 1 (extremely rare with ICP consensus + ECC memory), Impact: 4 (financial data corruption) = **Score: 4 (Low)** |
| **Mitigation** | ICP consensus ensures all nodes must agree on state — a bit flip on one node is detectable and overridden by consensus. ECC memory required for all ICP node providers. EventLog hash chain detects any corruption: `verifyIntegrity()` confirms no gaps or modified entries. SnapshotManager provides restore points. If corruption is detected, PITR via EventLog replay restores clean state. |
| **Verification** | Run `EventLog.verifyIntegrity()` daily. Monthly restore test from snapshot. Alert on hash chain verification failure. Verify that corrupted reads from a minority of nodes do not propagate (consensus ensures majority wins). |

---

### T05: Human Error

| Field | Value |
|-------|-------|
| **Threat ID** | T05 |
| **STRIDE Category** | T — Tampering, D — Denial of Service |
| **Failure Mode** | Administrator accidentally deletes critical records, misconfigures billing rates, runs a bulk update with wrong parameters, or deploys an untested migration |
| **Impact** | Data loss, incorrect billing, payroll errors, or service disruption for one or more firms |
| **Severity** | Likelihood: 3 (human errors are common), Impact: 4 (financial impact) = **Score: 12 (High)** |
| **Mitigation** | All writes are event-sourced — accidental deletions create a deletion event, not physical removal, and can be replayed. AuditLog captures all admin actions with before/after state. Optimistic locking prevents unintentional overwrites. Two-person approval for bulk operations in admin UI. Staging environment for migration testing. Read-only mode can be activated to halt writes. PITR via EventLog enables recovery to any point before the error. |
| **Verification** | Test PITR recovery: create records → simulate deletion → replay EventLog → verify records restored. Verify AuditLog captures admin actions. Test bulk-update guard (requires secondary confirmation). |

---

### T06: Software Bugs

| Field | Value |
|-------|-------|
| **Threat ID** | T06 |
| **STRIDE Category** | T — Tampering, D — Denial of Service |
| **Failure Mode** | Off-by-one error in hour calculations, floating-point rounding in financial totals, logic error in billing rate lookup, or infinite loop causing cycles exhaustion |
| **Impact** | Incorrect billing amounts, wrong payroll calculations, data corruption, or canister freeze |
| **Verification** | Unit tests for all financial calculations (100% coverage required for billing, payroll modules). Property-based testing for arithmetic operations. Staging deployment with full test suite before production. Financial calculations use integer arithmetic (cents, not dollars) to avoid floating-point errors. |
| **Severity** | Likelihood: 3 (common in complex financial code), Impact: 4 (financial errors, regulatory impact) = **Score: 12 (High)** |
| **Mitigation** | All financial amounts stored as `Int` (integer cents) — no floating-point arithmetic. `Result.Result` error handling — partial writes return `#err` and are rolled back. Feature flags allow disabling buggy features without deployment. EventLog + PITR allows correction after bug is fixed. Read-only mode halts writes if bug is detected. Automatic rollback via MigrationRegistry for migration bugs. |

---

### T07: Deployment Failure

| Field | Value |
|-------|-------|
| **Threat ID** | T07 |
| **STRIDE Category** | D — Denial of Service, T — Tampering |
| **Failure Mode** | Canister upgrade introduces a bug that breaks state deserialization, causes panic in `postupgrade`, or introduces a logic error that corrupts state on first write |
| **Impact** | Canister may become unavailable or produce incorrect results |
| **Severity** | Likelihood: 2 (rare with good process), Impact: 3 (service disruption) = **Score: 6 (Medium)** |
| **Mitigation** | ICP upgrade is atomic — if `preupgrade()` or `postupgrade()` throws, the upgrade is rejected and the old version continues running (automatic rollback). Pre-upgrade validation: schema version check, health check, and snapshot creation. Staging environment tests all migrations on a copy of production state. Feature flags allow disabling new functionality without rollback. MigrationRegistry tracks all applied migrations and supports rollback. |
| **Verification** | Upgrade test: deploy breaking change, verify ICP rejects it and old version continues. Verify state intact after failed upgrade. Test preupgrade/postupgrade serialization round-trip on representative data. |

---

### T08: Schema Migration Failure

| Field | Value |
|-------|-------|
| **Threat ID** | T08 |
| **STRIDE Category** | T — Tampering |
| **Failure Mode** | A migration that transforms stable data structures encounters unexpected data shapes, crashes mid-migration, or produces incorrect transformed data |
| **Impact** | Data structures partially transformed, leading to read errors or silent data corruption |
| **Severity** | Likelihood: 2, Impact: 4 (data corruption) = **Score: 8 (Medium)** |
| **Mitigation** | All migrations have both `forward()` and `backward()` implementations. MigrationRegistry tracks version and applied status. Migrations are tested on a snapshot of production data in staging before deployment. Schema version compatibility check prevents skipping versions. Each migration runs in a transaction — if any step fails, the backward migration is run to restore previous state. Snapshot created before migration begins. |
| **Verification** | Test `runMigration(N)` then `rollbackMigration()` — verify data restored exactly. Test migration on largest realistic dataset to find performance issues. Test migration with edge-case data (nulls, empty strings, max values). |

---

### T09: Data Drift

| Field | Value |
|-------|-------|
| **Threat ID** | T09 |
| **Failure Mode** | Related entities become inconsistent — e.g., an invoice references a project that has been deleted, a time entry is marked as invoiced but the invoice is missing, or billing rate changes are applied to already-approved entries |
| **Impact** | Incorrect reports, failed invoice generation, billing discrepancies |
| **Severity** | Likelihood: 3 (common in complex systems), Impact: 3 (financial discrepancies) = **Score: 9 (Medium)** |
| **Mitigation** | Foreign key validation on all writes: before creating an invoice, verify all referenced time entry, project, and client IDs exist. EventLog provides ordered record of all changes — drift can be detected by replaying events. Consistency check endpoint (`verifyConsistency()`) that scans for orphaned references. Billing rate snapshots stored on time entries at time of logging (rates can change; historical entries use the rate at time of entry). |
| **Verification** | Run `verifyConsistency()` weekly. Automated test: delete project, verify related entities are either updated or the delete is blocked. Test billing rate change doesn't affect already-submitted entries. |

---

### T10: Race Conditions

| Field | Value |
|-------|-------|
| **Threat ID** | T10 |
| **STRIDE Category** | T — Tampering |
| **Failure Mode** | Two users simultaneously approve the same time entry, generate the same invoice, or process the same payroll batch. One operation overwrites the other's changes. |
| **Impact** | Duplicate invoices, double payments, lost updates |
| **Severity** | Likelihood: 3 (multi-user system), Impact: 4 (financial errors) = **Score: 12 (High)** |
| **Mitigation** | ICP update calls are **serially ordered** by consensus — no true concurrent state mutation is possible on the backend. Motoko actor model is single-threaded — concurrent messages are processed sequentially. However, async `await` creates interleaving points: optimistic locking (entity version field) prevents lost updates during async flows. Idempotency registry prevents duplicate processing. |
| **Verification** | Concurrency test: send 100 simultaneous approval requests for the same time entry. Verify exactly one approval succeeds. Test invoice generation race: two Finance users generate the same period invoice simultaneously. Verify one succeeds and one returns `#err("Invoice already exists for this period")`. |

---

### T11: Concurrency Conflicts

| Field | Value |
|-------|-------|
| **Threat ID** | T11 |
| **STRIDE Category** | T — Tampering |
| **Failure Mode** | User A loads a project record, User B updates the same record, User A submits their changes — User B's update is silently overwritten (lost update anomaly) |
| **Impact** | Silent data loss, incorrect project budgets, billing rates, or time entry details |
| **Severity** | Likelihood: 3 (common in collaborative tools), Impact: 3 (data quality issues) = **Score: 9 (Medium)** |
| **Mitigation** | Optimistic locking: every mutable entity has a `version : Nat` field. Client sends `expectedVersion` with every update. Backend rejects updates where `entity.version != expectedVersion` with HTTP 409 equivalent `#err("Conflict: version mismatch")`. ConflictDetector.ts detects version mismatches on the client and presents the ConflictResolutionDialog. User chooses: keep their changes, accept server version, or merge. |
| **Verification** | Test: two clients load entity at version 1. Client A submits update (version becomes 2). Client B submits update with expectedVersion=1. Verify backend returns conflict error. Verify ConflictResolutionDialog appears in UI. Test all three resolution paths. |

---

### T12: Rogue Writes

| Field | Value |
|-------|-------|
| **Threat ID** | T12 |
| **STRIDE Category** | T — Tampering, E — Elevation of Privilege |
| **Failure Mode** | Authenticated user submits malformed data (negative hours, future-dated invoices with past dates, SQL injection attempt, extremely large payloads) or attempts to write to another firm's data |
| **Impact** | Data corruption, tenant data leakage, service disruption |
| **Severity** | Likelihood: 3 (intentional and accidental), Impact: 4 (tenant isolation violation) = **Score: 12 (High)** |
| **Mitigation** | All inputs validated before processing: hours must be 0–24, dates must be valid, amounts must be positive, text fields have max length. Tenant isolation check on every write: `assert(entry.firmId == callerFirmId)`. Role-based authorization checks: staff cannot create invoices, non-managers cannot approve time. Canister has stable message size limits (maximum inter-canister message size). Payload size limit check before processing. |
| **Verification** | Security tests: attempt to write time entry with firmId of a different tenant. Verify `#err("Unauthorized")`. Test negative hours, zero amounts, dates in year 9999. Test oversized payload. Test cross-tenant data access for all entity types. |

---

### T13: Integration Failures

| Field | Value |
|-------|-------|
| **Threat ID** | T13 |
| **STRIDE Category** | D — Denial of Service |
| **Failure Mode** | HTTP outcalls to external services (tax APIs, currency exchange rates, accounting integrations) timeout or return errors. External webhook deliveries fail. |
| **Impact** | Features dependent on external data are unavailable. Billing calculations using stale exchange rates. |
| **Severity** | Likelihood: 3 (external APIs have SLAs < 99.9%), Impact: 2 (degraded functionality, not data loss) = **Score: 6 (Medium)** |
| **Mitigation** | Circuit breaker pattern for all external calls. Cached external data with TTL — stale cache used when fresh fetch fails. Graceful degradation: mark integration as "offline", continue with manual data entry. All external calls are idempotent (GET requests or POST with idempotency keys). Retry with exponential backoff. Feature flags to disable integrations. |
| **Verification** | Mock external service returning 500 errors. Verify circuit breaker opens. Verify stale cache used. Verify feature degrades gracefully (warning banner, not crash). Test retry behavior on timeout. |

---

### T14: Third-Party Outages

| Field | Value |
|-------|-------|
| **Threat ID** | T14 |
| **STRIDE Category** | D — Denial of Service |
| **Failure Mode** | Internet Identity service is unavailable. Users cannot log in. Existing sessions may be invalidated. Boundary nodes experience issues. |
| **Impact** | New logins impossible. Users with valid sessions may continue for session duration. |
| **Severity** | Likelihood: 2 (Internet Identity is highly available), Impact: 3 (login blocked) = **Score: 6 (Medium)** |
| **Mitigation** | Sessions persist in browser (Internet Identity). Existing authenticated users continue working (sessions are client-side). Canister-side authentication uses Principal — no live validation against Identity service per request. If boundary nodes are down, client circuit breaker activates offline mode. ICP status page monitoring for early warning. |
| **Verification** | Monitor ICP status page. Test session persistence: log in, simulate Internet Identity unavailable, verify existing session continues. Verify login page shows appropriate error when II is down. |

---

### T15: Billing/Payroll Miscalculations

| Field | Value |
|-------|-------|
| **Threat ID** | T15 |
| **STRIDE Category** | T — Tampering |
| **Failure Mode** | Floating-point rounding error in invoice totals, incorrect tax calculation, overtime rate not applied correctly, currency conversion error, wrong billing rate applied to a time entry |
| **Impact** | Incorrect client invoices, underpaid or overpaid employees, tax compliance failures |
| **Severity** | Likelihood: 3 (common in financial software), Impact: 5 (regulatory/legal/financial) = **Score: 15 (Critical)** |
| **Mitigation** | All monetary amounts stored as integers (Int, representing cents). No floating-point arithmetic in financial calculations. Billing rates stored as `Int` (cents per hour). Tax rates stored as `Nat` (basis points: 1000 = 10%). Invoice line items calculated as: `amount = hours * rate / 100` (integer division, never floating-point). Payroll: integer multiplication of hours × cents_per_hour, then divide. EventLog records all financial calculations for audit. Regular reconciliation between EventLog and current state. Property-based tests for all calculation functions with arbitrary inputs. |
| **Verification** | Property test: hours (0–40) × rate (0–50000 cents) produces exact result with no floating-point error. Test tax calculation at all rates. Test overtime calculation thresholds. Reconciliation test: sum all approved time entries for a project, compare to invoice total. |

---

### T16: Clock Drift

| Field | Value |
|-------|-------|
| **Threat ID** | T16 |
| **Failure Mode** | Client browser clock is significantly different from ICP `Time.now()`. Time entries submitted with incorrect timestamps. Token expiry based on client time fails incorrectly. |
| **Impact** | Time entries logged for wrong dates, idempotency key collisions or false uniqueness, incorrect session management |
| **Severity** | Likelihood: 2 (client clocks can drift, ICP nodes are synchronized), Impact: 2 (data quality issue) = **Score: 4 (Low)** |
| **Mitigation** | All authoritative timestamps use ICP `Time.now()` on the backend — client timestamps are advisory only. Time entry date is validated: cannot be more than 7 days in the future or more than 90 days in the past. Idempotency keys use backend timestamp. Canister nodes are synchronized via IC consensus (deterministic execution). Client sends intended date, backend validates and records with server time. |
| **Verification** | Test: submit time entry with client date set to year 2000. Verify backend uses current time and validates date range. Test: set clock 8 days ahead, verify future date rejection. Verify ICP Time.now() produces monotonically increasing timestamps across all nodes. |

---

### T17: Authentication/Authorization Failures

| Field | Value |
|-------|-------|
| **Threat ID** | T17 |
| **STRIDE Category** | S — Spoofing, E — Elevation of Privilege |
| **Failure Mode** | Principal spoofing (impersonating another user), role escalation (Staff user accessing Principal-only functions), cross-tenant access (user from Firm A accessing Firm B data), or session replay attack |
| **Impact** | Unauthorized data access, unauthorized financial transactions, tenant data breach |
| **Severity** | Likelihood: 2 (ICP provides strong auth), Impact: 5 (data breach, financial fraud) = **Score: 10 (High)** |
| **Mitigation** | Principal authentication is cryptographic (Internet Identity chain-key cryptography) — spoofing is computationally infeasible. Every canister function checks: `msg.caller` is a valid Principal, caller is associated with a firm, caller's role permits the operation. Role hierarchy enforced: Principal > Admin > Finance > Project Manager > Staff. Tenant isolation: every entity carries `firmId`, and all queries filter by `firmId` matching the caller's firm. Cross-tenant access attempt → `#err("Unauthorized")` + AuditLog entry. Regular access review: quarterly audit of role assignments. |
| **Verification** | Security test: attempt to call `approvePurchaseOrder()` as Staff principal. Verify rejection and audit log entry. Test cross-tenant read: user from Firm A attempts to query Firm B's invoices. Verify 0 results returned (not an error — information leakage prevention). Test role escalation: attempt to change own role to Admin. Verify rejection. |

---

## 5. Risk Matrix

```
IMPACT →
  5 (Catastrophic) │          │          │   T06    │   T15    │
                   │          │          │          │          │
  4 (Severe)       │          │   T04    │   T05    │   T12    │
                   │          │   T07    │   T10    │   T17*   │
                   │          │          │          │          │
  3 (Moderate)     │          │   T08    │   T09    │          │
                   │          │          │   T11    │          │
                   │          │   T02    │   T13    │          │
                   │          │          │   T14    │          │
  2 (Minor)        │   T03    │   T16    │          │          │
                   │          │          │          │          │
  1 (Minimal)      │          │          │          │          │
                   └──────────┴──────────┴──────────┴──────────┘
                       1           2           3           4           5
                   (Very Low)  (Low)    (Medium)    (High)    (Very High)
                                        LIKELIHOOD →

* T01 (Hardware Failure) appears at Impact:2, Likelihood:2 = Score:4 (Low)
* T17 (Auth Failure) Likelihood is 2 (ICP strong auth), but elevated due to impact if it occurs
```

**Risk Priority Order:**
1. 🔴 **Critical (15-25):** T15 (Billing/Payroll Miscalculations) — Score: 15
2. 🟠 **High (10-14):** T05 (Human Error), T06 (Software Bugs), T10 (Race Conditions), T12 (Rogue Writes), T17 (Auth/Auth Failures)
3. 🟡 **Medium (5-9):** T02 (Network Partition), T08 (Schema Migration), T09 (Data Drift), T11 (Concurrency Conflicts), T13 (Integration Failures), T14 (Third-Party Outages)
4. 🟢 **Low (1-4):** T01 (Hardware Failure), T03 (Region Outage), T04 (Data Corruption), T07 (Deployment Failure), T16 (Clock Drift)

---

## 6. Residual Risk Summary

After mitigations are applied, the following residual risks remain:

| Threat | Residual Risk | Acceptance | Owner |
|--------|--------------|------------|-------|
| T01: Hardware Failure | **Minimal** — BFT consensus absorbs node failures transparently | Accepted | ICP Protocol |
| T02: Network Partition | **Low** — Client offline mode + write queue preserves data | Accepted | Platform Team |
| T03: Region Outage | **Minimal** — Node diversity prevents regional concentration | Accepted | ICP Protocol |
| T04: Data Corruption | **Low** — Hash chain verification detects and PITR recovers | Accepted | Platform Team |
| T05: Human Error | **Medium** — PITR + event sourcing enables recovery, but restoration time varies | Monitor | Engineering Team |
| T06: Software Bugs | **Medium** — Testing reduces but cannot eliminate all bugs | Monitor | Engineering Team |
| T07: Deployment Failure | **Low** — Atomic upgrades with automatic rollback | Accepted | Platform Team |
| T08: Schema Migration | **Low** — Backward migrations and staging testing | Accepted | Engineering Team |
| T09: Data Drift | **Low** — Consistency checks detect, PITR corrects | Accepted | Engineering Team |
| T10: Race Conditions | **Low** — Optimistic locking + serial Motoko execution | Accepted | Platform Team |
| T11: Concurrency Conflicts | **Low** — Optimistic locking + conflict resolution UI | Accepted | Engineering Team |
| T12: Rogue Writes | **Low** — Input validation + tenant isolation + RBAC | Accepted | Engineering Team |
| T13: Integration Failures | **Low** — Graceful degradation, cached data, circuit breaker | Accepted | Engineering Team |
| T14: Third-Party Outages | **Low** — Session persistence, offline mode | Accepted | Platform Team |
| T15: Billing Miscalculations | **Low** — Integer arithmetic + comprehensive testing | Monitor | Engineering Team |
| T16: Clock Drift | **Minimal** — Server-side timestamps, date range validation | Accepted | Engineering Team |
| T17: Auth/Auth Failures | **Low** — Cryptographic identity + RBAC + tenant isolation | Accepted | Platform Team |

**No threat carries an unacceptable residual risk. All High/Critical threats have active mitigations that reduce residual risk to Low or Medium, with ongoing monitoring.**

---

*Document version 1.0 — BQE CORE Clone Threat Model*  
*Maintained by: Security Engineering Team*  
*Review cycle: Quarterly, or after any significant architecture change or security incident*
