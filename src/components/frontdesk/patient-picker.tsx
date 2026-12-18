"use client";

import { useEffect, useState } from "react";
import { searchPatients } from "@/server/actions/patients";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type PatientOption = {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
};

export function PatientPicker({
  patients,
  value,
  onChange,
}: {
  patients: PatientOption[];
  value: string;
  onChange: (patientId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientOption[] | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults(null);
      setSearchError(null);
      setLoading(false);
      return;
    }

    let active = true;
    setResults(null);
    const timeout = setTimeout(() => {
      setLoading(true);
      setSearchError(null);
      searchPatients(term)
        .then((patients) => {
          if (active) setResults(patients);
        })
        .catch(() => {
          if (active) setSearchError("Could not search patients. Please try again.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [query]);

  const currentPatient =
    selectedPatient?.id === value
      ? selectedPatient
      : patients.find((patient) => patient.id === value);
  const visiblePatients = results ?? (query.trim() ? [] : patients);

  return (
    <div>
      <Label htmlFor="patient-search">Patient *</Label>
      <Input
        id="patient-search"
        type="search"
        className="mt-1.5"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search name, phone, or patient number"
        autoComplete="off"
      />
      {currentPatient && (
        <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm">
          <span className="min-w-0">
            <span className="font-medium text-slate-900">
              {currentPatient.firstName} {currentPatient.lastName}
            </span>
            <span className="ml-2 font-mono text-xs text-slate-600">
              {currentPatient.mrn}
            </span>
          </span>
          <button
            type="button"
            className="shrink-0 text-xs font-medium text-blue-700 hover:text-blue-900"
            onClick={() => {
              onChange("");
              setSelectedPatient(null);
            }}
          >
            Change
          </button>
        </div>
      )}
      {query.trim().length === 1 && (
        <p className="mt-2 text-xs text-slate-500">Enter at least 2 characters to search.</p>
      )}
      {loading && <p className="mt-2 text-xs text-slate-500">Searching patients…</p>}
      {searchError && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {searchError}
        </p>
      )}
      {!loading &&
        !searchError &&
        results !== null &&
        query.trim().length >= 2 &&
        visiblePatients.length === 0 && (
        <p className="mt-2 text-xs text-slate-500">No matching patients found.</p>
      )}
      {visiblePatients.length > 0 && (!currentPatient || query.trim()) && (
        <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {visiblePatients.map((patient) => (
            <li key={patient.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                onClick={() => {
                  setSelectedPatient(patient);
                  onChange(patient.id);
                  setQuery("");
                  setResults(null);
                }}
              >
                <span className="font-medium text-slate-900">
                  {patient.firstName} {patient.lastName}
                </span>
                <span className="ml-2 font-mono text-xs text-slate-500">
                  {patient.mrn}
                </span>
                {patient.phone && (
                  <span className="ml-2 text-xs text-slate-500">{patient.phone}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
