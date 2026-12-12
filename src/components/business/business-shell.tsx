"use client"

import { useState, useTransition, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Building2,
  CalendarCheck,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  MessageCircle,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  Workflow,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Avatar } from "@/components/ui/avatar"
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu"
import { Sheet } from "@/components/ui/sheet"
import { MEMBER_ROLE_LABELS, type MemberRole, type ModuleType } from "@/lib/rbac-core"
import { logoutAction } from "@/lib/actions/auth"
import { setActiveOrganizationAction } from "@/lib/actions/workspace"

/**
 * ===========================================================================
 * OVYXORA — Shell Business : sidebar dynamique (modules actifs + rôle),
 * sélecteur d'organisation, menu utilisateur. Responsive (Sheet mobile).
 * ===========================================================================
 */

export interface BusinessShellUser {
  name: string
  email: string
  avatarUrl: string | null
}

export interface BusinessShellOrganization {
  id: string
  name: string
  plan: string
  activeModules: ModuleType[]
}

interface BusinessShellProps {
  user: BusinessShellUser
  activeOrganization: BusinessShellOrganization
  role: MemberRole
  isOwner: boolean
  organizations: Array<{ id: string; name: string }>
  /** Étape 3 : affiche l'entrée « Établissements » si branches:view est couvert (défaut : masquée). */
  canViewBranches?: boolean
  children: ReactNode
}

interface NavItem {
  href: string
  label: string
  icon: typeof Users
  module?: ModuleType
  /** Entrée soumise à une condition d'accès résolue côté serveur. */
  gate?: "branches"
}

const NAV_ITEMS: NavItem[] = [
  { href: "/business/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/business/talent", label: "Talent AI", icon: UsersRound, module: "TALENT_AI" },
  { href: "/business/cashflow", label: "CashFlow AI", icon: Receipt, module: "CASHFLOW_AI" },
  { href: "/business/bookly", label: "BooklyPro", icon: CalendarCheck, module: "BOOKLY_PRO" },
  { href: "/business/copilote", label: "Copilote", icon: MessageCircle, module: "OVYXORA_AI" },
  { href: "/business/automations", label: "Automatisations", icon: Workflow, module: "OVYXORA_AI" },
  { href: "/business/equipe", label: "Équipe", icon: Users },
  { href: "/business/branches", label: "Établissements", icon: Building2, gate: "branches" },
  { href: "/business/settings", label: "Paramètres", icon: Settings },
]

export function BusinessShell({
  user,
  activeOrganization,
  role,
  isOwner,
  organizations,
  canViewBranches = false,
  children,
}: BusinessShellProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [switching, startSwitching] = useTransition()

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.module && !activeOrganization.activeModules.includes(item.module)) return false
    if (item.gate === "branches" && !canViewBranches) return false
    return true
  })

  function switchOrganization(organizationId: string) {
    if (organizationId === activeOrganization.id) return
    startSwitching(async () => {
      await setActiveOrganizationAction(organizationId)
      window.location.reload()
    })
  }

  const navContent = (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {visibleItems.map((item) => {
        const Icon = item.icon
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)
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
      <Badge variant="amber" className="ml-auto text-[10px] uppercase">
        {activeOrganization.plan}
      </Badge>
    </div>
  )

  const orgSwitcher = (
    <div className="px-3 py-3">
      <Menu
        align="start"
        trigger={
          <span
            className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
            aria-disabled={switching}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-white">
              {activeOrganization.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold text-white">{activeOrganization.name}</span>
              <span className="text-[11px] text-slate-400">{MEMBER_ROLE_LABELS[role]}</span>
            </span>
            <ChevronsUpDown className="ml-auto size-3.5 shrink-0 text-slate-400" />
          </span>
        }
        className="w-64"
      >
        {organizations.length > 1 ? (
          <>
            <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Vos organisations
            </p>
            {organizations.map((organization) => (
              <MenuItem key={organization.id} onSelect={() => switchOrganization(organization.id)}>
                <ShieldCheck className="size-4 text-muted-foreground" />
                <span className={organization.id === activeOrganization.id ? "font-semibold" : ""}>
                  {organization.name}
                </span>
              </MenuItem>
            ))}
          </>
        ) : (
          <p className="px-4 py-2.5 text-xs text-muted-foreground">
            Vous ne gérez qu&apos;une seule organisation.
          </p>
        )}
        <MenuSeparator />
        <MenuItem onSelect={() => { window.location.href = "/onboarding" }}>
          <span className="text-sm font-medium">+ Créer une organisation</span>
        </MenuItem>
      </Menu>
    </div>
  )

  const userMenu = (
    <Menu
      trigger={
        <span className="flex items-center gap-2.5 rounded-full border border-border bg-card px-2 py-1.5 transition-colors hover:bg-muted">
          <Avatar name={user.name} src={user.avatarUrl} className="size-7" />
          <span className="hidden max-w-36 flex-col sm:flex">
            <span className="truncate text-xs font-semibold leading-tight">{user.name}</span>
            <span className="truncate text-[10px] leading-tight text-muted-foreground">{user.email}</span>
          </span>
        </span>
      }
      className="w-56"
    >
      <MenuItem onSelect={() => { window.location.href = "/connect" }}>
        <UsersRound className="size-4 text-muted-foreground" /> Mon espace Connect
      </MenuItem>
      <MenuSeparator />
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
        {orgSwitcher}
        {navContent}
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
            <p className="truncate text-sm font-semibold">{activeOrganization.name}</p>
            <p className="text-xs text-muted-foreground">
              Espace {isOwner ? "Propriétaire" : MEMBER_ROLE_LABELS[role]}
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
          {orgSwitcher}
          {navContent}
        </div>
      </Sheet>
    </div>
  )
}
