import React from "react";
import { cn } from "@/lib/utils";
import { formatRs } from "@/data/mockData";

export function PriceText({
  amount,
  className,
}: {
  amount: number;
  className?: string;
}) {
  return (
    <span className={cn("tabular-nums font-bold text-primary", className)}>
      {formatRs(amount)}
    </span>
  );
}
