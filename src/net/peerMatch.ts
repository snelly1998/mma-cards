// A friend over WebRTC (PeerJS). Both browsers run the full engine; only commits (and chat) cross the wire.

import Peer from "peerjs";
import type { DataConnection } from "peerjs";
import { createGame, resolveTurn } from "../engine";
import type { Commit, FighterId, GameState } from "../engine";
import type { Match, MatchEvent } from "../match/types";
import { generateCode, normalizeCode, peerIdForCode, stateDigest } from "./protocol";
import type { NetMessage } from "./protocol";

type Role = "host" | "guest";

const CONNECT_TIMEOUT_MS = 15000;

/** Host: register a game code and wait for a friend. `onCode` fires as soon as the code is ready to share. */
export function hostGame(onCode: (code: string) => void, signal?: AbortSignal, rounds = 3): Promise<Match> {
  return new Promise((resolve, reject) => {
    const code = generateCode();
    const peer = new Peer(peerIdForCode(code));
    let settled = false;
    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      peer.destroy();
      reject(new Error(reason));
    };
    signal?.addEventListener("abort", () => fail("cancelled"));
    peer.on("open", () => onCode(code));
    peer.on("error", (e) => fail(describePeerError(e)));
    peer.on("connection", (conn) => {
      conn.on("open", () => {
        if (settled) {
          conn.close();
          return;
        }
        settled = true;
        const seed = (Math.random() * 0xffffffff) >>> 0;
        const match = new PeerMatch(peer, conn, "host", seed, rounds);
        conn.send({ t: "hello", seed, rounds } satisfies NetMessage);
        resolve(match);
      });
    });
  });
}

/** Guest: connect to a friend's code. Resolves once the host has sent the game seed. */
export function joinGame(rawCode: string, signal?: AbortSignal): Promise<Match> {
  const code = normalizeCode(rawCode);
  return new Promise((resolve, reject) => {
    if (code.length !== 6) return reject(new Error("A game code is 6 letters/numbers"));
    const peer = new Peer();
    let settled = false;
    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      peer.destroy();
      reject(new Error(reason));
    };
    signal?.addEventListener("abort", () => fail("cancelled"));
    const timer = setTimeout(() => fail("No game found with that code (or the host is unreachable)"), CONNECT_TIMEOUT_MS);
    peer.on("error", (e) => fail(describePeerError(e)));
    peer.on("open", () => {
      const conn = peer.connect(peerIdForCode(code), { reliable: true });
      conn.on("error", (e) => fail(String(e)));
      conn.on("open", () => {
        // First message must be the host's hello; after that the match owns the connection.
        const onFirst = (raw: unknown) => {
          const msg = raw as NetMessage;
          if (msg.t !== "hello") return;
          conn.off("data", onFirst);
          clearTimeout(timer);
          settled = true;
          resolve(new PeerMatch(peer, conn, "guest", msg.seed, msg.rounds ?? 3));
        };
        conn.on("data", onFirst);
      });
    });
  });
}

function describePeerError(e: { type?: string; message?: string }): string {
  switch (e.type) {
    case "peer-unavailable":
      return "No game found with that code";
    case "network":
    case "server-error":
    case "socket-error":
    case "socket-closed":
      return "Couldn't reach the matchmaking server — check your connection and try again";
    case "unavailable-id":
      return "That code is taken, try again";
    default:
      return e.message ?? "Connection failed";
  }
}

class PeerMatch implements Match {
  label: string;
  playerId: FighterId;
  initial: GameState;

  private listeners = new Set<(ev: MatchEvent) => void>();
  private local: { turn: number; commit: Commit; state: GameState } | null = null;
  private remote: { turn: number; commit: Commit; digest: string } | null = null;
  private pendingTurn: { resolve: (s: GameState) => void } | null = null;
  private pendingRestart: { resolve: (s: GameState) => void } | null = null;

