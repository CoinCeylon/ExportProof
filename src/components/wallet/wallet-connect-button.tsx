"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { isPreprodNetworkId } from "@/lib/cardano";
import {
  CARDANO_PREPROD_FAUCET_URL,
  ETERNL_INSTALL_URL,
  classifyWalletError,
  connectCardanoWallet,
  discoverInstalledWallets,
  formatLovelaceToAda,
  isPreprodAddress,
  readWalletConnectionState,
  selectPreferredWallet,
  truncateCardanoAddress,
  type ConnectedWalletSession,
  type InstalledWalletInfo,
} from "@/lib/cardano-wallet";

export interface WalletConnectButtonProps {
  session: ConnectedWalletSession | null;
  onSessionChange: (session: ConnectedWalletSession | null) => void;
  disabled?: boolean;
}

export function WalletConnectButton({
  session,
  onSessionChange,
  disabled = false,
}: WalletConnectButtonProps) {
  const radioGroupName = useId();
  const [installedWallets, setInstalledWallets] = useState<
    InstalledWalletInfo[]
  >([]);
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanSeqRef = useRef(0);
  const sessionSeqRef = useRef(0);
  const connectLockRef = useRef(false);
  const refreshLockRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    const seq = ++scanSeqRef.current;

    void (async () => {
      try {
        const found = await discoverInstalledWallets();
        if (!mountedRef.current || scanSeqRef.current !== seq) {
          return;
        }
        setInstalledWallets(found);
        const preferred = selectPreferredWallet(found);
        setSelectedWalletId((prev) => {
          if (prev && found.some((w) => w.id === prev)) {
            return prev;
          }
          return preferred?.id ?? "";
        });
      } catch (error) {
        if (!mountedRef.current || scanSeqRef.current !== seq) {
          return;
        }
        setErrorMessage(classifyWalletError(error, "connect").message);
      } finally {
        if (mountedRef.current && scanSeqRef.current === seq) {
          setIsScanning(false);
        }
      }
    })();

    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleRescan = useCallback(async () => {
    const seq = ++scanSeqRef.current;
    setIsScanning(true);
    setErrorMessage(null);
    try {
      const found = await discoverInstalledWallets();
      if (!mountedRef.current || scanSeqRef.current !== seq) {
        return;
      }
      setInstalledWallets(found);
      const preferred = selectPreferredWallet(found);
      setSelectedWalletId((prev) => {
        if (prev && found.some((w) => w.id === prev)) {
          return prev;
        }
        return preferred?.id ?? "";
      });
    } catch (error) {
      if (!mountedRef.current || scanSeqRef.current !== seq) {
        return;
      }
      setErrorMessage(classifyWalletError(error, "connect").message);
    } finally {
      if (mountedRef.current && scanSeqRef.current === seq) {
        setIsScanning(false);
      }
    }
  }, []);

  const handleConnect = async (walletId?: string) => {
    if (connectLockRef.current || disabled) {
      return;
    }
    connectLockRef.current = true;
    const seq = ++sessionSeqRef.current;
    setIsConnecting(true);
    setErrorMessage(null);

    try {
      const connectedSession = await connectCardanoWallet(
        walletId || selectedWalletId || undefined
      );
      if (!mountedRef.current || sessionSeqRef.current !== seq) {
        return;
      }
      onSessionChange(connectedSession);
    } catch (error) {
      if (!mountedRef.current || sessionSeqRef.current !== seq) {
        return;
      }
      setErrorMessage(classifyWalletError(error, "connect").message);
    } finally {
      connectLockRef.current = false;
      if (mountedRef.current && sessionSeqRef.current === seq) {
        setIsConnecting(false);
      }
    }
  };

  const handleRefresh = async () => {
    if (!session) {
      await handleRescan();
      return;
    }
    if (refreshLockRef.current || disabled) {
      return;
    }

    refreshLockRef.current = true;
    const seq = ++sessionSeqRef.current;
    setIsRefreshing(true);
    setErrorMessage(null);

    try {
      const refreshedState = await readWalletConnectionState(
        session.wallet,
        session.state.walletName ?? session.walletId
      );
      if (!mountedRef.current || sessionSeqRef.current !== seq) {
        return;
      }
      onSessionChange({
        ...session,
        state: refreshedState,
      });
    } catch {
      // CIP-30 extensions often invalidate the API handle after a network/account switch (AccountChange).
      // Re-enable the same wallet once so Refresh recovers smoothly after switching to Preprod.
      try {
        const reconnected = await connectCardanoWallet(session.walletId);
        if (!mountedRef.current || sessionSeqRef.current !== seq) {
          return;
        }
        onSessionChange(reconnected);
      } catch (reconnectError) {
        if (!mountedRef.current || sessionSeqRef.current !== seq) {
          return;
        }
        setErrorMessage(classifyWalletError(reconnectError, "connect").message);
      }
    } finally {
      refreshLockRef.current = false;
      if (mountedRef.current && sessionSeqRef.current === seq) {
        setIsRefreshing(false);
      }
    }
  };

  const handleDisconnect = () => {
    sessionSeqRef.current += 1;
    connectLockRef.current = false;
    refreshLockRef.current = false;
    setIsConnecting(false);
    setIsRefreshing(false);
    setErrorMessage(null);
    setCopiedAddress(false);
    onSessionChange(null);
  };

  const handleCopyAddress = async () => {
    const address = session?.state.address;
    if (!address || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      if (!mountedRef.current) {
        return;
      }
      setCopiedAddress(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          setCopiedAddress(false);
        }
      }, 2000);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  if (session?.state.connected) {
    const walletLabel = session.state.walletName ?? session.walletId;
    const isTestnetId = isPreprodNetworkId(session.state.networkId);
    const hasPreprodAddr = isPreprodAddress(session.state.address);
    const onPreprod = isTestnetId && hasPreprodAddr;
    const networkLabel =
      session.state.networkId === 1
        ? "Mainnet (Blocked)"
        : onPreprod
          ? "Cardano Preprod"
          : !isTestnetId
            ? "Unsupported Network"
            : "Invalid Preprod Address";

    return (
      <div className="space-y-3">
        <div
          className={[
            "rounded-lg border p-3.5",
            onPreprod
              ? "border-border bg-background"
              : "border-destructive/50 bg-destructive/5",
          ].join(" ")}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Wallet
                className="size-4 shrink-0 text-foreground"
                aria-hidden="true"
              />
              <span className="text-sm font-semibold text-foreground">
                {walletLabel}
              </span>
              {onPreprod ? (
                <Badge className="border-foreground/15 bg-brand-accent font-mono text-[11px] font-semibold text-brand-accent-foreground">
                  {networkLabel}
                </Badge>
              ) : (
                <Badge variant="destructive" className="font-mono text-[11px]">
                  {networkLabel}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void handleRefresh()}
                disabled={disabled || isRefreshing}
                aria-label="Refresh wallet network and balance"
              >
                <RefreshCw
                  className={isRefreshing ? "size-3 animate-spin" : "size-3"}
                  aria-hidden="true"
                />
                Refresh
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleDisconnect}
                disabled={disabled}
              >
                <LogOut className="size-3" aria-hidden="true" />
                Disconnect
              </Button>
            </div>
          </div>

          <div className="mt-3 grid gap-2.5 border-t border-border pt-3 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Connected Address
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className="truncate font-mono text-xs text-foreground tabular-nums"
                  title={session.state.address ?? undefined}
                >
                  {session.state.address
                    ? truncateCardanoAddress(session.state.address)
                    : "Unavailable"}
                </span>
                {session.state.address && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void handleCopyAddress()}
                    aria-label={
                      copiedAddress
                        ? "Wallet address copied"
                        : "Copy wallet address"
                    }
                  >
                    {copiedAddress ? (
                      <Check
                        className="size-3 text-emerald-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3" aria-hidden="true" />
                    )}
                  </Button>
                )}
              </div>
              <span className="sr-only" role="status" aria-live="polite">
                {copiedAddress ? "Wallet address copied to clipboard." : ""}
              </span>
            </div>

            <div>
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Available Balance
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
                {formatLovelaceToAda(session.state.lovelaceBalance)}
              </p>
            </div>
          </div>
        </div>

        {!onPreprod && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/50 bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              {!isTestnetId ? (
                <>
                  <p className="font-semibold">
                    Wrong Cardano Network — Anchoring Blocked
                  </p>
                  <p className="text-foreground">
                    ExportProof only signs transactions on the{" "}
                    <strong>Cardano Preprod Testnet</strong> (network ID{" "}
                    <code className="font-mono">0</code>). Your wallet is
                    currently connected to{" "}
                    <strong>
                      {session.state.networkId === 1
                        ? "Cardano Mainnet"
                        : `network ID ${session.state.networkId ?? "unknown"}`}
                    </strong>
                    .
                  </p>
                  <p className="text-muted-foreground">
                    {session.walletId.toLowerCase() === "eternl"
                      ? "In Eternl, open the network selector in the bottom-right or wallet header, switch to Preprod Testnet, then click Refresh above."
                      : `In ${walletLabel}, switch your active network to Cardano Preprod Testnet, then click Refresh (or Disconnect and reconnect).`}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    Preprod Address Unavailable — Anchoring Blocked
                  </p>
                  <p className="text-foreground">
                    Your wallet reported testnet network ID{" "}
                    <code className="font-mono">0</code>, but did not return a
                    valid <code className="font-mono">addr_test1...</code>{" "}
                    address. Unlock your Preprod account in{" "}
                    <strong>{walletLabel}</strong> and click{" "}
                    <strong>Refresh</strong>.
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            {errorMessage}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isScanning ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-3 text-xs text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          <span>Detecting installed Cardano CIP-30 browser wallets...</span>
        </div>
      ) : installedWallets.length === 0 ? (
        <div className="rounded-lg border border-border bg-background p-4">
          <div className="flex items-start gap-2.5">
            <Wallet
              className="mt-0.5 size-4 shrink-0 text-foreground"
              aria-hidden="true"
            />
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-foreground">
                No Cardano browser wallet detected
              </p>
              <p className="text-muted-foreground">
                Install <strong>Eternl</strong> (recommended) or another CIP-30
                Cardano wallet, switch it to <strong>Preprod Testnet</strong>,
                and fund it with free test ADA (
                <code className="font-mono">tADA</code>).
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={ETERNL_INSTALL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "default", size: "sm" })}
                >
                  Install Eternl Wallet
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
                <a
                  href={CARDANO_PREPROD_FAUCET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Cardano Preprod Faucet
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleRescan()}
                  disabled={disabled}
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Re-scan
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-background p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Connect Cardano Preprod Wallet
              </p>
              <p className="text-xs text-muted-foreground">
                Choose an installed CIP-30 wallet to sign the metadata anchor.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void handleRescan()}
              disabled={disabled || isConnecting}
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              Re-scan
            </Button>
          </div>

          <fieldset
            className="mt-3 flex flex-wrap gap-2 border-0 p-0"
            disabled={disabled || isConnecting}
          >
            <legend className="sr-only">
              Installed Cardano browser wallets
            </legend>
            {installedWallets.map((wallet) => {
              const isSelected = wallet.id === selectedWalletId;
              return (
                <label
                  key={wallet.id}
                  className="relative inline-flex cursor-pointer"
                >
                  <input
                    type="radio"
                    name={radioGroupName}
                    value={wallet.id}
                    checked={isSelected}
                    disabled={disabled || isConnecting}
                    onChange={() => setSelectedWalletId(wallet.id)}
                    className="peer sr-only"
                  />
                  <span
                    className={[
                      "swiss-interactive inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:pointer-events-none peer-disabled:opacity-50",
                      isSelected
                        ? "border-foreground bg-brand-accent text-brand-accent-foreground"
                        : "border-border bg-card text-foreground",
                    ].join(" ")}
                  >
                    <span>{wallet.name}</span>
                    {wallet.id.toLowerCase() === "eternl" && (
                      <span className="font-mono text-[10px] uppercase opacity-75">
                        Recommended
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleConnect()}
              disabled={disabled || isConnecting || !selectedWalletId}
              aria-busy={isConnecting}
            >
              {isConnecting ? (
                <>
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Connecting...
                </>
              ) : (
                <>
                  <Wallet className="size-3.5" aria-hidden="true" />
                  Connect{" "}
                  {installedWallets.find((w) => w.id === selectedWalletId)
                    ?.name ?? "Wallet"}
                </>
              )}
            </Button>
            <a
              href={CARDANO_PREPROD_FAUCET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Need Preprod tADA?
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
