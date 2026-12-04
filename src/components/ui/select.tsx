import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

/**
 * OVYXORA — Sélecteur natif stylé (accessible, sans dépendance Radix).
 */

function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative flex w-full items-center">
      <select
        data-slot="select"
        className={cn(
          "flex h-9 w-full appearance-none rounded-lg border border-input bg-background px-3 pr-8 py-1 text-sm shadow-xs transition-colors",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" />
    </div>
  )
}

export { Select }
