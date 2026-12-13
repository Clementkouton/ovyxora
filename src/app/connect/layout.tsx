import type { ReactNode } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CalendarCheck, FileText, LogOut, UserRound } from "lucide-react"
import { requireUser } from "@/lib/session"
import { Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Menu, MenuSeparator } from "@/components/ui/menu"
import { logoutAction } from "@/lib/actions/auth"

/**
 * ===========================================================================
 * OVYXORA — Coquille de l'espace Connect (candidats & clients finaux)
 * ---------------------------------------------------------------------------
 * Topbar claire et légère : brand, badge de profil, menu utilisateur.
 * Le middleware garantit déjà une session CONNECT_USER sur /connect/*.
 * ===========================================================================
 */

export default async function ConnectLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/connect")

  if (user.globalRole !== "CONNECT_USER") {
    redirect("/business/dashboard")
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/connect" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500 text-sm font-extrabold text-[#0f172a]">
              O
            </span>
            <span className="text-sm font-extrabold tracking-widest">
              OVY<span className="text-amber-500">XORA</span>
            </span>
          </Link>
          <Badge variant="amber" className="hidden sm:inline-flex">
            Espace Connect
          </Badge>

          <div className="ml-auto">
            <Menu
              trigger={
                <span className="flex items-center gap-2.5 rounded-full border border-border bg-card px-2 py-1.5 transition-colors hover:bg-muted">
                  <Avatar name={user.name} src={user.avatarUrl} className="size-7" />
                  <span className="hidden max-w-40 flex-col sm:flex">
                    <span className="truncate text-xs font-semibold leading-tight">{user.name}</span>
                    <span className="truncate text-[10px] leading-tight text-muted-foreground">{user.email}</span>
                  </span>
                </span>
              }
              className="w-56"
            >
              <p className="px-4 pb-2 pt-2 text-xs text-muted-foreground">
                Candidatures, rendez-vous et profil à partir d&apos;ici.
              </p>
              <MenuSeparator />
              <Link
                href="/connect"
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted"
              >
                <CalendarCheck className="size-4 text-muted-foreground" /> Accueil de mon espace
              </Link>
              <Link
                href="/connect/candidatures"
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted"
              >
                <FileText className="size-4 text-muted-foreground" /> Mes candidatures
              </Link>
              <Link
                href="/connect/rendez-vous"
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted"
              >
                <CalendarCheck className="size-4 text-muted-foreground" /> Mes rendez-vous
              </Link>
              <Link
                href="/connect/profil"
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted"
              >
                <UserRound className="size-4 text-muted-foreground" /> Mon profil
              </Link>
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
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">{children}</main>

      <footer className="border-t py-5 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} OVYXORA Connect — Trouvez l&apos;emploi et les services qui vous correspondent.
      </footer>
    </div>
  )
}
