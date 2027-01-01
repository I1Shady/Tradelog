
import { useEffect, useState, type FormEvent } from "react";

import {
    X,
    Save,
    Loader2,
    AlertCircle,
    Check,
} from "lucide-react";

import { toast } from "sonner";

import type { ChecklistItem, Trade } from "@/types/types";

interface EditTradeDialogProps {
    trade: Trade | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (trade: Trade) => Promise<void>;
    checklistItems: ChecklistItem[];
}

const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#111c30] dark:text-white";

const textareaClass =
    "min-h-[90px] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#111c30] dark:text-white";

const labelClass =
    "mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300";

function dateInputValue(value: string): string {
    if (!value) return "";

    return value.slice(0, 10);
}

function numberValue(value: string): number | null {
    if (value.trim() === "") return null;

    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
}

function EditTradeDialog({
    trade,
    open,
    onOpenChange,
    onSave,
    checklistItems,
}: EditTradeDialogProps) {
    const [form, setForm] = useState<Trade | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (open && trade) {
            setForm({
                ...trade,
                checkItems: {
                    ...(trade.checkItems || {}),
                    ...Object.fromEntries(checklistItems.map((item) => [item.id, trade.checkItems?.[item.id] ?? false])),
                },
            });

            setSaveError(null);
        }
    }, [open, trade, checklistItems]);

    if (!open || !trade || !form) {
        return null;
    }

    function updateField<K extends keyof Trade>(
        field: K,
        value: Trade[K]
    ) {
        setForm((previous) =>
            previous
                ? {
                      ...previous,
                      [field]: value,
                  }
                : previous
        );
    }

    function updateNumberField(
        field:
            | "entryPrice"
            | "stopLoss"
            | "takeProfit"
            | "leverage"
            | "riskPercent"
            | "pnl",
        value: string
    ) {
        updateField(field, numberValue(value));
    }

    function updateTextField(
        field:
            | "symbol"
            | "exchange"
            | "timeframe"
            | "orderType"
            | "mentalState"
            | "strategy"
            | "mistakes"
            | "notes"
            | "entryScreenshot"
            | "exitScreenshot"
            | "exitType",
        value: string
    ) {
        updateField(field, value === "" ? null : value);
    }

    function updateChecklist(field: string, checked: boolean) {
        setForm((previous) => previous ? {
            ...previous,
            checkItems: { ...(previous.checkItems || {}), [field]: checked },
        } : previous);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!form || saving) return;

        if (!form.symbol.trim()) {
            setSaveError("Symbol is required.");
            return;
        }

        if (!form.date) {
            setSaveError("Trade date is required.");
            return;
        }

        if (
            form.entryPrice !== null &&
            !Number.isFinite(form.entryPrice)
        ) {
            setSaveError("Entry price must be a valid number.");
            return;
        }

        setSaving(true);
        setSaveError(null);

        try {
            const updatedTrade: Trade = {
                ...form,
                symbol: form.symbol.trim(),
                status: form.status,
            };

            await onSave(updatedTrade);

            toast.success("Trade updated successfully", {
                description: `${updatedTrade.symbol} has been saved.`,
            });

            onOpenChange(false);
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Failed to save trade.";

            setSaveError(message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) {
                    onOpenChange(false);
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-trade-title"
                className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#1c2a40]"
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10 sm:px-6">
                    <div>
                        <h2
                            id="edit-trade-title"
                            className="text-base font-bold text-slate-900 dark:text-white"
                        >
                            Edit Trade
                        </h2>

                        <p className="mt-1 text-xs text-slate-400">
                            Update trade #{trade.id} information
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => onOpenChange(false)}
                        className="flex size-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                {/* Form */}
                <form
                    onSubmit={handleSubmit}
                    className="min-h-0 flex-1 overflow-y-auto"
                >
                    <div className="space-y-7 p-5 sm:p-6">

                        {/* Basic Information */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Basic Information
                            </h3>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Date</label>
                                    <input
                                        type="date"
                                        required
                                        className={inputClass}
                                        value={dateInputValue(form.date)}
                                        onChange={(e) =>
                                            updateField("date", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Symbol</label>
                                    <input
                                        required
                                        className={inputClass}
                                        value={form.symbol}
                                        onChange={(e) =>
                                            updateField("symbol", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Status</label>
                                    <select
                                        className={`${inputClass} ${form.status === "closed"
                                            ? "!border-rose-500/60 !text-rose-600 focus:!border-rose-500 focus:!ring-rose-500/10 dark:!text-rose-400"
                                            : "!border-emerald-500/60 !text-emerald-600 focus:!border-emerald-500 focus:!ring-emerald-500/10 dark:!text-emerald-400"
                                        }`}
                                        value={form.status}
                                        onChange={(e) =>
                                            updateField("status", e.target.value as Trade["status"])
                                        }
                                    >
                                        <option className="text-emerald-600 dark:text-emerald-400" value="open">Open</option>
                                        <option className="text-rose-600 dark:text-rose-400" value="closed">Closed</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelClass}>Exchange</label>
                                    <input
                                        className={inputClass}
                                        value={form.exchange ?? ""}
                                        onChange={(e) =>
                                            updateTextField("exchange", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Timeframe</label>
                                    <input
                                        className={inputClass}
                                        placeholder="e.g. 1H, 4H, 1D"
                                        value={form.timeframe ?? ""}
                                        onChange={(e) =>
                                            updateTextField("timeframe", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Side</label>
                                    <select
                                        className={inputClass}
                                        value={form.side}
                                        onChange={(e) =>
                                            updateField(
                                                "side",
                                                e.target.value as Trade["side"]
                                            )
                                        }
                                    >
                                        <option value="LONG">LONG</option>
                                        <option value="SHORT">SHORT</option>
                                    </select>
                                </div>

                                <div>
                                    <label className={labelClass}>Order Type</label>
                                    <input
                                        className={inputClass}
                                        value={form.orderType ?? ""}
                                        onChange={(e) =>
                                            updateTextField("orderType", e.target.value)
                                        }
                                    />
                                </div>
                            </div>
                        </section>

                        {/* Prices */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Prices & Position
                            </h3>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {([
                                    ["entryPrice", "Entry Price"],
                                    ["stopLoss", "Stop Loss"],
                                    ["takeProfit", "Take Profit"],
                                    ["leverage", "Leverage"],
                                    ["riskPercent", "Risk % (of equity)"],
                                ] as const).map(([field, label]) => (
                                    <div key={field}>
                                        <label className={labelClass}>
                                            {label}
                                        </label>

                                        <input
                                            type="number"
                                            step="any"
                                            className={inputClass}
                                            value={form[field] ?? ""}
                                            onChange={(e) =>
                                                updateNumberField(field, e.target.value)
                                            }
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Results */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Trade Results
                            </h3>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>PnL</label>
                                    <input
                                        type="number"
                                        step="any"
                                        className={inputClass}
                                        placeholder="Optional"
                                        value={form.pnl ?? ""}
                                        onChange={(e) =>
                                            updateNumberField("pnl", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Exit Type</label>
                                    <input
                                        className={inputClass}
                                        placeholder="e.g. TP, SL, Manual"
                                        value={form.exitType ?? ""}
                                        onChange={(e) =>
                                            updateTextField("exitType", e.target.value)
                                        }
                                    />
                                </div>
                            </div>

                            <p className="mt-2 text-[11px] text-slate-400">
                                Status can be changed independently of PnL.
                            </p>
                        </section>

                        {/* Psychology */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Strategy & Psychology
                            </h3>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Mental State</label>
                                    <input
                                        className={inputClass}
                                        value={form.mentalState ?? ""}
                                        onChange={(e) =>
                                            updateTextField("mentalState", e.target.value)
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Strategy</label>
                                    <input
                                        className={inputClass}
                                        value={form.strategy ?? ""}
                                        onChange={(e) =>
                                            updateTextField("strategy", e.target.value)
                                        }
                                    />
                                </div>
                            </div>

                            <div className="mt-4">
                                <label className={labelClass}>Mistakes</label>
                                <textarea
                                    className={textareaClass}
                                    value={form.mistakes ?? ""}
                                    onChange={(e) =>
                                        updateTextField("mistakes", e.target.value)
                                    }
                                />
                            </div>
                        </section>

                        {/* Checklist */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Checklist
                            </h3>

                            {checklistItems.length > 0 ? (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {checklistItems.map((item) => {
                                        const checked = form.checkItems?.[item.id] ?? false;
                                        return (
                                            <button key={item.id} type="button" aria-pressed={checked}
                                                onClick={() => updateChecklist(item.id, !checked)}
                                                className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-all ${checked ? "border-emerald-500/30 bg-emerald-500/[0.06] dark:border-emerald-400/30 dark:bg-emerald-400/[0.07]" : "border-slate-200 bg-slate-50 hover:border-rose-300 dark:border-white/10 dark:bg-[#111c30] dark:hover:border-rose-400/30"}`}>
                                                <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${checked ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/10 text-rose-500"}`}>
                                                    {checked ? <Check className="size-4" /> : <X className="size-4" />}
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                                                    <span className="mt-0.5 block text-[10px] text-slate-400">{(item.weight ?? 10) <= 5 ? "Low priority" : (item.weight ?? 10) >= 15 ? "High priority" : "Normal priority"}</span>
                                                </span>
                                                <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${checked ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/10 text-rose-500"}`}>{checked ? "PASS" : "MISS"}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-400 dark:border-white/15">
                                    Your checklist is empty. Add your entry conditions in Account & Checklist settings.
                                </p>
                            )}
                        </section>

                        {/* Screenshots */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Screenshots
                            </h3>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>
                                        Entry Screenshot URL
                                    </label>
                                    <input
                                        type="url"
                                        className={inputClass}
                                        value={form.entryScreenshot ?? ""}
                                        onChange={(e) =>
                                            updateTextField(
                                                "entryScreenshot",
                                                e.target.value
                                            )
                                        }
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>
                                        Exit Screenshot URL
                                    </label>
                                    <input
                                        type="url"
                                        className={inputClass}
                                        value={form.exitScreenshot ?? ""}
                                        onChange={(e) =>
                                            updateTextField(
                                                "exitScreenshot",
                                                e.target.value
                                            )
                                        }
                                    />
                                </div>
                            </div>
                        </section>

                        {/* Notes */}
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-slate-800 dark:text-white">
                                Notes
                            </h3>

                            <textarea
                                className={textareaClass}
                                value={form.notes ?? ""}
                                onChange={(e) =>
                                    updateTextField("notes", e.target.value)
                                }
                                placeholder="Write your trade notes..."
                            />
                        </section>

                        {saveError && (
                            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-400">
                                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                                <span>{saveError}</span>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4 dark:border-white/10 dark:bg-[#1c2a40] sm:px-6">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => onOpenChange(false)}
                            className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={saving}
                            className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {saving ? (
                                <Loader2 className="size-4 animate-spin" />
                            ) : (
                                <Save className="size-4" />
                            )}

                            {saving ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default EditTradeDialog;
