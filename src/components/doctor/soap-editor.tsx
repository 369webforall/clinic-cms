"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { soapSchema, type SoapInput } from "@/lib/validations/encounter";
import { saveSoap } from "@/server/actions/encounters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";

export function SoapEditor({
  encounterId,
  defaults,
  readOnly,
}: {
  encounterId: string;
  defaults: {
    chiefComplaint?: string | null;
    subjective?: string | null;
    objective?: string | null;
    assessment?: string | null;
    plan?: string | null;
    diagnoses?: string[];
  };
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<SoapInput>({
    resolver: zodResolver(soapSchema),
    defaultValues: {
      encounterId,
      chiefComplaint: defaults.chiefComplaint ?? "",
      subjective: defaults.subjective ?? "",
      objective: defaults.objective ?? "",
      assessment: defaults.assessment ?? "",
      plan: defaults.plan ?? "",
      diagnoses: (defaults.diagnoses ?? []).join(", "),
    },
  });

  async function onSubmit(data: SoapInput) {
    setMsg(null);
    const result = await saveSoap(data);
    if (!result.success) {
      setMsg(result.error);
      return;
    }
    setMsg("SOAP saved");
    router.refresh();
  }

  const area =
    "mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {msg && (
        <p className="text-sm text-slate-600">{msg}</p>
      )}
      <div>
        <Label>Chief complaint</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("chiefComplaint")}
        />
      </div>
      <div>
        <Label>S — Subjective</Label>
        <textarea
          rows={3}
          className={area}
          disabled={readOnly}
          {...register("subjective")}
          placeholder="History, symptoms, patient report…"
        />
      </div>
      <div>
        <Label>O — Objective</Label>
        <textarea
          rows={3}
          className={area}
          disabled={readOnly}
          {...register("objective")}
          placeholder="Exam findings, vitals, inspection…"
        />
      </div>
      <div>
        <Label>A — Assessment</Label>
        <textarea
          rows={2}
          className={area}
          disabled={readOnly}
          {...register("assessment")}
          placeholder="Clinical impression / diagnosis narrative…"
        />
      </div>
      <div>
        <Label>P — Plan</Label>
        <textarea
          rows={3}
          className={area}
          disabled={readOnly}
          {...register("plan")}
          placeholder="Treatment, investigations, follow-up…"
        />
      </div>
      <div>
        <Label>Diagnoses (comma-separated)</Label>
        <Input
          className="mt-1.5"
          disabled={readOnly}
          {...register("diagnoses")}
          placeholder="S52.5 Distal radius fracture, …"
        />
      </div>
      {!readOnly && (
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save SOAP
        </Button>
      )}
    </form>
  );
}
