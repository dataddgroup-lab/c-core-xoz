import List  "mo:core/List";
import Map   "mo:core/Map";
import Time  "mo:core/Time";
import Nat   "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Prim  "mo:⛔";

module {

  // ── Types ──────────────────────────────────────────────────────────────

  public type InviteStatus = {
    #Pending;
    #Accepted;
    #Cancelled;
    #Expired;
  };

  public type InviteRecord = {
    id        : Text;
    token     : Text;
    email     : Text;
    name      : Text;
    firmId    : Text;
    invitedBy : Text;
    sentAt    : Int;
    expiresAt : Int;
    status    : InviteStatus;
  };

  // ── State ──────────────────────────────────────────────────────────────

  public type State = {
    invites    : Map.Map<Text, InviteRecord>;  // token → record
    byId       : Map.Map<Text, Text>;           // id → token
    var nextId : Nat;
  };

  public func initState() : State {
    {
      invites    = Map.empty<Text, InviteRecord>();
      byId       = Map.empty<Text, Text>();
      var nextId = 1;
    }
  };

  // 72 hours in nanoseconds (72 * 60 * 60 * 1_000_000_000)
  public let TTL_NS : Int = 259_200_000_000_000;

  // ── Helpers ────────────────────────────────────────────────────────────

  /// Cheap deterministic token — not a cryptographic secret, good enough for invite links.
  func genToken(id : Text, email : Text, ts : Int) : Text {
    let raw = id # ":" # email # ":" # ts.toText();
    var h : Nat = 5381;
    for (c in raw.toIter()) {
      let v = Prim.charToNat32(c).toNat();
      h := (h * 31 + v) % 0xFFFF_FFFF_FFFF;
    };
    "inv-" # id # "-" # h.toText()
  };

  // ── API ────────────────────────────────────────────────────────────────

  public func create(
    state     : State,
    email     : Text,
    name      : Text,
    firmId    : Text,
    invitedBy : Text,
  ) : { #ok : InviteRecord; #err : Text } {
    // Block duplicate pending invites for the same email+firm
    var hasPending = false;
    for ((_, rec) in state.invites.entries()) {
      if (rec.email == email and rec.firmId == firmId and rec.status == #Pending) {
        hasPending := true;
      };
    };
    if (hasPending) {
      return #err("A pending invite already exists for " # email # ". Use resendInvite to resend it.");
    };

    let ts    = Time.now();
    let id    = "invite-" # state.nextId.toText();
    state.nextId += 1;
    let token = genToken(id, email, ts);
    let rec : InviteRecord = {
      id;
      token;
      email;
      name;
      firmId;
      invitedBy;
      sentAt    = ts;
      expiresAt = ts + TTL_NS;
      status    = #Pending;
    };
    state.invites.add(token, rec);
    state.byId.add(id, token);
    #ok(rec)
  };

  public func getByToken(state : State, token : Text) : ?InviteRecord {
    state.invites.get(token)
  };

  public func getById(state : State, id : Text) : ?InviteRecord {
    switch (state.byId.get(id)) {
      case null null;
      case (?token) state.invites.get(token);
    }
  };

  public func accept(
    state  : State,
    token  : Text,
    _first : Text,
    _last  : Text,
  ) : { #ok; #err : Text } {
    switch (state.invites.get(token)) {
      case null { #err("Invite not found") };
      case (?rec) {
        switch (rec.status) {
          case (#Accepted)  { #err("Invite has already been accepted.") };
          case (#Cancelled) { #err("Invite has been cancelled.") };
          case (#Expired)   { #err("Invite has expired.") };
          case (#Pending) {
            let now_ = Time.now();
            if (now_ > rec.expiresAt) {
              state.invites.add(token, { rec with status = #Expired });
              return #err("Invite has expired.");
            };
            state.invites.add(token, { rec with status = #Accepted });
            #ok
          };
        }
      };
    }
  };

  public func cancel(state : State, id : Text) : { #ok; #err : Text } {
    switch (state.byId.get(id)) {
      case null { #err("Invite not found: " # id) };
      case (?token) {
        switch (state.invites.get(token)) {
          case null { #err("Invite data missing") };
          case (?rec) {
            switch (rec.status) {
              case (#Accepted)  { #err("Cannot cancel an already-accepted invite.") };
              case (#Cancelled) { #err("Invite is already cancelled.") };
              case (#Expired)   { #err("Invite has already expired.") };
              case (#Pending) {
                state.invites.add(token, { rec with status = #Cancelled });
                #ok
              };
            }
          };
        }
      };
    }
  };

  public func resend(state : State, id : Text) : { #ok : InviteRecord; #err : Text } {
    switch (state.byId.get(id)) {
      case null { #err("Invite not found: " # id) };
      case (?oldToken) {
        switch (state.invites.get(oldToken)) {
          case null { #err("Invite data missing") };
          case (?rec) {
            switch (rec.status) {
              case (#Accepted)  { #err("Cannot resend an accepted invite.") };
              case (#Cancelled) { #err("Cannot resend a cancelled invite.") };
              case (#Pending or #Expired) {
                let ts       = Time.now();
                let newToken = genToken(id, rec.email, ts);
                let updated : InviteRecord = {
                  rec with
                  token     = newToken;
                  sentAt    = ts;
                  expiresAt = ts + TTL_NS;
                  status    = #Pending;
                };
                state.invites.remove(oldToken);
                state.invites.add(newToken, updated);
                state.byId.add(id, newToken);
                #ok(updated)
              };
            }
          };
        }
      };
    }
  };

  public func listPending(state : State, firmId : Text) : [InviteRecord] {
    let now_   = Time.now();
    let result = List.empty<InviteRecord>();
    for ((_, rec) in state.invites.entries()) {
      if (rec.firmId == firmId) {
        let effective : InviteStatus =
          if (rec.status == #Pending and now_ > rec.expiresAt) { #Expired }
          else { rec.status };
        if (effective == #Pending) {
          result.add(rec);
        };
      };
    };
    result.toArray()
  };

}
