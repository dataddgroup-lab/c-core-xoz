import List "mo:core/List";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module EventLog {

  // ── Types ──────────────────────────────────────────────────────────────

  public type EventType = {
    #TimeEntry;
    #ExpenseEntry;
    #ProjectUpdate;
    #BillingEvent;
    #PayrollEvent;
    #InvoiceEvent;
    #AccountingEntry;
    #UserAction;
    #SystemEvent;
  };

  public type EventEntry = {
    id : Text;
    eventType : EventType;
    entityId : Text;
    entityType : Text;
    payload : Text;
    timestamp : Nat64;
    principalId : Text;
    firmId : Text;
    version : Nat64;
    idempotencyKey : Text;
    sequenceNumber : Nat64;
    previousHash : Text;
    hash : Text;
  };

  public type IntegrityReport = {
    totalEvents : Nat;
    sequenceGaps : [Nat64];
    hashChainValid : Bool;
  };

  // ── State (owned by the actor) ─────────────────────────────────────────

  public type State = {
    events : List.List<EventEntry>;
    idempotencyIndex : Map.Map<Text, Nat64>;
    var sequenceCounter : Nat64;
    var lastHash : Text;
  };

  public func initState() : State {
    {
      events = List.empty<EventEntry>();
      idempotencyIndex = Map.empty<Text, Nat64>();
      var sequenceCounter : Nat64 = 0;
      var lastHash = "genesis";
    }
  };

  // ── Internal helpers ───────────────────────────────────────────────────

  func computeHash(prev : Text, payload : Text, ts : Nat64) : Text {
    prev # "|" # payload # "|" # ts.toText()
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func append(s : State, event : EventEntry) : Types.Result<Nat64, Text> {
    switch (s.idempotencyIndex.get(event.idempotencyKey)) {
      case (?seq) { return #ok(seq) };
      case null {};
    };
    s.sequenceCounter += 1;
    let seq = s.sequenceCounter;
    let hash = computeHash(s.lastHash, event.payload, event.timestamp);
    s.lastHash := hash;
    let stored : EventEntry = {
      event with
      sequenceNumber = seq;
      previousHash = s.lastHash;
      hash = hash;
    };
    s.events.add(stored);
    s.idempotencyIndex.add(event.idempotencyKey, seq);
    #ok(seq)
  };

  public func getEventsSince(s : State, sequence : Nat64, limit : Nat) : [EventEntry] {
    var count = 0;
    let result = List.empty<EventEntry>();
    s.events.forEach(func(e) {
      if (e.sequenceNumber > sequence and count < limit) {
        result.add(e);
        count += 1;
      }
    });
    result.toArray()
  };

  public func getEventsByEntity(s : State, entityId : Text, entityType : Text) : [EventEntry] {
    s.events.filter(func(e) {
      e.entityId == entityId and e.entityType == entityType
    }).toArray()
  };

  public func getEventsByFirm(s : State, firmId : Text, since : Nat64, until_ : Nat64) : [EventEntry] {
    s.events.filter(func(e) {
      e.firmId == firmId and e.timestamp >= since and e.timestamp <= until_
    }).toArray()
  };

  public func getLatestSequence(s : State) : Nat64 {
    s.sequenceCounter
  };

  public func replayFrom(s : State, sequence : Nat64) : [EventEntry] {
    s.events.filter(func(e) { e.sequenceNumber >= sequence }).toArray()
  };

  public func getCheckpointAt(s : State, targetTime : Nat64) : ?Nat64 {
    var found : ?Nat64 = null;
    s.events.forEach(func(e) {
      if (e.timestamp <= targetTime) {
        found := ?e.sequenceNumber
      }
    });
    found
  };

  public func verifyIntegrity(s : State) : IntegrityReport {
    let gaps = List.empty<Nat64>();
    var prev : Nat64 = 0;
    var chainValid = true;
    var prevHash = "genesis";

    s.events.forEach(func(e) {
      if (prev != 0 and e.sequenceNumber != prev + 1) {
        var missing : Nat64 = prev + 1;
        while (missing < e.sequenceNumber) {
          gaps.add(missing);
          missing += 1;
        }
      };
      let expected = computeHash(prevHash, e.payload, e.timestamp);
      if (expected != e.hash) {
        chainValid := false
      };
      prevHash := e.hash;
      prev := e.sequenceNumber
    });

    {
      totalEvents = s.events.size();
      sequenceGaps = gaps.toArray();
      hashChainValid = chainValid;
    }
  };

}
