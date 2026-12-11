import type { Asset, BrowserWallet, UTxO } from "@meshsdk/core";
import {
  CARDANO_NETWORK,
  EXPORTPROOF_METADATA_LABEL,
  type CardanoProofMetadata,
  type WalletConnectionState,
} from "@/types/cardano";
import type { ExportProof, UpdateProofAnchorInput } from "@/types/export-proof";
import {
  buildCardanoProofMetadata,
  isPreprodNetworkId,
  isValidCardanoTxHash,
} from "@/lib/cardano";

export const PREFERRED_WALLET_ID = "eternl";
export const MIN_ANCHOR_LOVELACE = "1500000"; // 1.50 tADA returned to the exporter's own change address
export const CARDANO_PREPROD_FAUCET_URL =
  "https://docs.cardano.org/cardano-testnets/tools/faucet/";
export const ETERNL_INSTALL_URL = "https://eternl.io/";

const LOVELACE_PER_ADA = BigInt(1_000_000);
const MAX_ERROR_MESSAGE_LENGTH = 280;

export interface InstalledWalletInfo {
  id: string;
  name: string;
  icon: string;
  version: string;
}

export interface CardanoWalletLike {
  getNetworkId(): Promise<number>;
  getChangeAddress(): Promise<string>;
  getUsedAddresses(): Promise<string[]>;
  getBalance(): Promise<Asset[]>;
  getUtxos(): Promise<UTxO[]>;
  signTx(unsignedTx: string, partialSign?: boolean): Promise<string>;
  submitTx(tx: string): Promise<string>;
}

export interface ConnectedWalletSession {
  walletId: string;
  wallet: BrowserWallet;
  state: WalletConnectionState;
}

export type WalletActionPhase = "connect" | "build" | "sign" | "submit";

export type WalletErrorKind =
  | "no_wallet"
  | "wrong_network"
  | "user_rejected"
  | "insufficient_funds"
  | "invalid_tx"
  | "wallet_error";

export interface ClassifiedWalletError {
  kind: WalletErrorKind;
  message: string;
}

export interface AnchorProofResult {
  txHash: string;
  metadata: CardanoProofMetadata;
  anchoredAt: string;
}

export type PersistProofAnchorResult =
  | { ok: true; proof: ExportProof }
  | { ok: false; status: number; code: string; message: string };

/**
 * Formats a lovelace string into human-readable `tADA` using exact BigInt arithmetic.
 */
export function formatLovelaceToAda(
  lovelace: string | null | undefined
): string {
  if (!lovelace || !/^\d+$/.test(lovelace.trim())) {
    return "—";
  }

  const amount = BigInt(lovelace.trim());
  const whole = amount / LOVELACE_PER_ADA;
  const remainder = amount % LOVELACE_PER_ADA;
  const twoDecimals = (remainder / BigInt(10_000)).toString().padStart(2, "0");

  return `${whole.toLocaleString("en-US")}.${twoDecimals} tADA`;
}

/**
 * Extracts total lovelace quantity from a CIP-30 / Mesh asset balance list.
 */
export function extractLovelaceFromAssets(
  assets: ReadonlyArray<{ unit?: string; quantity?: string }>
): string {
  let total = BigInt(0);
  for (const asset of assets) {
    if (
      asset.unit === "lovelace" &&
      typeof asset.quantity === "string" &&
      /^\d+$/.test(asset.quantity.trim())
    ) {
      total += BigInt(asset.quantity.trim());
    }
  }
  return total.toString();
}

/**
 * Truncates a Cardano bech32 address (e.g. `addr_test1q...9x4k`) for display.
 */
export function truncateCardanoAddress(
  address: string,
  prefixLen = 14,
  suffixLen = 8
): string {
  const trimmed = address.trim();
  if (trimmed.length <= prefixLen + suffixLen + 3) {
    return trimmed;
  }
  return `${trimmed.slice(0, prefixLen)}...${trimmed.slice(-suffixLen)}`;
}

/**
 * Verifies a Cardano bech32 payment address uses the testnet (`addr_test1`) prefix.
 */
export function isPreprodAddress(address: string | null | undefined): boolean {
  if (!address) {
    return false;
  }
  return address.trim().toLowerCase().startsWith("addr_test1");
}

/**
 * Chooses the preferred installed CIP-30 wallet (defaulting to Eternl),
 * falling back to the first detected wallet if Eternl is not installed.
 */
