// TutupBuku Pay — shielded pool simulation tests.
// Run: npm test   (or: node test/pool.test.js)
import assert from "node:assert";
import { ShieldedPool, disclosureReceipt, verifyReceipt } from "../src/pool.js";

let passed = 0;
const check = (fn) => { fn(); passed++; };

const pool = new ShieldedPool();
const employer = "pay_employer", creator = "pay_creator";

// Mint: employer shields 500 USDT.
check(() => assert.throws(() => pool.mint(employer, 0), /positive/));
const c1 = pool.mint(employer, 500);
check(() => assert.equal(pool.balance(employer), 500));

// Shielded transfer: 320 to the creator, 180 change back to the employer.
const { out, changeNote } = pool.transfer(c1, creator, 320);
check(() => assert.equal(pool.balance(creator), 320));
check(() => assert.equal(pool.balance(employer), 180));
check(() => assert.ok(changeNote, "change note should exist"));

// Double-spend and overspend are rejected.
check(() => assert.throws(() => pool.transfer(c1, creator, 1), /spent/));
check(() => assert.throws(() => pool.transfer(out, employer, 999), /insufficient/));

// Burn: creator unshields 320 to a public EVM address; note cannot burn twice.
const burned = pool.burn(out, "0x1111111111111111111111111111111111111111");
check(() => assert.equal(burned.amount, 320));
check(() => assert.equal(pool.balance(creator), 0));
check(() => assert.throws(() => pool.burn(out, "0x1111111111111111111111111111111111111111"), /spent/));

// Public story is exactly mint -> transfer -> burn (transfer outputs are
// shielded notes, not extra public mints).
check(() => assert.deepEqual(pool.publicView().map((e) => e.type), ["mint", "transfer", "burn"]));

// Leak-check: the public view carries hashes only — no amount, owner,
// pay address, or token fields anywhere in the serialized log.
const view = pool.publicView();
const serialized = JSON.stringify(view);
check(() => assert.ok(!serialized.includes(employer) && !serialized.includes(creator),
  "public view leaks a pay address"));
check(() => assert.ok(view.every((e) => !("amount" in e) && !("owner" in e) && !("token" in e)),
  "public view leaks amount/owner/token fields"));
check(() => assert.ok(view.every((e) =>
  Object.values(e).every((v) => v === undefined || typeof v === "string")),
  "public view contains a non-hash value"));

// Selective disclosure: receipt verifies, tampering breaks it.
const r = disclosureReceipt({
  invoiceId: "INV-2026-12", amount: 320, token: "USDT",
  period: "2026-12", secret: "s3cret",
});
check(() => assert.ok(verifyReceipt(r, "s3cret")));
check(() => assert.ok(!verifyReceipt({ ...r, amount: 999 }, "s3cret")));
check(() => assert.ok(!verifyReceipt({ ...r, period: "2026-11" }, "s3cret")));
check(() => assert.ok(!verifyReceipt(r, "wrong-secret")));

console.log(`${passed}/${passed} PASS`);
