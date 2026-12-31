import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { removeSubscription, saveSubscription } from "@/app/actions";
import {
  currencies,
  cycles,
  decisions,
  statuses,
  subscriptionSchema,
  type Subscription,
} from "@/lib/model";
import type { Workspace } from "@/server/subscriptions";
import { formatDate, money } from "@/lib/format";
import { Badge, Select, VendorLogo } from "./common";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

export type EditorState =
  { mode: "create"; item?: undefined } | { mode: "view" | "edit" | "delete"; item: Subscription };
type Props = { state: EditorState; change: (state: EditorState | null) => void; data: Workspace };

export function SubscriptionDialog({ state, change, data }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { mode, item } = state;
  const close = () => {
    if (!pending) change(null);
  };

  async function submit(form?: HTMLFormElement) {
    setPending(true);
    setError("");
    try {
      if (mode === "delete") {
        const result = await removeSubscription(item.id);
        if (result.error) return setError(result.error);
        toast.success("Subscription deleted");
      } else if (form) {
        const values = Object.fromEntries(new FormData(form));
        const parsed = subscriptionSchema.safeParse({ ...values, amount: Number(values.amount) });
        if (!parsed.success)
          return setError(
            "Check the " + parsed.error.issues[0].path.join(" ") + " field and try again.",
          );
        const result = await saveSubscription(item?.id, parsed.data);
        if (result.error) return setError(result.error);
        toast.success(item ? "Subscription updated" : "Subscription added");
      }
      change(null);
    } catch {
      setError("Unable to save changes. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const cancel = (
    <Button type="button" variant="outline" disabled={pending} onClick={close}>
      Cancel
    </Button>
  );
  const errorMessage = error && (
    <p role="alert" className="text-destructive text-sm">
      {error}
    </p>
  );
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        className={"editor " + (mode === "delete" ? "confirm-dialog" : "")}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          if (mode === "view") {
            event.preventDefault();
            (event.target as HTMLElement).focus();
          }
        }}
      >
        {mode === "delete" ? (
          <>
            <DialogHeader>
              <DialogTitle>Delete subscription?</DialogTitle>
              <DialogDescription>
                This will permanently remove <strong>{item.name}</strong> from RenewalGuard. You’ll still
                need to cancel any active plan with the vendor.
              </DialogDescription>
            </DialogHeader>
            {errorMessage}
            <DialogFooter>
              {cancel}
              <Button disabled={pending} variant="destructive" onClick={() => submit()}>
                {pending ? "Deleting..." : "Delete subscription"}
              </Button>
            </DialogFooter>
          </>
        ) : mode === "view" ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <VendorLogo name={item.name} />
                {item.name}
              </DialogTitle>
            </DialogHeader>
            <dl className="details">
              <div>
                <dt>Vendor</dt>
                <dd>{item.vendor}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{item.category}</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{data.departments.find((d) => d.id === item.departmentId)?.name}</dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>{item.owner}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>
                  {money(item.amount, item.currency, true)} {item.currency}
                </dd>
              </div>
              <div>
                <dt>Billing cycle</dt>
                <dd>{item.billingCycle}</dd>
              </div>
              <div>
                <dt>Renewal date</dt>
                <dd>{formatDate(item.renewalDate)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <Badge value={item.status} />
                </dd>
              </div>
              <div>
                <dt>Decision</dt>
                <dd>
                  <Badge value={item.decision} />
                </dd>
              </div>
              <div className="col-span-2">
                <dt>Notes</dt>
                <dd className="whitespace-pre-wrap">{item.notes || "No notes"}</dd>
              </div>
            </dl>
            <DialogFooter>
              <Button
                variant="ghost"
                className="text-destructive sm:mr-auto"
                onClick={() => change({ mode: "delete", item })}
              >
                <Trash2 />
                Delete
              </Button>
              <Button onClick={() => change({ mode: "edit", item })}>
                <Pencil />
                Edit subscription
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{item ? "Edit subscription" : "Add subscription"}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
            >
              <fieldset className="form-fields" disabled={pending}>
                <label className="field">
                  Name
                  <Input
                    name="name"
                    required
                    maxLength={100}
                    placeholder="e.g. Slack"
                    defaultValue={item?.name}
                  />
                </label>
                <label className="field">
                  Vendor
                  <Input
                    name="vendor"
                    required
                    maxLength={100}
                    placeholder="e.g. Slack Technologies"
                    defaultValue={item?.vendor}
                  />
                </label>
                <label className="field">
                  Category
                  <Input
                    name="category"
                    required
                    maxLength={60}
                    list="categories"
                    placeholder="Select or enter a category"
                    defaultValue={item?.category}
                  />
                  <datalist id="categories">
                    {[...new Set(data.subscriptions.map((s) => s.category))].sort().map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
                <label className="field">
                  Department
                  <Select name="departmentId" required defaultValue={item?.departmentId ?? ""}>
                    <option value="" disabled>
                      Select department
                    </option>
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="field">
                  Owner
                  <Input
                    name="owner"
                    required
                    maxLength={100}
                    placeholder="Full name"
                    defaultValue={item?.owner}
                  />
                </label>
                <div className="flex gap-2">
                  <label className="field flex-1 min-w-0">
                    Amount
                    <Input
                      name="amount"
                      required
                      type="number"
                      min="0"
                      max="999999999999.99"
                      step="0.01"
                      placeholder="0.00"
                      defaultValue={item?.amount}
                    />
                  </label>
                  <label className="field">
                    Currency
                    <Select name="currency" defaultValue={item?.currency ?? "USD"}>
                      {currencies.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                  </label>
                </div>
                <label className="field">
                  Billing cycle
                  <Select name="billingCycle" defaultValue={item?.billingCycle ?? "Monthly"}>
                    {cycles.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </label>
                <label className="field">
                  Renewal date
                  <Input
                    type="date"
                    name="renewalDate"
                    max="9999-12-31"
                    min="0001-01-01"
                    required
                    defaultValue={item?.renewalDate}
                  />
                </label>
                <label className="field">
                  Status
                  <Select name="status" defaultValue={item?.status ?? "Active"}>
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </label>
                <label className="field">
                  Decision
                  <Select name="decision" defaultValue={item?.decision ?? "Review"}>
                    {decisions.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </Select>
                </label>
                <label className="field sm:col-span-2">
                  Notes (optional)
                  <Textarea
                    rows={2}
                    name="notes"
                    maxLength={3000}
                    placeholder="Add any relevant details..."
                    defaultValue={item?.notes}
                  />
                </label>
              </fieldset>
              {errorMessage}
              <DialogFooter>
                {cancel}
                <Button type="submit" disabled={pending}>
                  {pending ? "Saving..." : item ? "Save changes" : "Add subscription"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
