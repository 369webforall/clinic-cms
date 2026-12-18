"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useController, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  prescriptionSchema,
  type PrescriptionInput,
} from "@/lib/validations/pharmacy";
import {
  addPrescription,
  deletePrescriptionTemplate,
  getPrescriptionTemplates,
  savePrescriptionTemplate,
} from "@/server/actions/pharmacy";
import { MedicineSearch, type MedicineOption } from "@/components/pharmacy/medicine-search";
import { appendPrescriptionInstruction } from "@/lib/pharmacy/instructions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, Pill, Save, Trash2 } from "lucide-react";

type PrescriptionTemplateOption = {
  id: string;
  name: string;
  inventoryItemId: string | null;
  medication: string;
  dosage: string;
  frequency: string;
  duration: string | null;
  quantity: number;
  instructions: string | null;
  inventoryItem: (MedicineOption & { isActive: boolean }) | null;
};

export function RxForm({
  encounterId,
  patientId,
}: {
  encounterId: string;
  patientId: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [selectedMedicine, setSelectedMedicine] = useState<MedicineOption | null>(null);
  const [templates, setTemplates] = useState<PrescriptionTemplateOption[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateMessage, setTemplateMessage] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplate, setDeletingTemplate] = useState(false);
  const [instructionError, setInstructionError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { isSubmitting },
  } = useForm<PrescriptionInput>({
    resolver: zodResolver(prescriptionSchema),
    defaultValues: {
      encounterId,
      patientId,
      inventoryItemId: "",
      medication: "",
      dosage: "",
      frequency: "",
    },
  });
  const { field: medicationField } = useController({ control, name: "medication" });

  useEffect(() => {
    let active = true;
    getPrescriptionTemplates()
      .then((result) => {
        if (active) setTemplates(result);
      })
      .catch(() => {
        if (active) setTemplateError("Could not load saved prescription templates.");
      });
    return () => {
      active = false;
    };
  }, []);

  function applyTemplate(template: PrescriptionTemplateOption) {
    const activeMedicine =
      template.inventoryItem?.isActive ? template.inventoryItem : null;
    setValue("inventoryItemId", activeMedicine?.id ?? "", { shouldValidate: true });
    setValue("medication", activeMedicine?.name ?? template.medication, { shouldValidate: true });
    setValue("dosage", template.dosage, { shouldValidate: true });
    setValue("frequency", template.frequency, { shouldValidate: true });
    setValue("duration", template.duration ?? "", { shouldValidate: true });
    setValue("quantity", template.quantity, { shouldValidate: true });
    setValue("instructions", template.instructions ?? "", { shouldValidate: true });
    setSelectedMedicine(activeMedicine);
    setSelectedTemplateId(template.id);
    setInstructionError(null);
    setTemplateMessage(
      "Template applied. Review and confirm every field before adding the prescription."
    );
    setTemplateError(null);
  }

  async function saveTemplate() {
    setTemplateMessage(null);
    setTemplateError(null);
    const values = getValues();
    const result = await savePrescriptionTemplate({
      name: templateName,
      inventoryItemId: values.inventoryItemId,
      medication: values.medication,
      dosage: values.dosage,
      frequency: values.frequency,
      duration: values.duration,
      quantity: values.quantity,
      instructions: values.instructions,
    });
    if (!result.success) {
      setTemplateError(result.error);
      return;
    }

    setTemplateName("");
    setTemplateMessage(
      "Template saved for your account. It only fills the form; it does not create a prescription."
    );
    try {
      const savedTemplates = await getPrescriptionTemplates();
      setTemplates(savedTemplates);
      setSelectedTemplateId(result.data.id);
    } catch {
      setTemplateError("Template saved, but the list could not refresh. Reload the page.");
    }
  }

  async function removeSelectedTemplate() {
    const template = templates.find((item) => item.id === selectedTemplateId);
    if (!template || !window.confirm(`Delete the template "${template.name}"?`)) {
      return;
    }

    setTemplateError(null);
    setTemplateMessage(null);
    setDeletingTemplate(true);
    try {
      const result = await deletePrescriptionTemplate(template.id);
      if (!result.success) {
        setTemplateError(result.error);
        return;
      }
      setTemplates((current) => current.filter((item) => item.id !== template.id));
      setSelectedTemplateId("");
      setTemplateMessage("Template deleted.");
    } catch {
      setTemplateError("Could not delete the template. Try again.");
    } finally {
      setDeletingTemplate(false);
    }
  }

  async function onSubmit(data: PrescriptionInput) {
    setError(null);
    const result = await addPrescription(data);
    if (!result.success) {
      setError(result.error);
      return;
    }
    reset({
      encounterId,
      patientId,
      inventoryItemId: "",
      medication: "",
      dosage: "",
      frequency: "",
      duration: "",
      quantity: undefined,
      instructions: "",
    });
    setSelectedMedicine(null);
    setSelectedTemplateId("");
    setTemplateMessage(null);
    setInstructionError(null);
    router.refresh();
  }

  function addInstruction(value: string) {
    if (!value) return;
    const result = appendPrescriptionInstruction(getValues("instructions") ?? "", value);
    if (!result.success) {
      setInstructionError(result.error);
      return;
    }
    setValue("instructions", result.value, { shouldDirty: true, shouldValidate: true });
    setInstructionError(null);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <Label>Saved prescription templates</Label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Select
            className="min-w-0 flex-1"
            value={selectedTemplateId}
            onChange={(event) => {
              setSelectedTemplateId(event.target.value);
              setTemplateMessage(null);
            }}
          >
            <option value="">Choose a template…</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!selectedTemplateId}
            onClick={() => {
              const template = templates.find((item) => item.id === selectedTemplateId);
              if (template) applyTemplate(template);
            }}
          >
            Apply
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!selectedTemplateId || deletingTemplate}
            onClick={removeSelectedTemplate}
          >
            {deletingTemplate ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete
          </Button>
        </div>
        {templateMessage && (
          <p role="status" className="mt-2 text-xs text-emerald-800">
            {templateMessage}
          </p>
        )}
        {templateError && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {templateError}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            value={templateName}
            onChange={(event) => setTemplateName(event.target.value)}
            maxLength={80}
            placeholder="Name this reusable template"
            aria-label="Template name"
            className="min-w-0 flex-1 bg-white"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={savingTemplate || !templateName.trim()}
            onClick={async () => {
              setSavingTemplate(true);
              try {
                await saveTemplate();
              } catch {
                setTemplateError("Could not save the template. Try again.");
              } finally {
                setSavingTemplate(false);
              }
            }}
          >
            {savingTemplate ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save current as template
          </Button>
        </div>
      </div>

      <div>
        <Label htmlFor="prescription-medication">Medication *</Label>
        <div className="mt-1.5">
          <MedicineSearch
            id="prescription-medication"
            value={medicationField.value}
            encounterId={encounterId}
            onBlur={medicationField.onBlur}
            inputRef={medicationField.ref}
            onChange={(value) => {
              medicationField.onChange(value);
              if (selectedMedicine && value !== selectedMedicine.name) {
                setSelectedMedicine(null);
                setValue("inventoryItemId", "", { shouldValidate: true });
              }
            }}
            onSelect={(medicine) => {
              setSelectedMedicine(medicine);
              setValue("inventoryItemId", medicine.id, { shouldValidate: true });
              setValue("medication", medicine.name, { shouldValidate: true });
            }}
            placeholder="Search or enter medicine name"
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Select a catalog item to link it for exact dispensing, or keep the typed name as free text.
        </p>
        {selectedMedicine && (
          <p className="mt-2 text-xs text-emerald-800">
            Linked to inventory: {selectedMedicine.name}
            {selectedMedicine.genericName ? ` · ${selectedMedicine.genericName}` : ""}
            {` (${selectedMedicine.unit})`}
          </p>
        )}
      </div>

      <input type="hidden" {...register("inventoryItemId")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Dosage *</Label>
          <Input className="mt-1.5" {...register("dosage")} placeholder="Enter dose" />
        </div>
        <div>
          <Label htmlFor="prescription-frequency">Frequency *</Label>
          <Input id="prescription-frequency" className="mt-1.5" {...register("frequency")} placeholder="Enter frequency" />
          <Label htmlFor="frequency-shortcut" className="mt-2 block text-xs text-slate-600">
            Set frequency from a common choice
          </Label>
          <Select
            id="frequency-shortcut"
            className="mt-1"
            value=""
            onChange={(event) => {
              const value = event.target.value;
              if (!value) return;
              const current = getValues("frequency").trim();
              if (
                current &&
                current !== value &&
                !window.confirm(`Replace the current frequency "${current}" with "${value}"?`)
              ) return;
              setValue("frequency", value, { shouldDirty: true, shouldValidate: true });
            }}
          >
            <option value="">Choose a frequency…</option>
            <option value="Once daily">Once daily</option>
            <option value="Twice daily">Twice daily</option>
            <option value="Three times daily">Three times daily</option>
            <option value="Four times daily">Four times daily</option>
            <option value="As needed">As needed</option>
          </Select>
          <p className="mt-1 text-xs text-slate-500">
            For as-needed medicines, specify the reason and any applicable interval and maximum in the instructions.
          </p>
        </div>
        <div>
          <Label>Duration</Label>
          <Input className="mt-1.5" {...register("duration")} placeholder="Enter duration" />
        </div>
        <div>
          <Label>Quantity *</Label>
          <Input type="number" min={1} step={1} required className="mt-1.5" {...register("quantity")} />
        </div>
      </div>
      <div>
        <Label htmlFor="prescription-instructions">Instructions</Label>
        <Input
          id="prescription-instructions"
          className="mt-1.5"
          {...register("instructions", { onChange: () => setInstructionError(null) })}
          placeholder="Additional instructions"
          maxLength={500}
        />
        <p className="mt-1 text-xs text-slate-500">
          Optional shortcuts append text to the instructions. Review and remove any conflicting instructions.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <div>
            <Label htmlFor="meal-shortcut" className="text-xs text-slate-600">Add timing</Label>
            <Select id="meal-shortcut" className="mt-1" value="" onChange={(event) => addInstruction(event.target.value)}>
              <option value="">Choose timing…</option>
              <option value="Before food">Before food</option>
              <option value="With food">With food</option>
              <option value="After food">After food</option>
              <option value="At bedtime">At bedtime</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="form-shortcut" className="text-xs text-slate-600">Add medicine form</Label>
            <Select id="form-shortcut" className="mt-1" value="" onChange={(event) => addInstruction(event.target.value)}>
              <option value="">Choose form…</option>
              <option value="Form: tablet">Tablet</option>
              <option value="Form: capsule">Capsule</option>
              <option value="Form: liquid">Liquid</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="route-shortcut" className="text-xs text-slate-600">Add route</Label>
            <Select id="route-shortcut" className="mt-1" value="" onChange={(event) => addInstruction(event.target.value)}>
              <option value="">Choose route…</option>
              <option value="By mouth">By mouth</option>
              <option value="Apply to skin">Apply to skin</option>
            </Select>
          </div>
        </div>
        {instructionError && <p role="alert" className="mt-1 text-xs text-red-700">{instructionError}</p>}
      </div>
      <p className="text-xs text-slate-500">
        Review every medicine and instruction before adding the prescription. Templates do not prescribe automatically.
      </p>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pill className="h-4 w-4" />}
        Add prescription
      </Button>
    </form>
  );
}
