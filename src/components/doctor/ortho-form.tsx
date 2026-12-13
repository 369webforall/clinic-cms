"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { orthoSchema, type OrthoInput } from "@/lib/validations/encounter";
import { saveOrtho } from "@/server/actions/encounters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, Save } from "lucide-react";

type OrthoData = {
  region?: string | null;
  side?: string | null;
  injuryMechanism?: string | null;
  painScale?: number | null;
  neurovascular?: string | null;
  rom?: string | null;
  specialTests?: string | null;
  imaging?: string | null;
  aoClassification?: string | null;
  notes?: string | null;
};

export function OrthoForm({
  encounterId,
  defaults,
  readOnly,
}: {
  encounterId: string;
  defaults?: OrthoData | null;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const d = defaults ?? {};
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<OrthoInput>({
    resolver: zodResolver(orthoSchema),
    defaultValues: {
      encounterId,
      region: d.region ?? "",
      side: (d.side as OrthoInput["side"]) ?? "",
      injuryMechanism: d.injuryMechanism ?? "",
      painScale: d.painScale ?? undefined,
      neurovascular: d.neurovascular ?? "",
      rom: d.rom ?? "",
      specialTests: d.specialTests ?? "",
      imaging: d.imaging ?? "",
      aoClassification: d.aoClassification ?? "",
      notes: d.notes ?? "",
    },
  });

  async function onSubmit(data: OrthoInput) {
    setMsg(null);
    const result = await saveOrtho(data);
    if (!result.success) {
      setMsg(result.error);
      return;
    }
    setMsg("Ortho assessment saved");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Region</Label>
          <Input
            className="mt-1.5"
            disabled={readOnly}
            {...register("region")}
            placeholder="Wrist, knee, lumbar…"
          />
        </div>
        <div>
          <Label>Side</Label>
          <Select className="mt-1.5" disabled={readOnly} {...register("side")}>
            <option value="">—</option>
            <option value="LEFT">Left</option>
            <option value="RIGHT">Right</option>
            <option value="BILATERAL">Bilateral</option>
            <option value="NA">N/A</option>
          </Select>
        </div>
        <div>
          <Label>Pain scale (0–10)</Label>
          <Input
            type="number"
            min={0}
            max={10}
            className="mt-1.5"
            disabled={readOnly}
            {...register("painScale")}
          />
        </div>
        <div>
          <Label>AO / OTA classification</Label>
          <Input
            className="mt-1.5"
            disabled={readOnly}
            {...register("aoClassification")}
            placeholder="e.g. 23-C2"
          />
        </div>
      </div>
      <div>
        <Label>Mechanism of injury</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("injuryMechanism")}
          placeholder="FOOSH, fall from height…"
        />
      </div>
      <div>
        <Label>Neurovascular status</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("neurovascular")}
          placeholder="NVS intact / deficit…"
        />
      </div>
      <div>
        <Label>Range of motion</Label>
        <Input className="mt-1.5" disabled={readOnly} {...register("rom")} />
      </div>
      <div>
        <Label>Special tests</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("specialTests")}
        />
      </div>
      <div>
        <Label>Imaging</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("imaging")}
          placeholder="X-ray findings…"
        />
      </div>
      <div>
        <Label>Notes</Label>
        <Input className="mt-1.5" disabled={readOnly} {...register("notes")} />
      </div>
      {!readOnly && (
        <Button type="submit" size="sm" variant="secondary" disabled={isSubmitting}>
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save ortho
        </Button>
      )}
    </form>
  );
}
