import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module ConflictResolver {

  // ── Types ──────────────────────────────────────────────────────────────

  public type ConflictType = {
    #ConcurrentEdit;
    #StaleWrite;
    #DuplicateCreate;
    #DeletedEntity;
    #VersionMismatch;
  };

  public type ConflictResolution = {
    #ServerWins;
    #ClientWins;
    #Merged;
    #ManualResolution;
  };

  public type ConflictStatus = {
    #Pending;
    #AutoResolved;
    #ManuallyResolved;
    #Escalated;
  };

  public type Conflict = {
    id : Text;
    conflictType : ConflictType;
    entityId : Text;
    entityType : Text;
    firmId : Text;
    clientVersion : Nat64;
    serverVersion : Nat64;
    clientData : Text;
    serverData : Text;
    detectedAt : Nat64;
    resolvedAt : ?Nat64;
    resolution : ?ConflictResolution;
    status : ConflictStatus;
  };

  public type VersionCheck = {
    hasConflict : Bool;
    serverVersion : Nat64;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    conflicts : Map.Map<Text, Conflict>;
    entityVersions : Map.Map<Text, Nat64>;
    var conflictCounter : Nat64;
  };

  public func initState() : State {
    {
      conflicts = Map.empty<Text, Conflict>();
      entityVersions = Map.empty<Text, Nat64>();
      var conflictCounter : Nat64 = 0;
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func makeId(s : State, ts : Nat64) : Text {
    s.conflictCounter += 1;
    "conflict-" # ts.toText() # "-" # s.conflictCounter.toText()
  };

  func detectType(clientVersion : Nat64, serverVersion : Nat64) : ConflictType {
    if (clientVersion == 0) { #DuplicateCreate }
    else if (serverVersion == 0) { #DeletedEntity }
    else if (clientVersion < serverVersion) { #StaleWrite }
    else { #ConcurrentEdit }
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func checkVersion(s : State, entityId : Text, clientVersion : Nat64) : VersionCheck {
    let serverVersion : Nat64 = switch (s.entityVersions.get(entityId)) {
      case null 0;
      case (?v) v;
    };
    {
      hasConflict = clientVersion != serverVersion;
      serverVersion;
    }
  };

  public func detectConflict(
    s : State,
    entityId : Text,
    entityType : Text,
    firmId : Text,
    clientVersion : Nat64,
    clientData : Text,
    now : Nat64,
  ) : Types.Result<?Conflict, Text> {
    let serverVersion : Nat64 = switch (s.entityVersions.get(entityId)) {
      case null 0;
      case (?v) v;
    };
    if (clientVersion == serverVersion) {
      return #ok(null)  // no conflict
    };
    let id = makeId(s, now);
    let conflictType = detectType(clientVersion, serverVersion);
    let serverData = ""; // caller provides server data if needed
    let conflict : Conflict = {
      id;
      conflictType;
      entityId;
      entityType;
      firmId;
      clientVersion;
      serverVersion;
      clientData;
      serverData;
      detectedAt = now;
      resolvedAt = null;
      resolution = null;
      status = #Pending;
    };
    s.conflicts.add(id, conflict);
    #ok(?conflict)
  };

  public func resolveConflict(s : State, conflictId : Text, resolution : ConflictResolution, _mergedData : ?Text, now : Nat64) : Types.Result<(), Text> {
    switch (s.conflicts.get(conflictId)) {
      case null { #err("Conflict not found: " # conflictId) };
      case (?c) {
        let status : ConflictStatus = switch resolution {
          case (#ManualResolution) #ManuallyResolved;
          case _ #AutoResolved;
        };
        s.conflicts.add(conflictId, {
          c with
          resolvedAt = ?now;
          resolution = ?resolution;
          status;
        });
        #ok(())
      };
    }
  };

  public func getPendingConflicts(s : State, firmId : Text) : [Conflict] {
    let result = List.empty<Conflict>();
    s.conflicts.forEach(func(_k, c) {
      if (c.firmId == firmId) {
        switch (c.status) {
          case (#Pending) { result.add(c) };
          case _ {};
        }
      }
    });
    result.toArray()
  };

  public func updateEntityVersion(s : State, entityId : Text) : Nat64 {
    let current : Nat64 = switch (s.entityVersions.get(entityId)) {
      case null 0;
      case (?v) v;
    };
    let next : Nat64 = current + 1;
    s.entityVersions.add(entityId, next);
    next
  };

  public func getEntityVersion(s : State, entityId : Text) : Nat64 {
    let v : Nat64 = switch (s.entityVersions.get(entityId)) {
      case null 0;
      case (?v) v;
    };
    v
  };

  public func getConflictHistory(s : State, firmId : Text, since : Nat64) : [Conflict] {
    let result = List.empty<Conflict>();
    s.conflicts.forEach(func(_k, c) {
      if (c.firmId == firmId and c.detectedAt >= since) { result.add(c) }
    });
    result.toArray()
  };

}