export function selectPreferredWallet(
  wallets: readonly InstalledWalletInfo[],
  preferredId = PREFERRED_WALLET_ID
): InstalledWalletInfo | null {
  if (wallets.length === 0) {
    return null;
  }

  const target = preferredId.trim().toLowerCase();
  const exact = wallets.find(
    (wallet) =>
      wallet.id.toLowerCase() === target || wallet.name.toLowerCase() === target
  );
  return exact ?? wallets[0] ?? null;
}

/**
 * Validates and normalizes a real 64-character Cardano transaction hash returned by a wallet.
 */
export function normalizeSubmittedTxHash(rawTxHash: unknown): string {
  if (typeof rawTxHash !== "string") {
    throw new Error("Wallet did not return a valid Cardano transaction hash.");
  }
  const normalized = rawTxHash.trim().toLowerCase();
  if (!isValidCardanoTxHash(normalized)) {
    throw new Error(
      "Wallet returned an unexpected transaction hash format. Expected a 64-character hex digest."
    );
  }
  return normalized;
}

function sanitizeErrorText(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= MAX_ERROR_MESSAGE_LENGTH) {
    return cleaned;
  }
  return `${cleaned.slice(0, MAX_ERROR_MESSAGE_LENGTH - 1)}…`;
}

function getRawErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return sanitizeErrorText(error.message);
  }
  if (typeof error === "string") {
    return sanitizeErrorText(error);
  }
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.info === "string" && record.info.trim()) {
      return sanitizeErrorText(record.info);
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return sanitizeErrorText(record.message);
    }
  }
  return "";
}

function getRawErrorCode(error: unknown): number | null {
  if (typeof error === "object" && error !== null) {
    const code = (error as Record<string, unknown>).code;
    if (typeof code === "number") {
      return code;
    }
  }
  return null;
}

/**
 * Maps CIP-30 and Mesh SDK wallet errors into clear, actionable UX categories.
 * Distinguishes CIP-30 `TxSignError.code === 2` (UserDeclined) from
 * `TxSendError.code === 2` (Failure) using `phase`.
 */
export function classifyWalletError(
  error: unknown,
  phase: WalletActionPhase = "sign"
): ClassifiedWalletError {
  const rawMessage = getRawErrorMessage(error);
  const lower = rawMessage.toLowerCase();
  const code = getRawErrorCode(error);

  if (
    lower.includes("mainnet") ||
    lower.includes("wrong network") ||
    lower.includes("preprod testnet")
  ) {
    return {
      kind: "wrong_network",
      message:
        rawMessage ||
        "Mainnet wallet detected. Switch your wallet to Cardano Preprod Testnet before anchoring.",
    };
  }

  const isUserDeclineCode =
    code === -3 || (code === 2 && phase !== "submit");
  const isUserDeclineMessage =
    lower.includes("declined") ||
    lower.includes("rejected by user") ||
    lower.includes("user rejected") ||
    lower.includes("cancel") ||
    lower.includes("denied") ||
    lower.includes("user refused");

  if (isUserDeclineCode || isUserDeclineMessage) {
    return {
      kind: "user_rejected",
      message:
        phase === "connect"
          ? "Wallet connection request was cancelled. Click Connect when you are ready."
          : "Transaction signature was cancelled in your wallet. No transaction was submitted.",
    };
  }

  if (
    lower.includes("insufficient") ||
    lower.includes("not enough") ||
    lower.includes("no spendable") ||
    lower.includes("minada") ||
    lower.includes("input_limit") ||
    lower.includes("no utxo") ||
    lower.includes("utxos found")
  ) {
    return {
      kind: "insufficient_funds",
      message:
        "Insufficient Preprod tADA balance to cover the 1.50 tADA UTxO output and network fee. Request test ADA from the Cardano Preprod Faucet.",
    };
  }

  if (lower.includes("no cip-30") || lower.includes("not installed")) {
    return {
      kind: "no_wallet",
      message:
        "No Cardano browser wallet detected. Install Eternl (or another CIP-30 wallet) and switch it to Cardano Preprod.",
    };
  }

  if (lower.includes("transaction hash")) {
    return {
      kind: "invalid_tx",
      message: rawMessage,
    };
  }

  return {
    kind: "wallet_error",
    message:
      rawMessage ||
      "Unable to complete the Cardano Preprod wallet action. Check that your wallet is unlocked on Preprod and try again.",
  };
}

/**
 * Discovers installed CIP-30 browser wallets directly from `window.cardano` without
 * eagerly downloading `@meshsdk/core` before the user connects.
 */
