"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Building2,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu as MenuIcon,
  ShieldCheck,
  Users,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Avatar } from "@/components/ui/avatar"
import { Menu } from "@/components/ui/menu"
import { Sheet } from "@/components/ui/sheet"
import { logoutAction } from "@/lib/actions/auth"

/**
 * ===========================================================================
 * OVYXORA — Shell de l'administration plateforme /admin (Étape 2)
 * ---------------------------------------------------------------------------
 * Coquille dédiée à l'équipe OVYXORA (SUPER_ADMIN / SUPPORT_ADMIN), distincte
 * de l'espace Business : même charte (bleu nuit #0f172a / ambre #F59E0B),
 * navigation propre, badge du rôle plateforme, aucune fuite vers Business.
 * ===========================================================================
 */

export interface AdminShellStaff {
  name: string
  email: string
  avatarUrl: string | null
  roleLabel: string
  isSuperAdmin: boolean
}

interface AdminShellProps {
  staff: AdminShellStaff
  children: ReactNode
}

interface NavItem {
  href: string
  label: string
  icon: typeof Users
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/admin/users", label: "Utilisateurs", icon: Users },
  { href: "/admin/organizations", label: "Organisations", icon: Building2 },
  { href: "/admin/support", label: "Support", icon: LifeBuoy },
]

export function AdminShell({ staff, children }: AdminShellProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navContent = (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        const isActive =
          item.href === "/admin"
            ? pathname === "/admin"
            : pathname === item.href || pathname.startsWith(`${item.href}/`)
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? "bg-amber-500/15 text-white"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className={`size-4 shrink-0 ${isActive ? "text-amber-400" : "text-slate-400"}`} />
            {item.label}
          </Link>
        )
      })}
    </nav>
  )

  const brandBlock = (
    <div className="flex items-center gap-2 px-5 pb-2 pt-5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500 text-sm font-extrabold text-[#0f172a]">
        O
      </span>
      <span className="text-sm font-extrabold tracking-widest text-white">
        OVY<span className="text-amber-400">XORA</span>
      </span>
      <Badge variant="navy" className="ml-auto border border-white/20 text-[10px] uppercase">
        Admin
      </Badge>
    </div>
  )

  const staffBlock = (
    <div className="border-t border-white/10 px-3 py-3">
      <div className="flex items-center gap-2.5 px-2">
        <Avatar name={staff.name} src={staff.avatarUrl} className="size-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white">{staff.name}</p>
          <p className="truncate text-[11px] text-slate-400">{staff.roleLabel}</p>
        </div>
        {staff.isSuperAdmin ? (
          <ShieldCheck className="size-4 shrink-0 text-amber-400" aria-label="Super administrateur" />
        ) : null}
      </div>
    </div>
  )

  const userMenu = (
    <Menu
      trigger={
        <span className="flex items-center gap-2.5 rounded-full border border-border bg-card px-2 py-1.5 transition-colors hover:bg-muted">
          <Avatar name={staff.name} src={staff.avatarUrl} className="size-7" />
          <span className="hidden max-w-36 flex-col sm:flex">
            <span className="truncate text-xs font-semibold leading-tight">{staff.name}</span>
            <span className="truncate text-[10px] leading-tight text-muted-foreground">{staff.roleLabel}</span>
          </span>
        </span>
      }
      className="w-56"
    >
      <Link
        href="/"
        className="flex items-center gap-2 px-4 py-2 text-sm transition-colors hover:bg-muted"
      >
        <Building2 className="size-4 text-muted-foreground" /> Retour au site public
      </Link>
      <div className="my-1 h-px bg-border" aria-hidden />
      <form action={logoutAction}>
        <button
          type="submit"
          className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <LogOut className="size-4" /> Se déconnecter
        </button>
      </form>
    </Menu>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/10 bg-[#0f172a] lg:flex">
        {brandBlock}
        <p className="px-5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Administration plateforme
        </p>
        {navContent}
        {staffBlock}
        <p className="px-5 pb-4 pt-2 text-[10px] text-slate-500">
          © {new Date().getFullYear()} OVYXORA
        </p>
      </aside>

      {/* Contenu */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/80 px-4 py-3 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-border p-2 transition-colors hover:bg-muted lg:hidden"
            aria-label="Ouvrir le menu"
          >
            <MenuIcon className="size-4" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">Administration OVYXORA</p>
            <p className="text-xs text-muted-foreground">
              Espace réservé à l&apos;équipe plateforme — {staff.roleLabel}
            </p>
          </div>
          {userMenu}
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      {/* Sheet mobile */}
      <Sheet open={mobileOpen} onClose={() => setMobileOpen(false)} className="w-72">
        <div className="flex h-full flex-col bg-[#0f172a]">
          {brandBlock}
          <p className="px-5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Administration plateforme
          </p>
          {navContent}
          {staffBlock}
        </div>
      </Sheet>
    </div>
  )
}