  constructor(private peer: Peer, private conn: DataConnection, private role: Role, seed: number, private rounds = 3) {
    this.playerId = role === "host" ? 0 : 1;
    this.label = "Friend";
    this.initial = this.newGame(seed);
    conn.on("data", (raw) => this.onMessage(raw as NetMessage));
    conn.on("close", () => this.emit({ type: "disconnected", reason: "Your opponent left" }));
    conn.on("error", (e) => this.emit({ type: "disconnected", reason: String(e) }));
    peer.on("disconnected", () => peer.reconnect());
  }

  private newGame(seed: number): GameState {
    const names: [string, string] = this.role === "host" ? ["You", "Friend"] : ["Friend", "You"];
    return createGame({ seed, names, config: { rounds: this.rounds } });
  }

  private send(msg: NetMessage) {
    if (this.conn.open) this.conn.send(msg);
  }

  private emit(ev: MatchEvent) {
    for (const l of this.listeners) l(ev);
  }

  subscribe(cb: (ev: MatchEvent) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  close() {
    this.conn.close();
    this.peer.destroy();
  }

  sendChat(text: string) {
    this.send({ t: "chat", text });
    this.emit({ type: "chat", from: "me", text });
  }

  submit(state: GameState, commit: Commit): Promise<GameState> {
    this.local = { turn: state.turn, commit, state };
    this.send({ t: "commit", turn: state.turn, commit, digest: stateDigest(state) });
    return new Promise((resolve) => {
      this.pendingTurn = { resolve };
      this.tryResolve();
    });
  }

  restart(): Promise<GameState> {
    if (this.role === "host") {
      const seed = (Math.random() * 0xffffffff) >>> 0;
      this.resetTurn();
      this.send({ t: "hello", seed, rounds: this.rounds });
      return Promise.resolve(this.newGame(seed));
    }
    this.send({ t: "rematch" });
    return new Promise((resolve) => {
      this.pendingRestart = { resolve };
    });
  }

  private resetTurn() {
    this.local = null;
    this.remote = null;
    this.pendingTurn = null;
  }

  private onMessage(msg: NetMessage) {
    switch (msg.t) {
      case "commit":
        this.remote = { turn: msg.turn, commit: msg.commit, digest: msg.digest };
        this.emit({ type: "opponentCommitted" });
        this.tryResolve();
        break;
      case "hello": {
        // Host started a new game (rematch, or one we asked for).
        this.resetTurn();
        this.rounds = msg.rounds ?? 3;
        const state = this.newGame(msg.seed);
        if (this.pendingRestart) {
          this.pendingRestart.resolve(state);
          this.pendingRestart = null;
        } else {
          this.emit({ type: "restarted", state });
        }
        break;
      }
      case "rematch":
        if (this.role === "host") this.restart().then((state) => this.emit({ type: "restarted", state }));
        break;
      case "sync":
        this.resetTurn();
        this.emit({ type: "restarted", state: msg.state });
        break;
      case "chat":
        this.emit({ type: "chat", from: "them", text: msg.text });
        break;
    }
  }

  /** Both commits for the current turn are in: resolve the turn on this side. */
  private tryResolve() {
    if (!this.local || !this.remote || !this.pendingTurn) return;
    if (this.remote.turn !== this.local.turn) return; // stale message from an earlier turn
    const { state, commit } = this.local;
    if (this.remote.digest !== stateDigest(state)) {
      console.warn("State digest mismatch with peer", this.remote.digest, stateDigest(state));
      if (this.role === "host") {
        // Host is the source of truth: push our pre-turn state to the guest and let them re-commit.
        this.send({ t: "sync", state: { ...state, log: [] } });
        this.resetTurn();
        this.emit({ type: "restarted", state });
        return;
      }
    }
    const commits: [Commit, Commit] = this.role === "host" ? [commit, this.remote.commit] : [this.remote.commit, commit];
    const next = resolveTurn(state, commits);
    const { resolve } = this.pendingTurn;
    this.resetTurn();
    resolve(next);
  }
}
