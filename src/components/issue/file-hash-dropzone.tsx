"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Fingerprint,
  Loader2,
  Lock,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatShortHash, sha256HexFromFile } from "@/lib/hash";

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB safety cap for in-browser hashing
const MAX_MIME_LENGTH = 120;
const ACCEPTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);
const ACCEPTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".webp"];

export interface HashedFileInfo {
  fileName: string;
  fileSizeBytes: number;
  fileMimeType: string;
  sha256Hash: string;
}

interface FileHashDropzoneProps {
  value: HashedFileInfo | null;
  onChange: (value: HashedFileInfo | null) => void;
  onHashingChange?: (isHashing: boolean) => void;
  disabled?: boolean;
  error?: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isSupportedDocument(file: File): boolean {
  const normalizedType = file.type.trim().toLowerCase();
  if (normalizedType && ACCEPTED_MIME_TYPES.has(normalizedType)) {
    return true;
  }
  const lowerName = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

function inferMimeType(file: File): string {
  const normalized = file.type.trim().toLowerCase();
  if (normalized === "image/jpg") return "image/jpeg";
  if (normalized && ACCEPTED_MIME_TYPES.has(normalized)) {
    return normalized.slice(0, MAX_MIME_LENGTH);
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return (normalized || "application/octet-stream").slice(0, MAX_MIME_LENGTH);
}

export function FileHashDropzone({
  value,
  onChange,
  onHashingChange,
  disabled = false,
  error,
}: FileHashDropzoneProps) {
  const inputId = useId();
  const errorId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hashRequestRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isHashing, setIsHashing] = useState(false);
  const [hashError, setHashError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const setHashingState = useCallback(
    (next: boolean) => {
      setIsHashing(next);
      onHashingChange?.(next);
    },
    [onHashingChange]
  );

  useEffect(() => {
    return () => {
      hashRequestRef.current += 1;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      setHashError(null);
      setCopiedHash(false);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }

      if (file.size <= 0) {
        setHashError(
          "The selected file is empty (0 bytes). Choose a valid document."
        );
        onChange(null);
        return;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        setHashError(
          `File exceeds the ${formatFileSize(MAX_FILE_SIZE_BYTES)} browser hashing limit.`
        );
        onChange(null);
        return;
      }

      if (!isSupportedDocument(file)) {
        setHashError(
          "Unsupported file format. Upload a PDF, PNG, JPG, or WebP export document."
        );
        onChange(null);
        return;
      }

      const requestId = ++hashRequestRef.current;
      setHashingState(true);

      try {
        const digest = await sha256HexFromFile(file);
        if (hashRequestRef.current !== requestId) {
          return;
        }

        onChange({
          fileName: file.name,
          fileSizeBytes: file.size,
          fileMimeType: inferMimeType(file),
          sha256Hash: digest,
        });
      } catch {
        if (hashRequestRef.current !== requestId) {
          return;
        }
        setHashError(
          "Could not compute SHA-256 fingerprint in this browser. Ensure you are on HTTPS or localhost and try again."
        );
        onChange(null);
      } finally {
        if (hashRequestRef.current === requestId) {
          setHashingState(false);
        }
      }
    },
    [onChange, setHashingState]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isHashing) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isHashing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  };

  const handleTriggerPicker = () => {
    if (!disabled && !isHashing) {
      fileInputRef.current?.click();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleTriggerPicker();
    }
  };

  const handleCopyHash = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value.sha256Hash);
      setHashError(null);
      setCopiedHash(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedHash(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setHashError("Clipboard access was blocked. Copy the hash manually.");
    }
  };

  const handleRemove = () => {
    hashRequestRef.current += 1;
    setHashingState(false);
    setHashError(null);
    setCopiedHash(false);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    onChange(null);
  };

  const visibleError = hashError ?? error;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-foreground"
        >
          Export Document (PDF / Image){" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </label>
        <Badge variant="secondary" className="gap-1">
          <Lock className="size-3" />
          Local SHA-256 Only
        </Badge>
      </div>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={disabled || isHashing}
        onChange={handleFileInputChange}
      />

      {!value || isHashing ? (
        <div
          role="button"
          tabIndex={disabled || isHashing ? -1 : 0}
          aria-disabled={disabled || isHashing}
          aria-describedby={visibleError ? errorId : undefined}
          aria-label="Upload export document to compute local SHA-256 fingerprint"
          onClick={handleTriggerPicker}
          onKeyDown={handleKeyDown}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={[
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            isDragging
              ? "border-primary bg-primary/5"
              : visibleError
                ? "border-destructive/60 bg-destructive/5"
                : "border-border bg-muted/20 hover:border-primary/60 hover:bg-muted/40",
            disabled || isHashing ? "pointer-events-none opacity-60" : "",
          ].join(" ")}
        >
          {isHashing ? (
            <div role="status" aria-live="polite" className="flex flex-col items-center">
              <Loader2 className="size-8 animate-spin text-primary" />
              <p className="mt-3 text-sm font-medium text-foreground">
                Computing SHA-256 fingerprint locally...
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Hashing directly inside your browser via Web Crypto API.
              </p>
            </div>
          ) : (
            <>
              <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Upload className="size-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-foreground">
                Drag &amp; drop your export PDF here, or click to browse
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Supports PDF, PNG, JPG, WebP (up to 50 MB)
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText className="size-5" />
              </span>
              <div className="min-w-0">
                <p
                  className="truncate text-sm font-semibold text-foreground"
                  title={value.fileName}
                >
                  {value.fileName}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatFileSize(value.fileSizeBytes)} · {value.fileMimeType}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || isHashing}
                onClick={handleTriggerPicker}
              >
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove selected document"
                disabled={disabled || isHashing}
                onClick={handleRemove}
              >
                <Trash2 className="size-4 text-muted-foreground" />
              </Button>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Fingerprint className="size-3.5 text-primary" />
                SHA-256 Document Fingerprint
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleCopyHash}
                aria-label={`Copy SHA-256 hash ${formatShortHash(value.sha256Hash)}`}
              >
                {copiedHash ? (
                  <>
                    <Check className="size-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    Copy Hash
                  </>
                )}
              </Button>
            </div>
            <p className="mt-1.5 break-all font-mono text-xs text-foreground select-all">
              {value.sha256Hash}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" />
        <p>
          Your document stays on your device. Only the SHA-256 fingerprint is
          stored and anchored.
        </p>
      </div>

      {visibleError && (
        <div
          id={errorId}
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{visibleError}</span>
        </div>
      )}
    </div>
  );
}
