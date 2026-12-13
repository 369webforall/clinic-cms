"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeEncounter } from "@/server/actions/encounters";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2 } from "lucide-react";

export function CompleteEncounterButton({ encounterId }: { encounterId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function complete() {
    startTransition(async () => {
      await completeEncounter(encounterId);
      router.push("/doctor");
      router.refresh();
    });
  }

  return (
    <Button variant="success" size="sm" disabled={pending} onClick={complete}>
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <CheckCircle2 className="h-4 w-4" />
      )}
      Complete encounter
    </Button>
  );
}
