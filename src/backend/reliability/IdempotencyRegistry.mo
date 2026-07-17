import Map "mo:core/Map";
import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";
import Types "mo:core/Types";

module IdempotencyRegistry {

  // ── Types ──────────────────────────────────────────────────────────────

  public type IdempotencyRecord = {
    key : Text;
    result : Text;
    createdAt : Nat64;
    expiresAt : Nat64;
    firmId : Text;
    completed : Bool;
  };

  public type CheckResult = {
    status : { #New; #Duplicate };
    existingResult : ?Text;
  };

  public type Stats = {
    totalKeys : Nat;
    activeKeys : Nat;
    expiredKeys : Nat;
  };

  // Default TTL: 24 hours in nanoseconds
  let DEFAULT_TTL_NS : Nat64 = 86_400_000_000_000;

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    registry : Map.Map<Text, IdempotencyRecord>;
  };

  public func initState() : State {
    {
      registry = Map.empty<Text, IdempotencyRecord>();
    }
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func checkAndRegister(s : State, key : Text, firmId : Text, ttlNs : ?Nat64, now : Nat64) : CheckResult {
    switch (s.registry.get(key)) {
      case (?existing) {
        if (existing.expiresAt > now) {
          return {
            status = #Duplicate;
            existingResult = if (existing.completed) ?existing.result else null;
          }
        }
        // Expired — treat as new
      };
      case null {};
    };
    let ttl = switch ttlNs { case (?t) t; case null DEFAULT_TTL_NS };
    let record : IdempotencyRecord = {
      key;
      result = "";
      createdAt = now;
      expiresAt = now + ttl;
      firmId;
      completed = false;
    };
    s.registry.add(key, record);
    { status = #New; existingResult = null }
  };

  public func complete(s : State, key : Text, result : Text) : Types.Result<(), Text> {
    switch (s.registry.get(key)) {
      case null { #err("Key not found: " # key) };
      case (?rec) {
        s.registry.add(key, { rec with result; completed = true });
        #ok(())
      };
    }
  };

  public func isRegistered(s : State, key : Text, now : Nat64) : Bool {
    switch (s.registry.get(key)) {
      case null false;
      case (?rec) { rec.expiresAt > now };
    }
  };

  public func cleanup(s : State, beforeTimestamp : Nat64) : Nat {
    let toRemove = List.empty<Text>();
    s.registry.forEach(func(k, v) {
      if (v.expiresAt < beforeTimestamp) { toRemove.add(k) }
    });
    toRemove.forEach(func(k) { s.registry.remove(k) });
    toRemove.size()
  };

  public func getStats(s : State, now : Nat64) : Stats {
    var active = 0;
    var expired = 0;
    s.registry.forEach(func(_k, v) {
      if (v.expiresAt > now) { active += 1 } else { expired += 1 }
    });
    {
      totalKeys = s.registry.size();
      activeKeys = active;
      expiredKeys = expired;
    }
  };

}
