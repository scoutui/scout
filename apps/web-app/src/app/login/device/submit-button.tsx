"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

const choices = {
  approve: { label: "Approve", pendingLabel: "Approving…", variant: "default" },
  deny: { label: "Deny", pendingLabel: "Denying…", variant: "destructive" },
  switch: { label: "Use another account", pendingLabel: "Switching account…", variant: "ghost" },
} as const;

export function DeviceSubmitButton({ intent }: { intent: keyof typeof choices }) {
  const { pending } = useFormStatus();
  const { label, pendingLabel, variant } = choices[intent];

  return (
    <Button type="submit" variant={variant} disabled={pending} className="w-full">
      <span aria-live="polite">{pending ? pendingLabel : label}</span>
    </Button>
  );
}
