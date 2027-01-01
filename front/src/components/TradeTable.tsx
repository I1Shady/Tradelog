
"use client";
"use no memo";

import { useMemo, useState, type ReactNode } from "react";

import {
    type ColumnDef,
    type PaginationState,
    type Row,
    type RowPinningState,
    type SortingState,
    useTable,
} from "@tanstack/react-table";

import { toast } from "sonner";

import {
    Copy,
    ExternalLink,
    MoreHorizontal,
    ArrowDownUp,
    Pencil,
    Trash2,
    Plus,
    X,
    Check,
} from "lucide-react";

import type { ChecklistItem, Trade, TradeColumnSettings } from "../types/types";

import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";

import { Badge } from "@/components/reui/badge";

import {
    DataGrid,
    DataGridContainer,
    dataGridFeatures,
    type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid";

import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";

import {
    DataGridTable,
    DataGridTableRowPin,
} from "@/components/reui/data-grid/data-grid-table";

import { Button } from "@/components/ui/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
} from "@/components/ui/card";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
    validateTrades,
    type TradeValidationIssue,
} from "./trade-validation/trade-validation.utils";

import TradeValidationPanel from "./trade-validation/TradeValidationPanel";

import EditTradeDialog from "./trade-editor/EditTradeDialog";

type TradeFilter = "all" | "long" | "short" | "win" | "loss";

interface TradeTableProps {
    data: Trade[];
    checklistItems: ChecklistItem[];
    filter: TradeFilter;
    search: string;
    onUpdateTrade: (trade: Trade) => Promise<void>;
    onDeleteTrade: (trade: Trade) => Promise<void>;
    columnSettings: TradeColumnSettings;
    onSaveColumnSettings: (settings: TradeColumnSettings) => Promise<void>;
}

function formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined) return "—";

    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 4,
    }).format(value);
}

