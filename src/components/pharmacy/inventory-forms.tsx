"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  inventoryItemSchema,
  inventoryBatchSchema,
} from "@/lib/validations/pharmacy";
import { createInventoryItem, addInventoryBatch } from "@/server/actions/pharmacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, PackagePlus, Boxes } from "lucide-react";

type ItemIn = z.infer<typeof inventoryItemSchema>;
type BatchIn = z.infer<typeof inventoryBatchSchema>;

export function AddItemForm() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm<ItemIn>({
    resolver: zodResolver(inventoryItemSchema),
    defaultValues: { unit: "tablet", reorderLevel: 10 },
  });

  async function onSubmit(data: ItemIn) {
    setMsg(null);
    const r = await createInventoryItem(data);
    if (!r.success) {
      setMsg(r.error);
      return;
    }
    reset({ unit: "tablet", reorderLevel: 10 });
    setMsg("Item added");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <div>
        <Label>Name *</Label>
        <Input className="mt-1.5" {...register("name")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Generic</Label>
          <Input className="mt-1.5" {...register("genericName")} />
        </div>
        <div>
          <Label>SKU</Label>
          <Input className="mt-1.5" {...register("sku")} />
        </div>
        <div>
          <Label>Unit</Label>
          <Select className="mt-1.5" {...register("unit")}>
            <option value="tablet">Tablet</option>
            <option value="capsule">Capsule</option>
            <option value="bottle">Bottle</option>
            <option value="vial">Vial</option>
          </Select>
        </div>
        <div>
          <Label>Reorder level</Label>
          <Input type="number" className="mt-1.5" {...register("reorderLevel")} />
        </div>
      </div>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
        Add item
      </Button>
    </form>
  );
}

export function AddBatchForm({ items }: { items: { id: string; name: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm<BatchIn>({
    resolver: zodResolver(inventoryBatchSchema),
  });

  async function onSubmit(data: BatchIn) {
    setMsg(null);
    const r = await addInventoryBatch(data);
    if (!r.success) {
      setMsg(r.error);
      return;
    }
    reset();
    setMsg("Batch added");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <div>
        <Label>Item *</Label>
        <Select className="mt-1.5" {...register("itemId")}>
          <option value="">Select…</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Batch no *</Label>
          <Input className="mt-1.5" {...register("batchNo")} />
        </div>
        <div>
          <Label>Qty *</Label>
          <Input type="number" min={1} className="mt-1.5" {...register("quantity")} />
        </div>
        <div>
          <Label>Expiry</Label>
          <Input type="date" className="mt-1.5" {...register("expiryDate")} />
        </div>
        <div>
          <Label>Selling price</Label>
          <Input type="number" step="0.01" className="mt-1.5" {...register("sellingPrice")} />
        </div>
      </div>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Boxes className="h-4 w-4" />}
        Add batch
      </Button>
    </form>
  );
}
