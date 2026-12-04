import * as React from "react"
import { cn } from "cn"

/**
 * OVYXORA — Avatar à initiales (générateur de couleurs de marque).
 */

const PALETTE = ["#172554", "#F59E0B", "#0E7490", "#4338CA", "#B45309", "#166534"]

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((part) => part.charAt(0).toUpperCase()).join("") || "?"
}

function colorOf(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return PALETTE[hash % PALETTE.length]
}

export function Avatar({
  name,
  src,
  className,
}: {
  name: string
  src?: string | null
  className?: string
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={cn("size-9 rounded-full border border-border object-cover", className)}
      />
    )
  }
  return (
    <span
      data-slot="avatar"
      style={{ backgroundColor: colorOf(name), color: "#ffffff" }}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        className
      )}
      aria-label={name}
    >
      {initialsOf(name)}
    </span>
  )
}

export { initialsOf, colorOf }
