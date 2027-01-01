import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateAccountBalance, updateUserSettings } from "@/lib/api";
import type { ChecklistItem } from "@/types/types";

interface UserSettingsDialogProps {
  open: boolean;
  initialBalance: number | null;
  checklistItems: ChecklistItem[];
  onClose: () => void;
  onAccountSaved: () => Promise<void>;
  onChecklistSaved: (items: ChecklistItem[]) => void;
}

const accountSizes = [1000, 2500, 3000, 5000, 10000, 20000, 25000, 50000, 100000, 200000];

export default function UserSettingsDialog({
  open,
  initialBalance,
  checklistItems,
  onClose,
  onAccountSaved,
  onChecklistSaved,
}: UserSettingsDialogProps) {
  const [balance, setBalance] = useState(String(initialBalance ?? ""));
  const [items, setItems] = useState<ChecklistItem[]>(checklistItems);
  const [newItem, setNewItem] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [accountError, setAccountError] = useState("");

  useEffect(() => {
    if (open) {
      setBalance(String(initialBalance ?? ""));
      setItems(checklistItems.map((item) => ({ ...item, weight: item.weight ?? 10 })));
      setAccountError("");
      setNewItem("");
    }
  }, [open, initialBalance, checklistItems]);

  if (!open) return null;

  const saveAccount = async () => {
    const amount = Number(balance);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000000000) {
      setAccountError("Enter an amount between 1 and 1,000,000,000.");
      return;
    }
    try {
      setSavingAccount(true);
      setAccountError("");
      await updateAccountBalance(amount);
      await onAccountSaved();
      toast.success("Account balance updated");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not update account.");
    } finally {
      setSavingAccount(false);
    }
  };

  const addItem = () => {
    const label = newItem.trim();
    if (!label) return;
    if (label.length > 80) {
      toast.error("Checklist item must be 80 characters or less.");
      return;
    }
    if (items.length >= 50) {
      toast.error("You can add up to 50 checklist items.");
      return;
    }
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "item";
    const id = `${base}-${Date.now().toString(36)}`;
    setItems((current) => [...current, { id, label, weight: 10 }]);
    setNewItem("");
  };

  const updateLabel = (id: string, label: string) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, label } : item));
  };

  const updateWeight = (id: string, weight: number) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, weight } : item));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const saveChecklist = async () => {
    try {
      setSavingChecklist(true);
      const result = await updateUserSettings(items);
      onChecklistSaved(result.checklistItems);
      setItems(result.checklistItems);
      toast.success("Your checklist has been saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save checklist.");
    } finally {
      setSavingChecklist(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !savingAccount && !savingChecklist) onClose();
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="settings-title" className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#1c2a40]">
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-5 dark:border-white/10">
          <div>
            <p className="text-[10px] font-bold tracking-[0.18em] text-blue-600 dark:text-blue-400">PERSONAL SETTINGS</p>
            <h2 id="settings-title" className="mt-1 text-xl font-bold text-slate-900 dark:text-white">Account & checklist</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Close settings"><X className="size-5" /></button>
        </header>

        <div className="space-y-8 overflow-y-auto p-6">
          <section>
            <div className="mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white">Trading account size</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Change your starting balance whenever your prop-firm account changes. Existing trades and their P&L stay untouched.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {accountSizes.map((amount) => (
                <button key={amount} type="button" onClick={() => setBalance(String(amount))}
                  className={Number(balance) === amount ? "rounded-xl border border-blue-600 bg-blue-50 px-2 py-2.5 text-xs font-bold text-blue-700 dark:bg-blue-400/10 dark:text-blue-300" : "rounded-xl border border-slate-200 px-2 py-2.5 text-xs font-semibold text-slate-600 hover:border-blue-300 dark:border-white/10 dark:text-slate-300"}>
                  ${amount.toLocaleString("en-US")}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="settings-account-balance" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Custom starting balance (USD)</label>
                <Input id="settings-account-balance" type="number" min="1" max="1000000000" value={balance} onChange={(event) => setBalance(event.target.value)} placeholder="Enter account size" />
              </div>
              <div className="flex items-end">
                <Button type="button" onClick={() => void saveAccount()} disabled={savingAccount} className="w-full rounded-xl bg-blue-600 text-white hover:bg-blue-700 sm:w-auto">
                  <Save className="mr-2 size-4" />{savingAccount ? "Saving..." : "Save balance"}
                </Button>
              </div>
            </div>
            {accountError && <p className="mt-2 text-xs text-red-500">{accountError}</p>}
          </section>

          <div className="border-t border-slate-200 dark:border-white/10" />

          <section>
            <div className="mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white">My entry checklist</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Set each condition's relative importance. Higher points have a bigger impact on your entry score.</p>
            </div>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={item.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 dark:border-white/10 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="w-6 shrink-0 text-center text-xs tabular-nums text-slate-400">{index + 1}</span>
                    <Input value={item.label} maxLength={80} onChange={(event) => updateLabel(item.id, event.target.value)} aria-label={`Checklist item ${index + 1}`} />
                  </div>
                  <div className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-white/10 dark:bg-slate-950/25 sm:w-[156px] sm:justify-between">
                    <div className="flex flex-col leading-none">
                      <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">Weight</span>
                      <span className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">1–100 pts</span>
                    </div>
                    <Input type="number" min="1" max="100" step="1" value={item.weight ?? 10} onChange={(event) => updateWeight(item.id, Math.min(100, Math.max(1, Number(event.target.value) || 1)))} className="h-9 w-[62px] rounded-lg border-slate-200 bg-white px-1 text-center text-sm font-bold tabular-nums shadow-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-white/10 dark:bg-white/[0.06]" aria-label={`Importance weight for ${item.label}`} />
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => moveItem(index, -1)} disabled={index === 0} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/10" aria-label="Move up"><ChevronUp className="size-4" /></button>
                    <button type="button" onClick={() => moveItem(index, 1)} disabled={index === items.length - 1} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/10" aria-label="Move down"><ChevronDown className="size-4" /></button>
                    <button type="button" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-400/10" aria-label="Remove item"><Trash2 className="size-4" /></button>
                  </div>
                </div>
              ))}
              {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-400 dark:border-white/15">Your checklist is empty. Add the conditions you personally check before entering a trade.</p>}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input value={newItem} maxLength={80} onChange={(event) => setNewItem(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addItem(); } }} placeholder="Add a checklist condition..." />
              <Button type="button" variant="outline" onClick={addItem} disabled={!newItem.trim() || items.length >= 50} className="rounded-xl"><Plus className="mr-2 size-4" />Add item</Button>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/[0.04]"><span className="text-slate-500 dark:text-slate-400">Total importance points</span><strong className="tabular-nums text-slate-800 dark:text-slate-100">{items.reduce((sum, item) => sum + (item.weight ?? 10), 0)}</strong></div>
            <div className="mt-4 flex justify-end">
              <Button type="button" onClick={() => void saveChecklist()} disabled={savingChecklist} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
                <Check className="mr-2 size-4" />{savingChecklist ? "Saving..." : "Save checklist"}
              </Button>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
