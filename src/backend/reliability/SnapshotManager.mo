import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module SnapshotManager {

  // ── Types ──────────────────────────────────────────────────────────────

  public type SnapshotType = {
    #Full;
    #Incremental;
    #Manual;
  };

  public type Snapshot = {
    id : Text;
    createdAt : Nat64;
    sequenceNumber : Nat64;
    firmId : Text;
    snapshotType : SnapshotType;
    data : Text;
    checksum : Text;
    restoredAt : ?Nat64;
  };

  public type VerifyResult = {
    valid : Bool;
    checksum : Text;
    expectedChecksum : Text;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    snapshots : List.List<Snapshot>;
    var snapshotCounter : Nat64;
  };

  public func initState() : State {
    {
      snapshots = List.empty<Snapshot>();
      var snapshotCounter : Nat64 = 0;
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func computeChecksum(data : Text, ts : Nat64) : Text {
    "chk:" # ts.toText() # ":" # data.size().toText()
  };

  func makeId(s : State, ts : Nat64) : Text {
    s.snapshotCounter += 1;
    "snap-" # ts.toText() # "-" # s.snapshotCounter.toText()
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func createSnapshot(s : State, firmId : Text, snapshotType : SnapshotType, data : Text, ts : Nat64, seq : Nat64) : Types.Result<Text, Text> {
    let id = makeId(s, ts);
    let checksum = computeChecksum(data, ts);
    let snap : Snapshot = {
      id;
      createdAt = ts;
      sequenceNumber = seq;
      firmId;
      snapshotType;
      data;
      checksum;
      restoredAt = null;
    };
    s.snapshots.add(snap);
    #ok(id)
  };

  public func getLatestSnapshot(s : State, firmId : Text) : ?Snapshot {
    var latest : ?Snapshot = null;
    s.snapshots.forEach(func(snap) {
      if (snap.firmId == firmId) {
        switch latest {
          case null { latest := ?snap };
          case (?cur) {
            if (snap.createdAt > cur.createdAt) { latest := ?snap }
          };
        }
      }
    });
    latest
  };

  public func getSnapshotAt(s : State, firmId : Text, timestamp : Nat64) : ?Snapshot {
    // Latest snapshot at or before timestamp
    var best : ?Snapshot = null;
    s.snapshots.forEach(func(snap) {
      if (snap.firmId == firmId and snap.createdAt <= timestamp) {
        switch best {
          case null { best := ?snap };
          case (?cur) {
            if (snap.createdAt > cur.createdAt) { best := ?snap }
          };
        }
      }
    });
    best
  };

  public func listSnapshots(s : State, firmId : Text) : [Snapshot] {
    s.snapshots.filter(func(snap) { snap.firmId == firmId }).toArray()
  };

  public func verifySnapshot(s : State, snapshotId : Text) : VerifyResult {
    switch (s.snapshots.find(func(snap) { snap.id == snapshotId })) {
      case null {
        { valid = false; checksum = ""; expectedChecksum = "" }
      };
      case (?snap) {
        let expected = computeChecksum(snap.data, snap.createdAt);
        { valid = snap.checksum == expected; checksum = snap.checksum; expectedChecksum = expected }
      };
    }
  };

  public func markRestored(s : State, snapshotId : Text, ts : Nat64) : Types.Result<(), Text> {
    var found = false;
    s.snapshots.mapInPlace(func(snap) {
      if (snap.id == snapshotId) {
        found := true;
        { snap with restoredAt = ?ts }
      } else {
        snap
      }
    });
    if (found) #ok(()) else #err("Snapshot not found: " # snapshotId)
  };

  public func pruneOldSnapshots(s : State, firmId : Text, keepCount : Nat) : Nat {
    let firmSnaps = s.snapshots.filter(func(snap) { snap.firmId == firmId });
    let total = firmSnaps.size();
    if (total <= keepCount) { return 0 };
    let pruneCount = total - keepCount;
    // Drop the oldest (first) pruneCount snapshots for this firm
    var deleteCount = 0;
    let kept = s.snapshots.filter(func(snap) {
      if (snap.firmId == firmId and deleteCount < pruneCount) {
        deleteCount += 1;
        false // drop oldest
      } else true
    });
    s.snapshots.clear();
    s.snapshots.append(kept);
    pruneCount
  };

}
