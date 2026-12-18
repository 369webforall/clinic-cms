"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { searchInventoryMedicines } from "@/server/actions/pharmacy";

export type MedicineOption = {
  id: string;
  name: string;
  genericName: string | null;
  unit: string;
};

export function MedicineSearch({
  id,
  value,
  onChange,
  onSelect,
  onBlur,
  inputRef,
  encounterId,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (medicine: MedicineOption) => void;
  onBlur?: () => void;
  inputRef?: (element: HTMLInputElement | null) => void;
  encounterId?: string;
  placeholder: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [search, setSearch] = useState<{
    term: string;
    results: MedicineOption[];
    error: boolean;
  } | null>(null);
  const term = value.trim();

  useEffect(() => {
    if (!open || term.length < 2) return;
    let active = true;
    const timeout = setTimeout(() => {
      searchInventoryMedicines(term, encounterId)
        .then((results) => {
          if (active) setSearch({ term, results, error: false });
        })
        .catch(() => {
          if (active) setSearch({ term, results: [], error: true });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [encounterId, open, term]);

  useEffect(() => {
    if (activeIndex >= 0) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, listId]);

  const currentSearch = open && term.length >= 2 && search?.term === term ? search : null;
  const results = currentSearch?.results ?? [];

  function select(medicine: MedicineOption) {
    onSelect(medicine);
    setOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div>
      <Input
        id={id}
        ref={inputRef}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
          onBlur?.();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
          } else if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "ArrowDown" && results.length) {
            event.preventDefault();
            setActiveIndex((index) => Math.min(index + 1, results.length - 1));
          } else if (event.key === "ArrowUp" && results.length) {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && results[activeIndex]) {
            event.preventDefault();
            select(results[activeIndex]);
          }
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={results.length > 0}
        aria-controls={results.length ? listId : undefined}
        aria-activedescendant={results[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        placeholder={placeholder}
        autoComplete="off"
      />
      {open && term.length >= 2 && !currentSearch && (
        <p role="status" className="mt-2 text-xs text-slate-500">Searching catalog…</p>
      )}
      {currentSearch?.error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Medicine search failed. Try again.
        </p>
      )}
      {currentSearch && !currentSearch.error && results.length === 0 && (
        <p role="status" className="mt-2 text-xs text-slate-500">No catalog match.</p>
      )}
      {results.length > 0 && (
        <ul id={listId} role="listbox" className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {results.map((medicine, index) => (
            <li
              key={medicine.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className={`cursor-pointer px-3 py-2 text-sm ${index === activeIndex ? "bg-blue-50" : "hover:bg-slate-50"}`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => select(medicine)}
            >
              <span className="font-medium text-slate-900">{medicine.name}</span>
              {medicine.genericName && <> <span className="ml-2 text-slate-500">Generic: {medicine.genericName}</span></>}
              {" "}<span className="ml-2 text-xs text-slate-500">{medicine.unit}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
