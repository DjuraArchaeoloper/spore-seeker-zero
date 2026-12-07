import { createHash } from "node:crypto";
import { ComputeBudgetProgram, Connection, Keypair, Message, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { base58 } from "@scure/base";

/**
 * The world-first seal: a Solana devnet Memo transaction that records "this explorer was first to find this species".
 *
 *   SPOR-WILD:first:{mint}:{explorerIdHash}:{captureHash}
 *
 * The server builds it with its own devnet fee payer (WILD_SEAL_FEE_PAYER, env only) as the fee payer and the player's
 * saved wallet as a required signer of the memo, so the wallet's signature is the player's consent. The player signs
 * with Mobile Wallet Adapter signTransactions (never signAndSend); the server checks that the signed message is byte for
 * byte the one it built and stored, that the player's signature verifies, then adds its own signature and submits.
 * Devnet only: no SOL of the player's is spent and nothing here can reach mainnet.
 */
export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const SEAL_CLUSTER = "devnet" as const;
/** A devnet blockhash is good for about 60-90 s; the signed transaction must come back well within that. */
export const SEAL_WINDOW = 75_000;
/** Below this the fee payer cannot be trusted to pay (5000 lamports a seal); sealing reports unavailable. */
export const SEAL_MIN_LAMPORTS = 1_000_000;

const short = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
/** The explorer id is never published; the hash binds the seal to the explorer without revealing it. */
export const explorerIdHash = (explorerId: string) => short(`spor-wild:explorer:${explorerId}`);
export const captureHash = (mint: string, explorerId: string, discoveredAt: number) => short(`spor-wild:capture:${mint}:${explorerId}:${discoveredAt}`);
export const sealMemo = (mint: string, explorerId: string, discoveredAt: number) =>
  `SPOR-WILD:first:${mint}:${explorerIdHash(explorerId)}:${captureHash(mint, explorerId, discoveredAt)}`;
export const explorerUrl = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=${SEAL_CLUSTER}`;

/** Reads the fee payer from the environment: a base58 secret key or a JSON byte array (solana-keygen format). */
export function feePayer(env = process.env): Keypair | null {
  const raw = env.WILD_SEAL_FEE_PAYER?.trim();
  if (!raw) return null;
  try {
    const bytes = raw.startsWith("[") ? Uint8Array.from(JSON.parse(raw) as number[]) : base58.decode(raw);
    return Keypair.fromSecretKey(bytes);
  } catch {
    return null;
  }
}

export function sealRpc(env = process.env) {
  const url = env.WILD_SEAL_RPC?.trim() || "https://api.devnet.solana.com";
  if (/mainnet/i.test(url)) throw new Error("The world-first seal runs on devnet only.");
  return url;
}

/** The unsigned seal transaction; `message` is what both signatures cover and what the server stores. */
export function buildSeal(payer: PublicKey, player: PublicKey, memo: string, blockhash: string) {
  const transaction = new Transaction({ feePayer: payer, recentBlockhash: blockhash }).add(new TransactionInstruction({
    programId: MEMO_PROGRAM, keys: [{ pubkey: player, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8"),
  }));
  const message = transaction.serializeMessage();
  const wire = transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
  return { message: message.toString("base64"), transaction: wire.toString("base64") };
}

/** Wallets such as Solflare add priority fees before signing. The most WILD will pay for one seal, on devnet. */
export const SEAL_MAX_UNIT_PRICE = 1_000_000; // micro-lamports per compute unit
export const SEAL_MAX_UNIT_LIMIT = 400_000;

export type SignedSeal = { transaction: Transaction; message: string; blockhashChanged: boolean };
export type SealCheck = SignedSeal | { refused: string };

/**
 * Accepts the wallet-signed transaction if its message is exactly the stored one, or if the only differences are
 * ones wallets legitimately make before signing: Compute Budget instructions (priority fee, capped above) and a fresh
 * blockhash (the caller must confirm it is still valid on devnet). The memo, its single signer, the fee payer and the
 * account list are otherwise locked, and the player's signature must verify over what was actually signed.
 */
export function verifySigned(wire: string, stored: { message: string; wallet: string; memo: string }): SealCheck {
  let transaction: Transaction;
  try {
    const bytes = Buffer.from(wire, "base64");
    if (bytes.length < 64 || bytes.length > 1232) return { refused: "size" };
    transaction = Transaction.from(bytes);
  } catch {
    return { refused: "not a legacy transaction" };
  }
  const message = transaction.serializeMessage().toString("base64");
  const player = transaction.signatures.find(({ publicKey }) => publicKey.toBase58() === stored.wallet);
  if (!player?.signature) return { refused: "player signature missing" };
  // verifySignatures(false) checks every signature that is present and allows the fee payer's slot to be empty.
  if (!transaction.verifySignatures(false)) return { refused: "signature does not verify" };
  if (message === stored.message) return { transaction, message, blockhashChanged: false };

  const original = Message.from(Buffer.from(stored.message, "base64"));
  const payer = original.accountKeys[0].toBase58();
  if (transaction.feePayer?.toBase58() !== payer) return { refused: "fee payer changed" };
  if (transaction.signatures.length !== 2) return { refused: `signers: ${transaction.signatures.length}` };
  let memos = 0;
  for (const instruction of transaction.instructions) {
    const program = instruction.programId.toBase58();
    if (program === MEMO_PROGRAM.toBase58()) {
      memos++;
      const keys = instruction.keys.map((key) => `${key.pubkey.toBase58()}:${key.isSigner}:${key.isWritable}`);
      if (Buffer.from(instruction.data).toString("utf8") !== stored.memo) return { refused: "memo changed" };
      if (keys.length !== 1 || keys[0] !== `${stored.wallet}:true:false`) return { refused: `memo keys: ${keys.join(",")}` };
    } else if (program === ComputeBudgetProgram.programId.toBase58()) {
      if (instruction.keys.length) return { refused: "compute budget with accounts" };
      const data = Buffer.from(instruction.data);
      if (data[0] === 2 && data.length === 5) {
        if (data.readUInt32LE(1) > SEAL_MAX_UNIT_LIMIT) return { refused: `unit limit ${data.readUInt32LE(1)}` };
      } else if (data[0] === 3 && data.length === 9) {
        if (data.readBigUInt64LE(1) > BigInt(SEAL_MAX_UNIT_PRICE)) return { refused: `unit price ${data.readBigUInt64LE(1)}` };
      } else return { refused: `compute budget op ${data[0]}` };
    } else return { refused: `program ${program}` };
  }
  if (memos !== 1) return { refused: `memo count ${memos}` };
  return { transaction, message, blockhashChanged: transaction.recentBlockhash !== original.recentBlockhash };
}

export type SealNetwork = {
  blockhash(): Promise<{ blockhash: string; lastValidBlockHeight: number }>;
  balance(key: PublicKey): Promise<number>;
  send(raw: Buffer): Promise<string>;
  confirmed(signature: string, timeoutMs: number): Promise<boolean>;
  blockhashValid(blockhash: string): Promise<boolean>;
};

/** Devnet over JSON-RPC. Tests replace it with a fake. */
export function devnet(url = sealRpc()): SealNetwork {
  const connection = new Connection(url, "confirmed");
  return {
    blockhash: () => connection.getLatestBlockhash("confirmed"),
    balance: (key) => connection.getBalance(key, "confirmed"),
    send: (raw) => connection.sendRawTransaction(raw, { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 }),
    blockhashValid: async (blockhash) => (await connection.isBlockhashValid(blockhash, { commitment: "confirmed" })).value,
    async confirmed(signature, timeoutMs) {
      const until = Date.now() + timeoutMs;
      for (;;) {
        const { value } = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
        const status = value[0];
        if (status?.err) return false;
        if (status && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized")) return true;
        if (Date.now() > until) return false;
        await new Promise((done) => setTimeout(done, 1000));
      }
    },
  };
}
