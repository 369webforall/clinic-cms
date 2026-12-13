"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { labOrderSchema, COMMON_LAB_TESTS } from "@/lib/validations/lab";
import { orderLabTest } from "@/server/actions/lab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { FlaskConical, Loader2 } from "lucide-react";

type Form = z.infer<typeof labOrderSchema>;

export function OrderLabForm({
  encounterId,
  patientId,
}: {
  encounterId: string;
  patientId: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, watch, reset, formState: { isSubmitting } } =
    useForm<Form>({
      resolver: zodResolver(labOrderSchema),
      defaultValues: { encounterId, patientId, testName: "", testCode: "" },
    });

  const testName = watch("testName");

  async function onSubmit(data: Form) {
    setError(null);
    const r = await orderLabTest(data);
    if (!r.success) {
      setError(r.error);
      return;
    }
    reset({ encounterId, patientId, testName: "", testCode: "" });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div>
        <Label>Quick order</Label>
        <Select
          className="mt-1.5"
          value=""
          onChange={(e) => {
            const t = COMMON_LAB_TESTS.find((x) => x.code === e.target.value);
            if (!t) return;
            if (t.code === "OTHER") {
              setValue("testName", "");
              setValue("testCode", "");
            } else {
              setValue("testName", t.name);
              setValue("testCode", t.code);
            }
          }}
        >
          <option value="">Select common test…</option>
          {COMMON_LAB_TESTS.map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </Select>
      </div>
      {testName !== undefined && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Test name *</Label>
            <Input className="mt-1.5" {...register("testName")} />
          </div>
          <div>
            <Label>Code</Label>
            <Input className="mt-1.5" {...register("testCode")} />
          </div>
        </div>
      )}
      <Button type="submit" size="sm" disabled={isSubmitting || !testName}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}
        Order lab
      </Button>
    </form>
  );
}
