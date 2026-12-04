"use client"

import * as React from "react"
import { cn } from "cn"

/**
 * OVYXORA — Interrupteur (toggle) accessible.
 */

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ariaLabel,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors outline-none",
        "focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-[#F59E0B]" : "bg-input",
        className
      )}
    >
      <span
        className={cn(
          "inline-block size-4.5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-5" : "translate-x-0.5"
        )}
      />
    </button>
  )
}
