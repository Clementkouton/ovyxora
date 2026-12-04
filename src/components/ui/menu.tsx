"use client"

import * as React from "react"
import { cn } from "cn"

/**
 * OVYXORA — Menu déroulant léger (fermeture au clic extérieur).
 */

export function Menu({
  trigger,
  children,
  align = "end",
  className,
}: {
  trigger: React.ReactNode
  children: React.ReactNode
  align?: "start" | "end"
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="contents">
        {trigger}
      </button>
      {open ? (
        <div
          className={cn(
            "absolute z-40 mt-2 min-w-52 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg",
            align === "end" ? "right-0" : "left-0",
            className
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}

export function MenuItem({
  onSelect,
  children,
  danger,
  disabled,
}: {
  onSelect?: () => void
  children: React.ReactNode
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors disabled:opacity-50",
        danger
          ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
          : "text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  )
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-border" />
}
