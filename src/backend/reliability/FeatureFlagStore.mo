import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Char "mo:core/Char";
import Types "mo:core/Types";

module FeatureFlagStore {

  // ── Types ──────────────────────────────────────────────────────────────

  public type FeatureFlag = {
    name : Text;
    enabled : Bool;
    rolloutPercent : Nat;     // 0–100
    enabledForFirms : [Text];
    enabledForRoles : [Text];
    createdAt : Nat64;
    updatedAt : Nat64;
    description : Text;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    flags : Map.Map<Text, FeatureFlag>;
  };

  public func initState() : State {
    {
      flags = Map.empty<Text, FeatureFlag>();
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  // Deterministic hash for rollout: stable fold over character nat32 values
  func simpleHash(userId : Text) : Nat {
    var h : Nat = 5381;
    for (c in userId.toIter()) {
      h := (h * 33 + c.toNat32().toNat()) % 100_003;
    };
    h % 100
  };

  func arrayContains(arr : [Text], item : Text) : Bool {
    var found = false;
    arr.forEach(func(x) { if (x == item) { found := true } });
    found
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func setFlag(s : State, flag : FeatureFlag) : Types.Result<(), Text> {
    s.flags.add(flag.name, flag);
    #ok(())
  };

  public func isEnabled(s : State, name : Text) : Bool {
    switch (s.flags.get(name)) {
      case null false;
      case (?f) f.enabled;
    }
  };

  public func isEnabledForFirm(s : State, name : Text, firmId : Text) : Bool {
    switch (s.flags.get(name)) {
      case null false;
      case (?f) {
        f.enabled and (
          f.enabledForFirms.size() == 0 or arrayContains(f.enabledForFirms, firmId)
        )
      };
    }
  };

  public func isEnabledForRole(s : State, name : Text, role : Text) : Bool {
    switch (s.flags.get(name)) {
      case null false;
      case (?f) {
        f.enabled and (
          f.enabledForRoles.size() == 0 or arrayContains(f.enabledForRoles, role)
        )
      };
    }
  };

  public func isEnabledForPercent(s : State, name : Text, userId : Text) : Bool {
    switch (s.flags.get(name)) {
      case null false;
      case (?f) {
        f.enabled and simpleHash(userId) < f.rolloutPercent
      };
    }
  };

  public func getAllFlags(s : State) : [FeatureFlag] {
    let result = List.empty<FeatureFlag>();
    s.flags.forEach(func(_k, v) { result.add(v) });
    result.toArray()
  };

  public func deleteFlag(s : State, name : Text) : Types.Result<(), Text> {
    if (s.flags.containsKey(name)) {
      s.flags.remove(name);
      #ok(())
    } else {
      #err("Flag not found: " # name)
    }
  };

  public func bulkUpdate(s : State, flags : [FeatureFlag]) : Types.Result<Nat, Text> {
    var count = 0;
    flags.forEach(func(f) {
      s.flags.add(f.name, f);
      count += 1;
    });
    #ok(count)
  };

}