export async function discoverInstalledWallets(): Promise<InstalledWalletInfo[]> {
  if (typeof window === "undefined") {
    return [];
  }

  const cardanoGlobal = (
    window as unknown as {
      cardano?: Record<
        string,
        {
          name?: unknown;
          icon?: unknown;
          apiVersion?: unknown;
          enable?: unknown;
        }
      >;
    }
  ).cardano;

  if (!cardanoGlobal || typeof cardanoGlobal !== "object") {
    return [];
  }

  const normalized: InstalledWalletInfo[] = [];
  for (const [id, provider] of Object.entries(cardanoGlobal)) {
    if (
      provider &&
      typeof provider === "object" &&
      typeof provider.enable === "function" &&
      typeof provider.name === "string" &&
      provider.name.trim().length > 0
    ) {
      normalized.push({
        id,
        name: provider.name.trim(),
        icon: typeof provider.icon === "string" ? provider.icon : "",
        version:
          typeof provider.apiVersion === "string" ? provider.apiVersion : "",
      });
    }
  }

  return normalized.sort((a, b) => {
    const aPreferred = a.id.toLowerCase() === PREFERRED_WALLET_ID ? 0 : 1;
    const bPreferred = b.id.toLowerCase() === PREFERRED_WALLET_ID ? 0 : 1;
    if (aPreferred !== bPreferred) {
      return aPreferred - bPreferred;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Resolves a change address from a CIP-30 wallet, falling back to the first used address
 * when `getChangeAddress()` throws or returns an empty string.
 */
export async function resolveWalletChangeAddress(
  wallet: CardanoWalletLike
): Promise<string> {
  try {
    const changeAddress = await wallet.getChangeAddress();
    if (typeof changeAddress === "string" && changeAddress.trim().length > 0) {
      return changeAddress.trim();
    }
  } catch {
    // Fall through to getUsedAddresses()
  }

  const used = await wallet.getUsedAddresses();
  const firstUsed = used.find(
    (addr) => typeof addr === "string" && addr.trim().length > 0
  );
  return firstUsed ? firstUsed.trim() : "";
}

/**
 * Enables a CIP-30 browser wallet via `@meshsdk/core` and reads its network ID,
 * change address, and lovelace balance.
 * Never swallows Mainnet detection: callers must enforce `isPreprodNetworkId(state.networkId)`.
 */
export async function connectCardanoWallet(
  walletId?: string
): Promise<ConnectedWalletSession> {
  if (typeof window === "undefined") {
    throw new Error("Cardano wallets can only be connected in the browser.");
  }

  const installed = await discoverInstalledWallets();
  const targetWallet = walletId
    ? installed.find((w) => w.id.toLowerCase() === walletId.toLowerCase()) ?? {
        id: walletId,
        name: walletId,
        icon: "",
        version: "",
      }
    : selectPreferredWallet(installed);

  if (!targetWallet) {
    throw new Error("No CIP-30 Cardano wallet is installed in this browser.");
  }

  const { BrowserWallet } = await import("@meshsdk/core");
  const wallet = await BrowserWallet.enable(targetWallet.id);
  const state = await readWalletConnectionState(wallet, targetWallet.name);

  return {
    walletId: targetWallet.id,
    wallet,
    state,
  };
}

/**
 * Refreshes live network ID, address, and lovelace balance from an active wallet handle.
 */
export async function readWalletConnectionState(
  wallet: CardanoWalletLike,
  walletName: string
): Promise<WalletConnectionState> {
  const [networkId, changeAddress, balanceAssets] = await Promise.all([
    wallet.getNetworkId(),
    resolveWalletChangeAddress(wallet),
    wallet.getBalance(),
  ]);

  return {
    connected: true,
    walletName,
    networkId,
    address: changeAddress || null,
    lovelaceBalance: extractLovelaceFromAssets(balanceAssets),
  };
}

/**
 * Builds, signs, and submits a real Cardano Preprod transaction carrying ExportProof
 * metadata under label `84720` (sending 1.50 tADA back to the exporter's own change address).
 *
 * Strictly enforces Preprod (`networkId === 0` and `addr_test1...`) and never mocks tx hashes.
 */
export async function anchorProofOnCardanoPreprod(params: {
  wallet: CardanoWalletLike;
  proof: ExportProof;
  issuedAtIso?: string;
  onStageChange?: (stage: "building" | "awaiting_signature" | "submitting") => void;
}): Promise<AnchorProofResult> {
  const { wallet, proof, issuedAtIso, onStageChange } = params;

  if (proof.status === "revoked") {
    throw new Error("This proof has been revoked and cannot be anchored.");
  }

  onStageChange?.("building");

  const networkId = await wallet.getNetworkId();
  if (!isPreprodNetworkId(networkId)) {
    throw new Error(
      "Mainnet wallet detected. Switch your wallet to Cardano Preprod Testnet (networkId 0) before anchoring."
    );
  }

  const changeAddress = await resolveWalletChangeAddress(wallet);
  if (!isPreprodAddress(changeAddress)) {
    throw new Error(
      "Connected wallet address is not a Cardano Preprod testnet address (expected addr_test1...)."
    );
  }

  const utxos = await wallet.getUtxos();
  if (!Array.isArray(utxos) || utxos.length === 0) {
    throw new Error(
      "Insufficient tADA: no spendable UTxOs found in this Preprod wallet. Request test ADA from the Cardano Preprod Faucet."
    );
  }

  const hasNonPreprodUtxo = utxos.some(
    (utxo) =>
      typeof utxo.output?.address === "string" &&
      utxo.output.address.trim().length > 0 &&
      !isPreprodAddress(utxo.output.address)
  );
  if (hasNonPreprodUtxo) {
    throw new Error(
      "Mainnet or non-Preprod UTxO detected in wallet. Switch your wallet to Cardano Preprod Testnet before anchoring."
    );
  }

  const anchoredAt = issuedAtIso ?? new Date().toISOString();
  const metadata = buildCardanoProofMetadata({
    proofCode: proof.proofCode,
    sha256Hash: proof.sha256Hash,
    documentType: proof.documentType,
    documentReference: proof.documentReference,
    issuedAtIso: anchoredAt,
  });

  const { MeshTxBuilder } = await import("@meshsdk/core");
  const txBuilder = new MeshTxBuilder({ network: CARDANO_NETWORK });

  const unsignedTx = await txBuilder
    .txOut(changeAddress, [
      { unit: "lovelace", quantity: MIN_ANCHOR_LOVELACE },
    ])
    .metadataValue(EXPORTPROOF_METADATA_LABEL, metadata)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos)
    .complete();

  onStageChange?.("awaiting_signature");
  const signedTx = await wallet.signTx(unsignedTx);

  onStageChange?.("submitting");
  const rawTxHash = await wallet.submitTx(signedTx);
  const txHash = normalizeSubmittedTxHash(rawTxHash);

  return {
    txHash,
    metadata,
    anchoredAt,
  };
}

/**
 * Persists a real Cardano Preprod transaction anchor (and optional confirmed block height/slot)
 * to `PATCH /api/proofs/[id]`. Never throws on validation or network errors.
 */
export async function persistProofAnchor(params: {
  proofId: string;
  txHash: string;
  anchoredAt: string;
  cardanoBlockHeight?: number | null;
  cardanoSlot?: number | null;
  fetchImpl?: typeof fetch;
}): Promise<PersistProofAnchorResult> {
  const {
    proofId,
    txHash,
    anchoredAt,
    cardanoBlockHeight,
    cardanoSlot,
    fetchImpl = globalThis.fetch,
  } = params;

  const trimmedProofId = proofId.trim();
  if (!trimmedProofId || trimmedProofId === "." || trimmedProofId === "..") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PROOF_ID",
      message: "Cannot persist anchor: proof identifier is missing or invalid.",
    };
  }

  let normalizedTxHash: string;
  try {
    normalizedTxHash = normalizeSubmittedTxHash(txHash);
  } catch (error) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_TX_HASH",
      message: getRawErrorMessage(error) || "Invalid Cardano transaction hash.",
    };
  }

  const payload: UpdateProofAnchorInput = {
    status: "anchored",
    cardanoTxHash: normalizedTxHash,
    anchoredAt,
    ...(cardanoBlockHeight !== undefined ? { cardanoBlockHeight } : {}),
    ...(cardanoSlot !== undefined ? { cardanoSlot } : {}),
  };

  try {
    const response = await fetchImpl(
      `/api/proofs/${encodeURIComponent(trimmedProofId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (
      response.ok &&
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { ok?: unknown }).ok === true &&
      typeof (parsed as { data?: unknown }).data === "object" &&
      (parsed as { data?: unknown }).data !== null
    ) {
      return {
        ok: true,
        proof: (parsed as { data: ExportProof }).data,
      };
    }

    const errorObj =
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as { error?: unknown }).error === "object" &&
      (parsed as { error?: unknown }).error !== null
        ? (parsed as { error: { code?: unknown; message?: unknown } }).error
        : null;

    return {
      ok: false,
      status: response.status,
      code:
        typeof errorObj?.code === "string" ? errorObj.code : "PERSIST_FAILED",
      message:
        typeof errorObj?.message === "string"
          ? errorObj.message
          : `Unable to save anchored proof record (HTTP ${response.status}).`,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Network error while saving the transaction hash to ExportProof. Your Cardano transaction was still submitted.",
    };
  }
}
