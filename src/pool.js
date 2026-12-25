// Local shielded-pool simulation mirroring Anoma App SDK flow:
// mint (EVM -> shielded) -> transfer (shielded -> shielded) -> burn (shielded -> EVM).
// NOT the official SDK; live path swaps this backend for @anomaorg/anoma-app-sdk on BSC (56).
import { createHash, createHmac, randomBytes } from "node:crypto";

const sha = (s) => createHash("sha256").update(s).digest("hex");

export class ShieldedPool {
  constructor() { this.notes = new Map(); this.nullifiers = new Set(); this.publicLog = []; }
  // Internal note creation; only a top-level mint() is a public event.
  // Transfer outputs are shielded notes too, but publicly they are part of
  // the transfer (nullifier) — not separate mints.
  _createNote(ownerPayAddress, amount, token) {
    const secret = randomBytes(16).toString("hex");
    const commitment = sha(`${ownerPayAddress}:${amount}:${token}:${secret}`);
    this.notes.set(commitment, { owner: ownerPayAddress, amount, token, secret, spent: false });
    return commitment;
  }
  mint(ownerPayAddress, amount, token = "USDT") {
    if (!(amount > 0)) throw new Error("amount must be positive");
    const commitment = this._createNote(ownerPayAddress, amount, token);
    this.publicLog.push({ type: "mint", commitment }); // amount/owner not in public view model
    return commitment;
  }
  transfer(commitment, toPayAddress, amount) {
    const note = this.notes.get(commitment);
    if (!note || note.spent) throw new Error("note missing or spent");
    if (amount > note.amount) throw new Error("insufficient shielded balance");
    const nullifier = sha(`null:${note.secret}`);
    if (this.nullifiers.has(nullifier)) throw new Error("double spend");
    this.nullifiers.add(nullifier); note.spent = true;
    const change = note.amount - amount;
    const out = this._createNote(toPayAddress, amount, note.token);
    const changeNote = change > 0 ? this._createNote(note.owner, change, note.token) : null;
    this.publicLog.push({ type: "transfer", nullifier });
    return { out, changeNote };
  }
  burn(commitment, evmAddress) {
    const note = this.notes.get(commitment);
    if (!note || note.spent) throw new Error("note missing or spent");
    note.spent = true;
    this.publicLog.push({ type: "burn", commitment });
    return { to: evmAddress, amount: note.amount, token: note.token };
  }
  balance(owner) {
    let total = 0;
    for (const n of this.notes.values()) if (n.owner === owner && !n.spent) total += n.amount;
    return total;
  }
  publicView() { return this.publicLog.map(({ type, commitment, nullifier }) => ({ type, commitment: commitment?.slice(0, 12), nullifier: nullifier?.slice(0, 12) })); }
}

export function disclosureReceipt({ invoiceId, amount, token, period, secret }) {
  const payload = `${invoiceId}|${amount}|${token}|${period}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return { invoiceId, amount, token, period, anchorHash: sha(payload), sig };
}
export function verifyReceipt(r, secret) {
  const payload = `${r.invoiceId}|${r.amount}|${r.token}|${r.period}`;
  return r.anchorHash === sha(payload) && r.sig === createHmac("sha256", secret).update(payload).digest("hex");
}
