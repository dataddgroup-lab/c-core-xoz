import List "mo:core/List";
import Text "mo:core/Text";
import Nat64 "mo:core/Nat64";
import Nat "mo:core/Nat";

module HealthCheck {

  // ── Types ──────────────────────────────────────────────────────────────

  public type HealthStatus = {
    #Healthy;
    #Degraded;
    #Unhealthy;
    #Unknown;
  };

  public type ComponentHealth = {
    name : Text;
    status : HealthStatus;
    lastChecked : Nat64;
    message : Text;
    latencyNs : ?Nat64;
  };

  public type SystemHealth = {
    overall : HealthStatus;
    components : [ComponentHealth];
    checkedAt : Nat64;
    uptime : Nat64;
    version : Text;
  };

  public type Metrics = {
    totalRequests : Nat64;
    failedRequests : Nat64;
    avgLatencyNs : Nat64;
    uptime : Nat64;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    components : List.List<ComponentHealth>;
    healthHistory : List.List<SystemHealth>;
    var startTime : Nat64;
    var version : Text;
    var totalRequests : Nat64;
    var failedRequests : Nat64;
    var totalLatencyNs : Nat64;
  };

  public func initState(startTime : Nat64) : State {
    {
      components = List.empty<ComponentHealth>();
      healthHistory = List.empty<SystemHealth>();
      var startTime;
      var version = "1.0.0-reliability";
      var totalRequests : Nat64 = 0;
      var failedRequests : Nat64 = 0;
      var totalLatencyNs : Nat64 = 0;
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────

  func aggregateStatus(components : List.List<ComponentHealth>) : HealthStatus {
    var hasUnhealthy = false;
    var hasDegraded = false;
    components.forEach(func(c) {
      switch (c.status) {
        case (#Unhealthy) { hasUnhealthy := true };
        case (#Degraded) { hasDegraded := true };
        case _ {};
      }
    });
    if (hasUnhealthy) #Unhealthy
    else if (hasDegraded) #Degraded
    else #Healthy
  };

  // ── Logic ──────────────────────────────────────────────────────────────

  public func getHealth(s : State, now : Nat64) : SystemHealth {
    let overall = aggregateStatus(s.components);
    let uptime : Nat64 = if (now > s.startTime) now - s.startTime else 0;
    {
      overall;
      components = s.components.toArray();
      checkedAt = now;
      uptime;
      version = s.version;
    }
  };

  public func getLiveness() : Bool { true };

  public func getReadiness(s : State) : Bool {
    // Ready if no components are Unhealthy
    s.components.all(func(c) {
      switch (c.status) {
        case (#Unhealthy) false;
        case _ true;
      }
    })
  };

  public func recordComponentHealth(s : State, component : ComponentHealth) {
    // Upsert by name
    var found = false;
    s.components.mapInPlace(func(c) {
      if (c.name == component.name) {
        found := true;
        component
      } else c
    });
    if (not found) { s.components.add(component) }
  };

  public func getHealthHistory(s : State, limit : Nat) : [SystemHealth] {
    let total = s.healthHistory.size();
    if (limit >= total) {
      return s.healthHistory.toArray()
    };
    // Return last `limit` entries
    s.healthHistory.sliceToArray(total - limit, total)
  };

  public func setVersion(s : State, v : Text) {
    s.version := v
  };

  public func addToHistory(s : State, health : SystemHealth) {
    s.healthHistory.add(health);
    // Keep only last 100 — drop oldest entries when over limit
    let size = s.healthHistory.size();
    if (size > 100) {
      let dropCount = size - 100;
      var dropped = 0;
      let fresh = List.empty<SystemHealth>();
      s.healthHistory.forEach(func(h) {
        if (dropped < dropCount) { dropped += 1 }
        else { fresh.add(h) }
      });
      s.healthHistory.clear();
      s.healthHistory.append(fresh);
    }
  };

  public func recordRequest(s : State, latencyNs : Nat64, failed : Bool) {
    s.totalRequests += 1;
    if (failed) { s.failedRequests += 1 };
    s.totalLatencyNs += latencyNs;
  };

  public func getMetrics(s : State, now : Nat64) : Metrics {
    let uptime : Nat64 = if (now > s.startTime) now - s.startTime else 0;
    let avgLatency : Nat64 = if (s.totalRequests == 0) 0
      else s.totalLatencyNs / s.totalRequests;
    {
      totalRequests = s.totalRequests;
      failedRequests = s.failedRequests;
      avgLatencyNs = avgLatency;
      uptime;
    }
  };

}
