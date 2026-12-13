"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { saveDoctorShifts } from "@/server/actions/doctors";
import { Button } from "@/components/ui/button";
import { Loader2, Pencil } from "lucide-react";

type Shift = {
  weekday: number;
  startMinute: number;
  endMinute: number;
};

type EditableShift = {
  weekday: number;
  startTime: string;
  endTime: string;
};

const weekdays = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
];

const defaultDays = weekdays.map(({ value }) => value);

function defaultShift(weekday: number): EditableShift {
  return { weekday, startTime: "07:00", endTime: "10:00" };
}

function timeLabel(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(
    minute % 60
  ).padStart(2, "0")}`;
}

export function DoctorShiftEditor({
  doctorId,
  shifts,
}: {
  doctorId: string;
  shifts: Shift[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editableShifts, setEditableShifts] = useState<EditableShift[]>(
    shifts.length > 0
      ? shifts.map((shift) => ({
          weekday: shift.weekday,
          startTime: timeLabel(shift.startMinute),
          endTime: timeLabel(shift.endMinute),
        }))
      : defaultDays.map(defaultShift)
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const scheduleSummary =
    shifts.length === 0
      ? "Clinic default · Sun–Fri · 07:00–10:00"
      : shifts
          .slice()
          .sort((a, b) => a.weekday - b.weekday)
          .map(
            (shift) =>
              `${weekdays[shift.weekday]?.label.slice(0, 3)} ${timeLabel(
                shift.startMinute
              )}–${timeLabel(shift.endMinute)}`
          )
          .join(", ");

  function toggleDay(weekday: number) {
    setEditableShifts((current) => {
      if (current.some((shift) => shift.weekday === weekday)) {
        return current.filter((shift) => shift.weekday !== weekday);
      }
      return [...current, defaultShift(weekday)].sort(
        (a, b) => a.weekday - b.weekday
      );
    });
  }

  function updateShift(
    weekday: number,
    field: "startTime" | "endTime",
    value: string
  ) {
    setEditableShifts((current) =>
      current.map((shift) =>
        shift.weekday === weekday ? { ...shift, [field]: value } : shift
      )
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await saveDoctorShifts({
        doctorId,
        shifts: editableShifts,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError("Could not save doctor shifts");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="max-w-xs text-xs text-slate-600">{scheduleSummary}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          setError(null);
          setOpen((current) => !current);
        }}
      >
        <Pencil className="h-3 w-3" />
        Edit shifts
      </Button>
      {open && (
        <form
          onSubmit={onSubmit}
          className="min-w-[280px] space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
        >
          <fieldset>
            <legend className="text-xs font-medium text-slate-700">
              Working days and hours
            </legend>
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-[90px_1fr_1fr] gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                <span />
                <span>Start</span>
                <span>End</span>
              </div>
              {weekdays.map((day) => (
                <div
                  key={day.value}
                  className="grid grid-cols-[90px_1fr_1fr] items-center gap-2"
                >
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={editableShifts.some(
                        (shift) => shift.weekday === day.value
                      )}
                      onChange={() => toggleDay(day.value)}
                    />
                    {day.label}
                  </label>
                  {(["startTime", "endTime"] as const).map((field) => {
                    const shift = editableShifts.find(
                      (item) => item.weekday === day.value
                    );
                    return (
                      <input
                        key={field}
                        aria-label={`${day.label} ${
                          field === "startTime" ? "start time" : "end time"
                        }`}
                        type="time"
                        step={600}
                        min={field === "startTime" ? "07:00" : "07:10"}
                        max={field === "startTime" ? "09:50" : "10:00"}
                        required={Boolean(shift)}
                        disabled={!shift}
                        value={shift?.[field] ?? ""}
                        onChange={(event) =>
                          updateShift(day.value, field, event.target.value)
                        }
                        className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-100"
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-slate-500">
            Each shift must be within 07:00–10:00 Nepal time, in 10-minute
            increments. Saturday is closed.
          </p>
          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={saving || editableShifts.length === 0}
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            Save shifts
          </Button>
        </form>
      )}
    </div>
  );
}