function formatDate(value: string): string {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

// Click-to-open text preview for long Mistakes and Notes values.
function TradeTextPreview({
    value,
    label,
    maxWidth,
}: {
    value: string | null | undefined;
    label: string;
    maxWidth: string;
}) {
    const [open, setOpen] = useState(false);
    const text = value?.trim();

    if (!text) {
        return <span className="text-slate-400 dark:text-slate-500">—</span>;
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                render={
                    <button
                        type="button"
                        className={`block ${maxWidth} truncate rounded-sm text-left text-slate-500 outline-none transition-colors hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-primary/50 dark:text-slate-400 dark:hover:text-slate-100`}
                        aria-label={`Show full ${label.toLowerCase()}`}
                    >
                        {text}
                    </button>
                }
            />
            <PopoverContent
                side="top"
                align="start"
                sideOffset={8}
                className="w-[min(340px,calc(100vw-2rem))] gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xl shadow-slate-950/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30"
            >
                <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {label}
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        Full text
                    </span>
                </div>
                <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">
                    {text}
                </div>
            </PopoverContent>
        </Popover>
    );
}

// Validation cell.
function ValidationCell({
    tradeId,
    field,
    issue,
    children,
}: {
    tradeId: Trade["id"];
    field: keyof Trade;
    issue?: TradeValidationIssue;
    children: ReactNode;
}) {
    const isError = issue?.severity === "error";

    return (
        <span
            id={`trade-cell-${tradeId}-${String(field)}`}
            title={issue?.message}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-sm transition-colors ${
                issue
                    ? isError
                        ? "border-b border-dashed border-red-500/70 text-red-500 dark:border-red-400"
                        : "border-b border-dashed border-amber-500/70 text-amber-500 dark:border-amber-400"
                    : ""
            }`}
        >
            {children}

            {issue && (
                <span
                    className={`size-1.5 shrink-0 rounded-full ${
                        isError ? "bg-red-500" : "bg-amber-500"
                    }`}
                />
            )}
        </span>
    );
}

// Row actions.
function ActionsCell({
    row,
    onEdit,
    onDelete,
}: {
    row: Row<DataGridFeatures, Trade>;
    onEdit: (trade: Trade) => void;
    onDelete: (trade: Trade) => void;
}) {
    const { copyToClipboard } = useCopyToClipboard();

    const isPinned = row.getIsPinned();
    const trade = row.original;

    const handleCopyId = () => {
        copyToClipboard(String(trade.id));

        toast.success("Trade ID copied", {
            description: String(trade.id),
        });
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        className="size-8 rounded-lg"
                        size="icon"
                        variant="ghost"
                    >
                        <MoreHorizontal className="size-4" />
                    </Button>
                }
            />

            <DropdownMenuContent side="bottom" align="end">
                <DropdownMenuItem
                    onClick={() => onEdit(trade)}
                >
                    <Pencil className="mr-2 size-4" />
                    Edit Trade
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    onClick={() => row.pin(isPinned ? false : "top")}
                >
                    {isPinned ? "Unpin row" : "Pin to top"}
                </DropdownMenuItem>

                <DropdownMenuItem onClick={handleCopyId}>
                    <Copy className="mr-2 size-4" />
                    Copy Trade ID
                </DropdownMenuItem>

                {trade.entryScreenshot && (
                    <DropdownMenuItem
                        onClick={() =>
                            window.open(
                                trade.entryScreenshot!,
                                "_blank",
                                "noopener,noreferrer"
                            )
                        }
                    >
                        <ExternalLink className="mr-2 size-4" />
                        Open Entry Screenshot
                    </DropdownMenuItem>
                )}

                {trade.exitScreenshot && (
                    <DropdownMenuItem
                        onClick={() =>
                            window.open(
                                trade.exitScreenshot!,
                                "_blank",
                                "noopener,noreferrer"
                            )
                        }
                    >
                        <ExternalLink className="mr-2 size-4" />
                        Open Exit Screenshot
                    </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    onClick={() => onDelete(trade)}
                    variant="destructive"
                >
                    <Trash2 className="mr-2 size-4" />
                    Delete Trade
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function InlineDialog({
    open, title, description, children, onClose,
}: {
    open: boolean; title: string; description?: string; children: ReactNode; onClose: () => void;
}) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
            <section role="dialog" aria-modal="true" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#1c2a40]">
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/10">
                    <div><h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>{description && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>}</div>
                    <button type="button" onClick={onClose} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Close dialog"><X className="size-4" /></button>
                </header>
                <div className="p-5">{children}</div>
            </section>
        </div>
    );
}

function TradeTable({
    data,
    checklistItems,
    filter,
    search,
    onUpdateTrade,
    onDeleteTrade,
    columnSettings,
    onSaveColumnSettings,
}: TradeTableProps) {
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    const [sorting, setSorting] = useState<SortingState>([
        { id: "date", desc: true },
    ]);

    const [rowPinning, setRowPinning] = useState<RowPinningState>({
        top: [],
        bottom: [],
    });

    const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [newColumnName, setNewColumnName] = useState("");
    const [addColumnOpen, setAddColumnOpen] = useState(false);
    const [cellEditor, setCellEditor] = useState<{ trade: Trade; columnId: string; label: string; value: string } | null>(null);
    const [pendingRemove, setPendingRemove] = useState<{ id: string; label: string } | null>(null);
    const [savingColumn, setSavingColumn] = useState(false);
    const [pendingDeleteTrade, setPendingDeleteTrade] = useState<Trade | null>(null);
    const [deletingTrade, setDeletingTrade] = useState(false);

    // Open edit dialog.
    const handleEditTrade = (trade: Trade) => {
        setEditingTrade(trade);
        setEditDialogOpen(true);
    };

    // Close edit dialog.
    const handleEditDialogChange = (open: boolean) => {
        setEditDialogOpen(open);

        if (!open) {
            setEditingTrade(null);
        }
    };

    // Filter trades.
    const filteredData = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();

        return data.filter((trade) => {
            const matchesSearch =
                !normalizedSearch ||
                trade.symbol.toLowerCase().includes(normalizedSearch) ||
                (trade.exchange ?? "")
                    .toLowerCase()
                    .includes(normalizedSearch);

            let matchesFilter = true;

            switch (filter) {
                case "long":
                    matchesFilter = trade.side === "LONG";
                    break;

                case "short":
                    matchesFilter = trade.side === "SHORT";
                    break;

                case "win":
                    matchesFilter = (trade.pnl ?? 0) > 0;
                    break;

                case "loss":
                    matchesFilter = (trade.pnl ?? 0) < 0;
                    break;
            }

            return matchesSearch && matchesFilter;
        });
    }, [data, filter, search]);

    // Validate all trades.
    const issues = useMemo(
        () => validateTrades(data),
        [data]
    );

    // Create lookup map.
    const issuesByCell = useMemo(() => {
        const map = new Map<string, TradeValidationIssue>();

        for (const issue of issues) {
            map.set(
                `${issue.tradeId}-${String(issue.field)}`,
                issue
            );
        }

        return map;
    }, [issues]);

    const getCellIssue = (
        trade: Trade,
        field: keyof Trade
    ) => {
        return issuesByCell.get(
            `${trade.id}-${String(field)}`
        );
    };

    // Scroll to problematic cell.
    const handleIssueClick = (
        issue: TradeValidationIssue
    ) => {
        const element = document.getElementById(
            `trade-cell-${issue.tradeId}-${String(issue.field)}`
        );

        element?.scrollIntoView({
            behavior: "smooth",
            block: "center",
            inline: "center",
        });
    };

    // Table columns.
    const columns = useMemo<ColumnDef<DataGridFeatures, Trade>[]>(
        () => [
            {
                id: "pin",
                header: "",
                cell: ({ row }) => (
                    <DataGridTableRowPin row={row} />
                ),
                size: 40,
                enableSorting: false,
                enableHiding: false,
                enableResizing: false,
            },
            {
                accessorKey: "date",
                id: "date",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Date" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="date"
                        issue={getCellIssue(row.original, "date")}
                    >
                        <span className="whitespace-nowrap font-medium text-slate-600 dark:text-slate-300">
                            {formatDate(row.original.date)}
                        </span>
                    </ValidationCell>
                ),
                size: 140,
                enableSorting: true,
            },
            {
                accessorKey: "symbol",
                id: "symbol",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Symbol" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="symbol"
                        issue={getCellIssue(row.original, "symbol")}
                    >
                        <span className="font-bold text-slate-900 dark:text-white">
                            {row.original.symbol || "—"}
                        </span>
                    </ValidationCell>
                ),
                minSize: 120,
                enableSorting: true,
            },
            {
                accessorKey: "exchange",
                id: "exchange",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Exchange" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="exchange"
                        issue={getCellIssue(row.original, "exchange")}
                    >
                        <span className="text-slate-500 dark:text-slate-400">
                            {row.original.exchange ?? "—"}
                        </span>
                    </ValidationCell>
                ),
                size: 120,
                enableSorting: true,
            },
            {
                accessorKey: "timeframe",
                id: "timeframe",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Timeframe" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="timeframe"
                        issue={getCellIssue(row.original, "timeframe")}
                    >
                        {row.original.timeframe ?? "—"}
                    </ValidationCell>
                ),
                size: 100,
                enableSorting: true,
            },
            {
                accessorKey: "side",
                id: "side",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Side" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="side"
                        issue={getCellIssue(row.original, "side")}
                    >
                        <Badge
                            variant={
                                row.original.side === "LONG"
                                    ? "success-outline"
                                    : "destructive-outline"
                            }
                            className="rounded-md px-2.5 font-bold"
                        >
                            {row.original.side || "—"}
                        </Badge>
                    </ValidationCell>
                ),
                size: 100,
                enableSorting: true,
            },
            {
                accessorKey: "entryPrice",
                id: "entryPrice",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Entry Price" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="entryPrice"
                        issue={getCellIssue(row.original, "entryPrice")}
                    >
                        <span className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                            {formatNumber(row.original.entryPrice)}
                        </span>
                    </ValidationCell>
                ),
                size: 130,
                enableSorting: true,
            },
            {
                accessorKey: "stopLoss",
                id: "stopLoss",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Stop Loss" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="stopLoss"
                        issue={getCellIssue(row.original, "stopLoss")}
                    >
                        <span className="tabular-nums text-red-500">
                            {formatNumber(row.original.stopLoss)}
                        </span>
                    </ValidationCell>
                ),
                size: 120,
                enableSorting: true,
            },
            {
                accessorKey: "takeProfit",
                id: "takeProfit",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Take Profit" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="takeProfit"
                        issue={getCellIssue(row.original, "takeProfit")}
                    >
                        <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatNumber(row.original.takeProfit)}
                        </span>
                    </ValidationCell>
                ),
                size: 130,
                enableSorting: true,
            },
            {
                accessorKey: "riskPercent",
                id: "riskPercent",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Risk %" column={column} />
                ),
                cell: ({ row }) => row.original.riskPercent !== null
                    ? `${formatNumber(row.original.riskPercent)}%`
                    : "—",
                size: 100,
                enableSorting: true,
            },
            {
                accessorKey: "leverage",
                id: "leverage",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Leverage" column={column} />
                ),
                cell: ({ row }) =>
                    row.original.leverage !== null
                        ? `${row.original.leverage}x`
                        : "—",
                size: 100,
                enableSorting: true,
            },
            {
                accessorKey: "orderType",
                id: "orderType",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Order Type" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="orderType"
                        issue={getCellIssue(row.original, "orderType")}
                    >
                        {row.original.orderType ?? "—"}
                    </ValidationCell>
                ),
                size: 120,
                enableSorting: true,
            },
            {
                accessorKey: "mentalState",
                id: "mentalState",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Mental State" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="mentalState"
                        issue={getCellIssue(row.original, "mentalState")}
                    >
                        {row.original.mentalState ?? "—"}
                    </ValidationCell>
                ),
                size: 140,
                enableSorting: true,
            },
            {
                accessorKey: "strategy",
                id: "strategy",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Strategy" column={column} />
                ),
                cell: ({ row }) => (
                    <ValidationCell
                        tradeId={row.original.id}
                        field="strategy"
                        issue={getCellIssue(row.original, "strategy")}
                    >
                        {row.original.strategy ?? "—"}
                    </ValidationCell>
                ),
                size: 140,
                enableSorting: true,
            },
            {
                accessorKey: "mistakes",
                id: "mistakes",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Mistakes" column={column} />
                ),
                cell: ({ row }) => (
                    <TradeTextPreview
                        value={row.original.mistakes}
                        label="Mistakes"
                        maxWidth="max-w-[180px]"
                    />
                ),
                size: 180,
                enableSorting: true,
            },
            {
                id: "checkItems",
                header: "Checklist",
                cell: ({ row }) => {
                    const checks = row.original.checkItems || {};
                    if (!checklistItems.length) return "—";

                    const totalWeight = checklistItems.reduce((sum, item) => sum + (item.weight ?? 10), 0);
                    const earnedWeight = checklistItems.reduce((sum, item) => sum + (checks[item.id] ? (item.weight ?? 10) : 0), 0);
                    const score = totalWeight ? Math.round((earnedWeight / totalWeight) * 100) : 0;
                    const completed = checklistItems.filter((item) => checks[item.id]).length;

                    return (
                        <Popover>
                            <PopoverTrigger render={
                                <button type="button" aria-label={`View entry checklist: ${score}% weighted score`}
                                    className={`inline-flex min-w-[82px] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors hover:shadow-sm ${score >= 80 ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400" : score >= 50 ? "border-amber-500/20 bg-amber-500/[0.06] text-amber-600 dark:text-amber-400" : "border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400"}`}>
                                    <span className="text-xs font-bold tabular-nums">{score}%</span>
                                    <span className="text-[10px] tabular-nums opacity-70">{completed}/{checklistItems.length}</span>
                                </button>
                            } />
                            <PopoverContent side="top" align="start" sideOffset={8} className="w-[min(320px,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-[#111c30]">
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Entry checklist</p>
                                        <p className="mt-0.5 text-[10px] text-slate-400">{completed} of {checklistItems.length} conditions passed</p>
                                    </div>
                                    <span className={`rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums ${score >= 80 ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : score >= 50 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"}`}>{score}%</span>
                                </div>
                                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                                    <div className={`h-full rounded-full ${score >= 80 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : "bg-slate-400"}`} style={{ width: `${score}%` }} />
                                </div>
                                <div className="space-y-2">
                                    {checklistItems.map((item) => {
                                        const passed = Boolean(checks[item.id]);
                                        return (
                                            <div key={item.id} className="flex items-center gap-2">
                                                <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ${passed ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/10 text-rose-500"}`}>
                                                    {passed ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                                                </span>
                                                <span className="min-w-0 flex-1 truncate text-xs text-slate-700 dark:text-slate-200">{item.label}</span>
                                                <span className="shrink-0 text-[10px] font-semibold tabular-nums text-slate-400">{item.weight ?? 10} pts</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </PopoverContent>
                        </Popover>
                    );
                },
                size: 110,
                enableSorting: false,
            },
            {
                accessorKey: "notes",
                id: "notes",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Notes" column={column} />
                ),
                cell: ({ row }) => (
                    <TradeTextPreview
                        value={row.original.notes}
                        label="Notes"
                        maxWidth="max-w-[200px]"
                    />
                ),
                size: 200,
                enableSorting: false,
            },
            {
                accessorKey: "pnl",
                id: "pnl",
                header: ({ column }) => (
                    <DataGridColumnHeader title="PnL" column={column} />
                ),
                cell: ({ row }) => {
                    const pnl = row.original.pnl;

                    return (
                        <ValidationCell
                            tradeId={row.original.id}
                            field="pnl"
                            issue={getCellIssue(row.original, "pnl")}
                        >
                            <span
                                className={`font-bold tabular-nums ${
                                    pnl === null
                                        ? "text-slate-500"
                                        : pnl > 0
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : pnl < 0
                                            ? "text-red-500 dark:text-red-400"
                                            : "text-slate-600 dark:text-slate-300"
                                }`}
                            >
                                {pnl !== null
                                    ? `${pnl > 0 ? "+" : ""}${formatNumber(pnl)}`
                                    : "—"}
                            </span>
                        </ValidationCell>
                    );
                },
                size: 120,
                enableSorting: true,
            },
            {
                accessorKey: "status",
                id: "status",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Status" column={column} />
                ),
                cell: ({ row }) =>
                    row.original.status === "open" ? (
                        <Badge variant="success-outline" className="rounded-md border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            Open
                        </Badge>
                    ) : (
                        <Badge variant="destructive-outline" className="rounded-md border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                            Closed
                        </Badge>
                    ),
                size: 100,
                enableSorting: true,
            },
            {
                accessorKey: "exitType",
                id: "exitType",
                header: ({ column }) => (
                    <DataGridColumnHeader title="Exit Type" column={column} />
                ),
                cell: ({ row }) => {
                    const exitType = row.original.exitType?.trim();

                    if (!exitType) return "—";

                    const normalized = exitType.toLowerCase().replace(/[ _-]+/g, "");
                    const isTakeProfit = ["tp", "takeprofit"].includes(normalized);
                    const isStopLoss = ["sl", "stoploss"].includes(normalized);
                    const isBreakEven = ["be", "breakeven"].includes(normalized);
                    const isManual = ["manual", "manualclose", "manualexit"].includes(normalized);

                    const colorClass = isTakeProfit
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : isStopLoss
                          ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          : isBreakEven
                            ? "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                            : isManual
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";

                    return (
                        <Badge variant="outline" className={`rounded-md font-semibold ${colorClass}`}>
                            {exitType.toUpperCase()}
                        </Badge>
                    );
                },
                size: 120,
                enableSorting: true,
            },
            {
                id: "actions",
                header: "",
                cell: ({ row }) => (
                    <ActionsCell
                        row={row}
                        onEdit={handleEditTrade}
                        onDelete={setPendingDeleteTrade}
                    />
                ),
                size: 60,
                enableSorting: false,
                enableHiding: false,
                enableResizing: false,
            },
        ],
        [issuesByCell]
    );

    const customColumns = useMemo<ColumnDef<DataGridFeatures, Trade>[]>(() =>
        columnSettings.custom.map((customColumn) => ({
            id: customColumn.id,
            header: customColumn.label,
            cell: ({ row }) => {
                const value = row.original.customFields?.[customColumn.id] ?? "";
                return (
                    <button
                        type="button"
                        className="min-w-20 max-w-48 truncate text-left text-sm text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
                        title="Click to edit this custom value"
                        onClick={() => setCellEditor({ trade: row.original, columnId: customColumn.id, label: customColumn.label, value })}
                    >
                        {value || <span className="text-slate-400">Add value…</span>}
                    </button>
                );
            },
            size: 150,
            enableSorting: false,
        })),
    [columnSettings.custom, onUpdateTrade]);

    const allColumnOptions = [
        { id: "date", label: "Date" }, { id: "symbol", label: "Symbol" },
        { id: "exchange", label: "Exchange" }, { id: "timeframe", label: "Timeframe" },
        { id: "side", label: "Side" }, { id: "entryPrice", label: "Entry Price" },
        { id: "stopLoss", label: "Stop Loss" }, { id: "takeProfit", label: "Take Profit" },
        { id: "riskPercent", label: "Risk %" }, { id: "leverage", label: "Leverage" },
        { id: "orderType", label: "Order Type" }, { id: "mentalState", label: "Mental State" },
        { id: "strategy", label: "Strategy" }, { id: "mistakes", label: "Mistakes" },
        { id: "checkItems", label: "Checklist" }, { id: "notes", label: "Notes" },
        { id: "pnl", label: "PnL" }, { id: "status", label: "Status" }, { id: "exitType", label: "Exit Type" },
    ];

    const visibleColumns = useMemo(() => {
        const hidden = new Set(columnSettings.hidden);
        return [...columns.filter((column) => !hidden.has(String(column.id ?? ""))), ...customColumns];
    }, [columns, customColumns, columnSettings.hidden]);

    const toggleColumn = async (id: string) => {
        const hidden = columnSettings.hidden.includes(id)
            ? columnSettings.hidden.filter((item) => item !== id)
            : [...columnSettings.hidden, id];
        await onSaveColumnSettings({ ...columnSettings, hidden });
    };

    const addCustomColumn = async () => {
        const label = newColumnName.trim();
        if (!label) { toast.error("Enter a column name."); return; }
        if (columnSettings.custom.length >= 30) { toast.error("You can add up to 30 custom columns."); return; }
        if (columnSettings.custom.some((item) => item.label.toLowerCase() === label.toLowerCase())) { toast.error("A column with this name already exists."); return; }
        setSavingColumn(true);
        try {
            const id = `custom_${Date.now().toString(36)}`;
            await onSaveColumnSettings({ ...columnSettings, custom: [...columnSettings.custom, { id, label: label.slice(0, 40) }] });
            setNewColumnName(""); setAddColumnOpen(false);
        } catch (error) { toast.error(error instanceof Error ? error.message : "Could not add column."); }
        finally { setSavingColumn(false); }
    };

    const removeCustomColumn = async () => {
        if (!pendingRemove) return;
        setSavingColumn(true);
        try {
            await onSaveColumnSettings({ ...columnSettings, custom: columnSettings.custom.filter((item) => item.id !== pendingRemove.id) });
            setPendingRemove(null);
        } catch (error) { toast.error(error instanceof Error ? error.message : "Could not remove column."); }
        finally { setSavingColumn(false); }
    };

    const saveCellValue = async () => {
        if (!cellEditor) return;
        setSavingColumn(true);
        try {
            await onUpdateTrade({ ...cellEditor.trade, customFields: { ...(cellEditor.trade.customFields || {}), [cellEditor.columnId]: cellEditor.value } });
            setCellEditor(null);
            toast.success("Cell value saved");
        } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save value."); }
        finally { setSavingColumn(false); }
    };

    const table = useTable({
        features: dataGridFeatures,
        columns: visibleColumns,
        data: filteredData,
        pageCount: Math.ceil(
            filteredData.length / pagination.pageSize
        ),
        getRowId: (row: Trade) => String(row.id),
        enableRowPinning: true,
        keepPinnedRows: true,
        state: {
            pagination,
            sorting,
            rowPinning,
        },
        onPaginationChange: setPagination,
        onSortingChange: setSorting,
        onRowPinningChange: setRowPinning,
    });

    return (
        <>
            <DataGrid
                table={table}
                recordCount={filteredData.length}
                tableLayout={{
                    rowsPinnable: true,
                    columnsResizable: true,
                }}
            >
                <Card className="trade-table-card group/trade-grid w-full gap-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 shadow-sm transition-colors dark:border-white/[0.08] dark:bg-[#1c2a40]">

                    <CardHeader className="flex flex-col items-start justify-between gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4 py-4 dark:border-white/[0.08] dark:bg-[#202f46] sm:flex-row sm:items-center sm:px-5">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-400/10 dark:text-blue-400">
                                <ArrowDownUp className="size-4" />
                            </div>

                            <div className="min-w-0">
                                <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                                    Trade History
                                </h3>

                                <p className="mt-1 text-[11px] text-slate-400">
                                    Your complete trading activity
                                </p>
                            </div>

                            {(rowPinning.top?.length ?? 0) > 0 && (
                                <Badge variant="primary-outline" size="sm">
                                    {rowPinning.top?.length} pinned
                                </Badge>
                            )}
                            <Popover>
                                <PopoverTrigger render={<Button variant="outline" size="sm" className="ml-2 rounded-lg text-xs">Customize Columns</Button>} />
                                <PopoverContent align="start" side="bottom" sideOffset={10} className="w-[min(390px,calc(100vw-1.5rem))] max-h-[min(72vh,620px)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl shadow-slate-950/15 dark:border-slate-700 dark:bg-[#111c30] dark:shadow-black/40">
                                    <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-700 dark:bg-[#17243a]">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Customize table</h3>
                                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{allColumnOptions.length - columnSettings.hidden.filter((id) => allColumnOptions.some((item) => item.id === id)).length + columnSettings.custom.length} columns visible</p>
                                            </div>
                                            <Button size="sm" className="h-8 shrink-0 rounded-lg px-3 text-xs" onClick={() => setAddColumnOpen(true)}><Plus className="mr-1.5 size-3.5" /> Add column</Button>
                                        </div>
                                        <div className="mt-3 flex items-center justify-between">
                                            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Default columns</span>
                                            <div className="flex gap-1">
                                                <button type="button" className="rounded-md px-2 py-1 text-[11px] font-medium text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-400/10" onClick={() => void onSaveColumnSettings({ ...columnSettings, hidden: [] })}>Show all</button>
                                                <button type="button" className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/5" onClick={() => void onSaveColumnSettings({ ...columnSettings, hidden: allColumnOptions.map((item) => item.id) })}>Hide all</button>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="max-h-[min(48vh,410px)] overflow-y-auto p-3">
                                        <div className="grid grid-cols-2 gap-2">
                                            {allColumnOptions.map((item) => {
                                                const checked = !columnSettings.hidden.includes(item.id);
                                                return (
                                                    <label key={item.id} className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${checked ? "border-blue-500/30 bg-blue-500/[0.07] text-slate-800 dark:border-blue-400/30 dark:bg-blue-400/[0.08] dark:text-slate-100" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:bg-white/[0.02] dark:text-slate-400 dark:hover:border-slate-600"}`}>
                                                        <input type="checkbox" checked={checked} onChange={() => void toggleColumn(item.id)} className="size-3.5 shrink-0 cursor-pointer rounded accent-blue-600" />
                                                        <span className="truncate">{item.label}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                        {columnSettings.custom.length > 0 && (
                                            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700">
                                                <div className="mb-2 flex items-center justify-between">
                                                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Your custom columns</span>
                                                    <span className="text-[10px] text-slate-400">{columnSettings.custom.length}/30</span>
                                                </div>
                                                <div className="space-y-1.5">
                                                    {columnSettings.custom.map((item) => (
                                                        <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-white/[0.03]">
                                                            <div className="flex min-w-0 items-center gap-2">
                                                                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-violet-500/10 text-[10px] font-bold text-violet-600 dark:text-violet-300">C</span>
                                                                <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                                                            </div>
                                                            <button type="button" aria-label={`Remove ${item.label}`} className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-500 transition hover:bg-rose-500/10" onClick={() => setPendingRemove({ id: item.id, label: item.label })}>Remove</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-700 dark:bg-[#17243a]">
                                        <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">Your layout is saved automatically to this account. Custom column values are edited directly in the table.</p>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>

                        {(rowPinning.top?.length ?? 0) > 0 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="shrink-0 rounded-lg text-xs text-slate-500 hover:text-red-500"
                                onClick={() =>
                                    setRowPinning({
                                        top: [],
                                        bottom: [],
                                    })
                                }
                            >
                                Unpin all
                            </Button>
                        )}
                    </CardHeader>

                    <CardContent className="min-w-0 p-0">
                        <TradeValidationPanel
                            issues={issues}
                            onIssueClick={handleIssueClick}
                        />

                        <div className="trade-table-scroll overflow-x-auto overscroll-x-contain">
                            <DataGridContainer>
                                <DataGridScrollArea>
                                    <DataGridTable />
                                </DataGridScrollArea>
                            </DataGridContainer>
                        </div>
                    </CardContent>

                    <CardFooter className="flex flex-col items-start justify-between gap-3 border-t border-slate-200/80 bg-slate-50/80 px-4 py-4 dark:border-white/[0.08] dark:bg-[#17243a] sm:flex-row sm:items-center sm:px-5">
                        <span className="text-[11px] font-medium text-slate-400">
                            Showing {filteredData.length} filtered records
                        </span>

                        <div className="w-full min-w-0 sm:w-auto">
                            <DataGridPagination />
                        </div>
                    </CardFooter>

                </Card>
            </DataGrid>

            <InlineDialog open={!!pendingDeleteTrade} title="Delete trade?" description={pendingDeleteTrade ? `Trade ${pendingDeleteTrade.symbol} (#${pendingDeleteTrade.id}) will be permanently deleted. This action cannot be undone.` : undefined} onClose={() => { if (!deletingTrade) setPendingDeleteTrade(null); }}>
                <div className="flex justify-end gap-2"><Button type="button" variant="outline" className="rounded-lg" disabled={deletingTrade} onClick={() => setPendingDeleteTrade(null)}>Cancel</Button><Button type="button" variant="destructive" className="rounded-lg" disabled={deletingTrade} onClick={async () => { if (!pendingDeleteTrade) return; setDeletingTrade(true); try { await onDeleteTrade(pendingDeleteTrade); toast.success("Trade deleted successfully"); setPendingDeleteTrade(null); } catch (error) { toast.error(error instanceof Error ? error.message : "Failed to delete trade"); } finally { setDeletingTrade(false); } }}>{deletingTrade ? "Deleting…" : "Delete trade"}</Button></div>
            </InlineDialog>
            <InlineDialog open={addColumnOpen} title="Add custom column" description="Create a field that belongs to your account. You can enter a different value for each trade." onClose={() => { if (!savingColumn) { setAddColumnOpen(false); setNewColumnName(""); } }}>
                <form onSubmit={(event) => { event.preventDefault(); void addCustomColumn(); }} className="space-y-4">
                    <div><label htmlFor="new-trade-column" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Column name</label><input id="new-trade-column" autoFocus maxLength={40} value={newColumnName} onChange={(event) => setNewColumnName(event.target.value)} placeholder="e.g. Setup Quality, Confidence, Test" className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#111c30] dark:text-white" /></div>
                    <div className="flex justify-end gap-2"><Button type="button" variant="outline" className="rounded-lg" disabled={savingColumn} onClick={() => { setAddColumnOpen(false); setNewColumnName(""); }}>Cancel</Button><Button type="submit" className="rounded-lg" disabled={savingColumn || !newColumnName.trim()}>{savingColumn ? "Creating…" : <><Plus className="mr-1.5 size-4" /> Create column</>}</Button></div>
                </form>
            </InlineDialog>
            <InlineDialog open={!!cellEditor} title={cellEditor ? `Edit ${cellEditor.label}` : "Edit value"} description="This value is saved only for this trade." onClose={() => { if (!savingColumn) setCellEditor(null); }}>
                {cellEditor && <div className="space-y-4"><div><label htmlFor="custom-cell-value" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Value</label><textarea id="custom-cell-value" autoFocus rows={4} value={cellEditor.value} onChange={(event) => setCellEditor({ ...cellEditor, value: event.target.value })} placeholder="Enter a value…" className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#111c30] dark:text-white" /></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" className="rounded-lg" disabled={savingColumn} onClick={() => setCellEditor(null)}>Cancel</Button><Button type="button" className="rounded-lg" disabled={savingColumn} onClick={() => void saveCellValue()}>{savingColumn ? "Saving…" : <><Check className="mr-1.5 size-4" /> Save value</>}</Button></div></div>}
            </InlineDialog>
            <InlineDialog open={!!pendingRemove} title="Remove custom column?" description={pendingRemove ? `“${pendingRemove.label}” will be removed from your table. Previously saved values remain stored in your trade records.` : undefined} onClose={() => { if (!savingColumn) setPendingRemove(null); }}>
                <div className="flex justify-end gap-2"><Button type="button" variant="outline" className="rounded-lg" disabled={savingColumn} onClick={() => setPendingRemove(null)}>Keep column</Button><Button type="button" variant="destructive" className="rounded-lg" disabled={savingColumn} onClick={() => void removeCustomColumn()}>{savingColumn ? "Removing…" : "Remove column"}</Button></div>
            </InlineDialog>

            {/* Edit dialog */}
            <EditTradeDialog
                trade={editingTrade}
                open={editDialogOpen}
                onOpenChange={handleEditDialogChange}
                onSave={onUpdateTrade}
                checklistItems={checklistItems}
            />
        </>
    );
}

export default TradeTable;
