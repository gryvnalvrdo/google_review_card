"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { InstagramIcon } from "./BrandIcons";
import type { CardRecord } from "../../../lib/types";
import { formatRupiah } from "../../../lib/format";
import {
  extractInstagramUsername,
  formatInstagramUrl,
  isInstagramPostOrReelUrl,
  isInstagramUrl,
  parseGoogleMapsOrPlaceId,
} from "../../../lib/redirect";
import { PriceStepperInput } from "./PriceStepperInput";

interface CardFormProps {
  initialCard?: CardRecord | null;
  initialCode?: string;
  stockCodes?: string[];
  existingCards?: CardRecord[];
  onSaved: (savedCode: string, isEdit: boolean) => Promise<void> | void;
  onStockChanged?: () => Promise<void> | void;
  onCancel?: () => void;
  onOpenScanner?: () => void;
  onCloseAfterSave?: () => void;
}

export default function CardForm({
  initialCard,
  initialCode = "",
  stockCodes = [],
  existingCards = [],
  onSaved,
  onStockChanged,
  onCancel,
  onOpenScanner,
  onCloseAfterSave,
}: CardFormProps) {
  const isEditing = Boolean(initialCard);

  const [code, setCode] = useState("");
  const [storeName, setStoreName] = useState("");
  const [targetType, setTargetType] = useState<"google" | "instagram">("google");
  const [googleInput, setGoogleInput] = useState("");
  const [resolvedGoogleUrl, setResolvedGoogleUrl] = useState("");
  const [resolvedPlaceId, setResolvedPlaceId] = useState("");
  const [googleInputError, setGoogleInputError] = useState<string | null>(null);
  const [instagramUsername, setInstagramUsername] = useState("");
  const [price, setPrice] = useState<number>(50000);
  const [cost, setCost] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savedCardUrl, setSavedCardUrl] = useState<string | null>(null);
  const [copiedNfc, setCopiedNfc] = useState(false);
  const [showStockPicker, setShowStockPicker] = useState(false);
  const [deletingStockCode, setDeletingStockCode] = useState<string | null>(null);
  const [confirmDeleteStockCode, setConfirmDeleteStockCode] = useState<string | null>(null);
  const [confirmClearStock, setConfirmClearStock] = useState(false);
  const [clearingStock, setClearingStock] = useState(false);

  async function handleRemoveStockCode(sc: string) {
    setError(null);
    setDeletingStockCode(sc);
    try {
      const res = await fetch(`/api/admin/stock?code=${encodeURIComponent(sc)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error ?? `Gagal menghapus kode cetak ${sc}.`);
        return;
      }
      if (code.toLowerCase() === sc.toLowerCase()) setCode("");
      setConfirmDeleteStockCode(null);
      if (onStockChanged) await onStockChanged();
    } catch {
      setError("Gagal terhubung ke server saat menghapus kode cetak.");
    } finally {
      setDeletingStockCode(null);
    }
  }

  async function handleClearAllStock() {
    setError(null);
    setClearingStock(true);
    try {
      const res = await fetch("/api/admin/stock?all=1", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error ?? "Gagal mengosongkan daftar kode cetak.");
        return;
      }
      setConfirmClearStock(false);
      setConfirmDeleteStockCode(null);
      setShowStockPicker(false);
      if (onStockChanged) await onStockChanged();
    } catch {
      setError("Gagal terhubung ke server saat menghapus daftar kode cetak.");
    } finally {
      setClearingStock(false);
    }
  }

  useEffect(() => {
    setError(null);
    setMessage(null);
    setSavedCardUrl(null);
    setCopiedNfc(false);
    setGoogleInputError(null);
    setConfirmDeleteStockCode(null);

    if (initialCard) {
      setCode(initialCard.code);
      setStoreName(initialCard.storeName);
      setPrice(initialCard.price ?? 50000);
      setCost(initialCard.cost ?? 0);

      const rawUrl = initialCard.googleReviewUrl || "";
      if (isInstagramUrl(rawUrl)) {
        setTargetType("instagram");
        const extracted = extractInstagramUsername(rawUrl);
        setInstagramUsername(extracted || rawUrl);
        setGoogleInput("");
        setResolvedGoogleUrl("");
        setResolvedPlaceId("");
      } else {
        setTargetType("google");
        setInstagramUsername("");
        const parsed = parseGoogleMapsOrPlaceId(rawUrl);
        if (parsed.kind === "placeid" && parsed.placeId) {
          setGoogleInput(parsed.placeId);
          setResolvedPlaceId(parsed.placeId);
          setResolvedGoogleUrl(parsed.reviewUrl);
        } else {
          setGoogleInput(rawUrl);
          setResolvedPlaceId("");
          setResolvedGoogleUrl(rawUrl);
        }
      }
    } else {
      setCode(initialCode);
      setStoreName("");
      setTargetType("google");
      setGoogleInput("");
      setResolvedGoogleUrl("");
      setResolvedPlaceId("");
      setInstagramUsername("");
      setPrice(50000);
      setCost(0);
    }
  }, [initialCard, initialCode]);

  function handleGoogleInputChange(val: string) {
    setGoogleInput(val);
    const parsed = parseGoogleMapsOrPlaceId(val);
    if (parsed.kind === "placeid") {
      setResolvedPlaceId(parsed.placeId || "");
      setResolvedGoogleUrl(parsed.reviewUrl);
      setGoogleInputError(null);
      if (!storeName.trim() && parsed.suggestedStoreName) {
        setStoreName(parsed.suggestedStoreName);
      }
    } else if (parsed.kind === "url") {
      setResolvedPlaceId("");
      setResolvedGoogleUrl(parsed.reviewUrl);
      setGoogleInputError(null);
      if (!storeName.trim() && parsed.suggestedStoreName) {
        setStoreName(parsed.suggestedStoreName);
      }
    } else if (parsed.kind === "invalid") {
      setResolvedPlaceId("");
      setResolvedGoogleUrl("");
      setGoogleInputError(parsed.error || "Format Place ID atau link Google Maps tidak valid.");
    } else {
      setResolvedPlaceId("");
      setResolvedGoogleUrl("");
      setGoogleInputError(null);
    }
  }

  const formattedIgUrl = formatInstagramUrl(instagramUsername);
  const extractedIgUser = extractInstagramUsername(instagramUsername);
  const isIgDirectContent = isInstagramPostOrReelUrl(formattedIgUrl);
  const isIgInputInvalid = Boolean(instagramUsername.trim() && !formattedIgUrl);

  const matchedExistingCard = useMemo(() => {
    if (isEditing) return null;
    const normalized = code.trim().toLowerCase();
    if (!normalized) return null;
    return existingCards.find((c) => c.code.toLowerCase() === normalized) || null;
  }, [isEditing, code, existingCards]);

  const currentTargetUrl =
    targetType === "instagram" ? formattedIgUrl : resolvedGoogleUrl;

  const isTargetChanged = Boolean(
    isEditing &&
      initialCard &&
      currentTargetUrl &&
      initialCard.googleReviewUrl.trim() !== currentTargetUrl.trim()
  );

  const isStoreNameChanged = Boolean(
    isEditing &&
      initialCard &&
      initialCard.storeName.trim().toLowerCase() !== storeName.trim().toLowerCase()
  );

  const netProfit = price - cost;
  const oldTaps = initialCard?.tapCount ?? 0;

  const mapsSearchUrl = storeName.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(storeName.trim())}`
    : "https://www.google.com/maps";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (matchedExistingCard) {
      setError(
        `Kode "${matchedExistingCard.code}" sudah terhubung ke toko "${matchedExistingCard.storeName}". Buka menu Daftar Kartu untuk mengeditnya.`
      );
      return;
    }

    let finalUrl = "";
    if (targetType === "instagram") {
      finalUrl = formattedIgUrl;
      if (!finalUrl) {
        setError("Masukkan username atau tautan profil/konten Instagram yang valid.");
        return;
      }
    } else {
      const parsed = parseGoogleMapsOrPlaceId(googleInput);
      if (parsed.kind === "empty") {
        setError("Google Place ID atau tautan Google Maps wajib diisi.");
        return;
      }
      if (parsed.kind === "invalid") {
        setError(parsed.error || "Format Place ID atau link Google Maps tidak valid.");
        return;
      }
      finalUrl = parsed.reviewUrl;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/admin/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: isEditing ? "edit" : "create",
          code: code.trim(),
          storeName: storeName.trim(),
          googleReviewUrl: finalUrl,
          price,
          cost,
          resetTaps: isTargetChanged,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.error ?? "Gagal menyimpan data kartu.");
        return;
      }

      const savedCode = typeof data?.code === "string" && data.code ? data.code : code.trim();
      const cardUrl = `${window.location.origin}/c/${savedCode}`;
      setSavedCardUrl(cardUrl);
      const resetNote = isTargetChanged ? " (Riwayat tap di-reset ke 0)" : "";
      setMessage(
        `"${storeName.trim()}" berhasil ${isEditing ? "diperbarui" : "dihubungkan"}${resetNote}.`
      );
      window.dispatchEvent(new Event("stock-updated"));
      await onSaved(savedCode, isEditing);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-subtle" htmlFor="card-code">
            Kode Kartu (NFC / QR)
          </label>
          {!isEditing && (
            <div className="flex items-center gap-1.5">
              {stockCodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowStockPicker((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-hairline bg-elevated px-2.5 text-[11px] font-medium text-subtle transition-colors hover:border-white/20 hover:text-ink"
                >
                  <Package className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span>Kode Cetak ({stockCodes.length})</span>
                </button>
              )}
              {onOpenScanner && (
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 text-[11px] font-medium text-indigo-300 transition-colors hover:bg-indigo-500/20"
                >
                  <Camera className="h-3 w-3" aria-hidden="true" />
                  <span>Scan QR</span>
                </button>
              )}
            </div>
          )}
        </div>

        <input
          id="card-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="cth: a8f3k2"
          maxLength={20}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          readOnly={isEditing}
          className={`min-h-[44px] w-full rounded-xl border border-hairline bg-elevated/70 px-3.5 py-2.5 font-mono text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20 ${
            isEditing ? "cursor-not-allowed opacity-60" : ""
          }`}
        />

        {matchedExistingCard && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              Kode <strong className="font-mono text-amber-100">{matchedExistingCard.code}</strong> sudah
              aktif untuk toko &ldquo;{matchedExistingCard.storeName}&rdquo;. Edit melalui Daftar Kartu agar tidak
              menimpa kartu lain.
            </span>
          </div>
        )}

        {!isEditing && showStockPicker && stockCodes.length > 0 && (
          <div className="mt-2 rounded-xl border border-strong bg-canvas p-3 shadow-card">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-subtle">
              <span>Pilih kode cetak siap pakai:</span>
              <div className="flex items-center gap-2">
                {confirmClearStock ? (
                  <>
                    <button
                      type="button"
                      disabled={clearingStock}
                      onClick={handleClearAllStock}
                      className="min-h-[32px] rounded border border-rose-500/40 bg-rose-500/15 px-2 font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      {clearingStock ? "Menghapus..." : "Ya, Hapus Semua"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearStock(false)}
                      className="min-h-[32px] px-1.5 text-muted hover:text-ink"
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearStock(true)}
                    className="inline-flex min-h-[32px] items-center gap-1 px-1.5 text-rose-300/90 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Hapus Semua</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearStock(false);
                    setConfirmDeleteStockCode(null);
                    setShowStockPicker(false);
                  }}
                  className="min-h-[32px] px-1.5 text-muted hover:text-ink"
                >
                  Tutup
                </button>
              </div>
            </div>
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
              {stockCodes.map((sc) => {
                const isConfirming = confirmDeleteStockCode === sc;
                return (
                  <div
                    key={sc}
                    className={`inline-flex min-h-[36px] items-center overflow-hidden rounded-md border font-mono text-xs transition-colors ${
                      code === sc
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                        : "border-hairline bg-surface text-subtle"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCode(sc);
                        setShowStockPicker(false);
                      }}
                      className="min-h-[36px] px-2.5 py-1 hover:text-ink"
                    >
                      {sc}
                    </button>
                    {isConfirming ? (
                      <div className="flex items-center border-l border-rose-500/30 bg-rose-500/15">
                        <button
                          type="button"
                          disabled={deletingStockCode === sc}
                          onClick={() => handleRemoveStockCode(sc)}
                          aria-label={`Konfirmasi hapus kode ${sc}`}
                          className="min-h-[36px] px-2 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStockCode(null)}
                          aria-label={`Batal hapus kode ${sc}`}
                          className="min-h-[36px] border-l border-rose-500/25 px-2 text-[11px] text-subtle hover:text-ink"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={deletingStockCode === sc}
                        onClick={() => setConfirmDeleteStockCode(sc)}
                        title={`Hapus kode ${sc}`}
                        aria-label={`Hapus kode ${sc}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center border-l border-hairline text-muted transition-colors hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div>
        <label
          className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-subtle"
          htmlFor="store-name"
        >
          Nama Toko / Resto
        </label>
        <input
          id="store-name"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          placeholder="cth: Cafe Kopi Senja"
          maxLength={100}
          required
          className="min-h-[44px] w-full rounded-xl border border-hairline bg-elevated/70 px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-subtle">
          Tipe Tujuan Kartu
        </span>
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-canvas/80 p-1.5">
          <button
            type="button"
            onClick={() => setTargetType("google")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
              targetType === "google"
                ? "bg-elevated text-ink shadow-card ring-1 ring-white/10"
                : "text-subtle hover:text-ink"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${targetType === "google" ? "text-amber-400" : "text-muted"}`}
              aria-hidden="true"
            />
            <span>Google Review</span>
          </button>

          <button
            type="button"
            onClick={() => setTargetType("instagram")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
              targetType === "instagram"
                ? "bg-elevated text-ink shadow-card ring-1 ring-white/10"
                : "text-subtle hover:text-ink"
            }`}
          >
            <InstagramIcon
              className={`h-3.5 w-3.5 ${
                targetType === "instagram" ? "text-rose-400" : "text-muted"
              }`}
            />
            <span>Instagram</span>
          </button>
        </div>
      </div>

      {targetType === "google" ? (
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label
              className="text-[11px] font-semibold uppercase tracking-wider text-subtle"
              htmlFor="google-target"
            >
              Place ID / Link Google Maps
            </label>
            <div className="flex items-center gap-3 text-[11px]">
              <a
                href={mapsSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-subtle hover:text-ink"
              >
                <MapPin className="h-3 w-3" aria-hidden="true" />
                <span>Cari di Maps</span>
              </a>
              <a
                href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-300 hover:text-indigo-200"
              >
                <span>Place ID Finder</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <input
            id="google-target"
            value={googleInput}
            onChange={(e) => handleGoogleInputChange(e.target.value)}
            placeholder="Tempel Place ID (ChIJ...) atau tautan Google Maps"
            maxLength={2000}
            required={targetType === "google"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="min-h-[44px] w-full rounded-xl border border-hairline bg-elevated/70 px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
          />

          {googleInputError && (
            <p className="mt-1.5 text-xs text-rose-300">{googleInputError}</p>
          )}

          {resolvedGoogleUrl && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{resolvedPlaceId ? "Place ID terdeteksi" : "Link Google valid"}</span>
              </span>
              {resolvedPlaceId && (
                <span className="max-w-[150px] truncate rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                  {resolvedPlaceId}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              className="text-[11px] font-semibold uppercase tracking-wider text-subtle"
              htmlFor="ig-username"
            >
              Username / Link Instagram
            </label>
            {formattedIgUrl && (
              <a
                href={formattedIgUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-300 hover:text-rose-200"
              >
                <span>{isIgDirectContent ? "Buka Tautan" : "Buka Profil"}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <input
            id="ig-username"
            value={instagramUsername}
            onChange={(e) => setInstagramUsername(e.target.value.trim())}
            placeholder="cth: @kopisenja atau https://instagram.com/..."
            maxLength={500}
            required={targetType === "instagram"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="min-h-[44px] w-full rounded-xl border border-hairline bg-elevated/70 px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
          />

          {isIgInputInvalid && (
            <p className="mt-1.5 text-xs text-rose-300">
              Masukkan username atau tautan Instagram resmi yang lengkap.
            </p>
          )}

          {formattedIgUrl && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-200">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
                <span>Target Instagram siap</span>
              </span>
              <span className="truncate font-mono text-[11px] font-semibold text-rose-300">
                {extractedIgUser ? `@${extractedIgUser}` : "Tautan konten"}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-subtle"
            htmlFor="price"
          >
            Harga Jual
          </label>
          <PriceStepperInput id="price" value={price} onChange={setPrice} step={5000} min={0} />
        </div>
        <div>
          <label
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-subtle"
            htmlFor="cost"
          >
            Modal Awal (HPP)
          </label>
          <PriceStepperInput
            id="cost"
            value={cost}
            onChange={setCost}
            placeholder="0"
            step={5000}
            min={0}
            required={false}
          />
        </div>
      </div>

      <div
        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
          netProfit >= 0
            ? "border-emerald-500/20 bg-emerald-500/[0.07]"
            : "border-rose-500/25 bg-rose-500/[0.08]"
        }`}
      >
        <span className="text-subtle">Untung bersih / kartu</span>
        <span
          className={`font-semibold tabular-nums ${
            netProfit >= 0 ? "text-emerald-300" : "text-rose-300"
          }`}
        >
          {formatRupiah(netProfit)}
        </span>
      </div>

      {isTargetChanged && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
          <div className="mb-1 flex items-center justify-between gap-2 font-semibold text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lokasi Baru: Reset Tap</span>
            </span>
            <span className="tabular-nums text-[11px]">
              {oldTaps} tap menjadi 0 tap
            </span>
          </div>
          <p className="leading-relaxed text-amber-100/80">
            Tujuan kartu berubah. Riwayat {oldTaps} tap sebelumnya akan otomatis di-reset ke 0 saat disimpan.
          </p>
        </div>
      )}

      {!isTargetChanged && isStoreNameChanged && (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          Nama toko diperbarui. Seluruh riwayat {oldTaps} tap tetap dipertahankan.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {savedCardUrl ? (
        <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3.5">
          <div className="text-xs font-semibold text-emerald-300">URL untuk Chip NFC (NFC Tools)</div>
          <div className="select-all break-all rounded-lg border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink">
            {savedCardUrl}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  .writeText(savedCardUrl)
                  .then(() => {
                    setCopiedNfc(true);
                    setTimeout(() => setCopiedNfc(false), 2500);
                  })
                  .catch(() => setError("Gagal menyalin URL ke clipboard."));
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              {copiedNfc ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{copiedNfc ? "Tersalin" : "Salin URL"}</span>
            </button>

            <a
              href={`${savedCardUrl}?preview=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-hairline bg-elevated px-3 text-xs font-medium text-ink transition-colors hover:border-white/20"
              title="Tes redirect tanpa menambah statistik tap"
            >
              <ExternalLink className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>Tes Redirect</span>
            </a>
          </div>
          {onCloseAfterSave && (
            <button
              type="button"
              onClick={onCloseAfterSave}
              className="min-h-[44px] w-full rounded-lg border border-hairline py-2 text-xs font-medium text-subtle transition-colors hover:text-ink"
            >
              Selesai
            </button>
          )}
        </div>
      ) : (
        <div className="flex gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] flex-1 rounded-xl border border-hairline bg-elevated px-4 text-xs font-medium text-subtle transition-colors hover:border-strong hover:text-ink"
            >
              Batal
            </button>
          )}
          <button
            type="submit"
            disabled={loading || Boolean(matchedExistingCard)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-card transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{loading ? "Menyimpan..." : isEditing ? "Simpan Perubahan" : "Simpan & Hubungkan"}</span>
            {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </form>
  );
}
