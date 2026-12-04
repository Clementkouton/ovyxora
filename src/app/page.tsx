import Link from "next/link"
import { ArrowRight, CalendarCheck, Sparkles, TrendingUp, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { MODULE_METADATA, type ModuleType } from "@/lib/rbac-core"

/**
 * OVYXORA — Page d'accueil publique (vitrine compacte).
 * La landing complète (pricing détaillé, témoignages, FAQ) est livrée au LOT 7.
 */

const MODULE_ICONS: Record<ModuleType, typeof Users> = {
  TALENT_AI: Users,
  CASHFLOW_AI: TrendingUp,
  BOOKLY_PRO: CalendarCheck,
  OVYXORA_AI: Sparkles,
}

const MODULE_BADGE_VARIANTS: Record<ModuleType, "navy" | "amber" | "info" | "success"> = {
  TALENT_AI: "navy",
  CASHFLOW_AI: "success",
  BOOKLY_PRO: "info",
  OVYXORA_AI: "amber",
}

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col bg-background text-foreground">
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#0f172a] text-white">
        <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-96 rounded-full bg-blue-800/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-24 top-24 size-96 rounded-full bg-amber-500/20 blur-3xl" />

        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500 font-extrabold text-[#0f172a] shadow-lg shadow-amber-500/30">
              O
            </span>
            <span className="text-lg font-extrabold tracking-widest">
              OVY<span className="text-amber-400">XORA</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" asChild className="text-slate-200 hover:bg-white/10 hover:text-white">
              <Link href="/login">Se connecter</Link>
            </Button>
            <Button asChild className="bg-amber-500 text-[#0f172a] hover:bg-amber-400">
              <Link href="/register">Créer un compte</Link>
            </Button>
          </div>
        </header>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-24 pt-16 text-center sm:pb-28 sm:pt-24">
          <Badge variant="amber" className="mb-5 px-3 py-1 text-xs">
            Plan Freemium disponible — 0 FCFA
          </Badge>
          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Recrutez, facturez et orchestrez vos rendez-vous{" "}
            <span className="bg-gradient-to-r from-amber-400 to-amber-200 bg-clip-text text-transparent">
              dans une seule plateforme
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            OVYXORA réunit quatre modules intelligents pour les entreprises : recrutement augmenté
            par l&apos;IA, facturation et trésorerie, prise de rendez-vous en ligne et copilote
            conversationnel. Choisissez vos modules, gardez le contrôle total de vos données.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-11 bg-amber-500 px-7 text-[#0f172a] hover:bg-amber-400">
              <Link href="/register">
                Démarrer gratuitement <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-11 border-white/25 bg-white/5 px-7 text-slate-100 hover:bg-white/10 hover:text-white"
            >
              <Link href="/login">J&apos;ai déjà un compte</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Modules */}
      <section className="mx-auto w-full max-w-6xl px-6 py-16 sm:py-20">
        <div className="text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Quatre modules, un seul abonnement</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
            Activez uniquement ce dont votre entreprise a besoin aujourd&apos;hui, puis élargissez
            quand vous voulez — vos données restent connectées entre modules.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {(Object.keys(MODULE_METADATA) as ModuleType[]).map((moduleKey) => {
            const meta = MODULE_METADATA[moduleKey]
            const Icon = MODULE_ICONS[moduleKey]
            return (
              <Card key={moduleKey} className="border-border/70 transition-shadow hover:shadow-lg">
                <CardContent className="flex flex-col gap-3 p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-primary/5 text-primary">
                      <Icon className="size-5" />
                    </span>
                    <Badge variant={MODULE_BADGE_VARIANTS[moduleKey]}>{meta.label}</Badge>
                  </div>
                  <h3 className="text-lg font-semibold">{meta.tagline}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{meta.description}</p>
                  <ul className="mt-1 flex flex-col gap-1.5">
                    {meta.gains.map((gain) => (
                      <li key={gain} className="flex items-start gap-2 text-sm text-foreground/80">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
                        {gain}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* CTA final */}
      <section className="border-t bg-muted/50">
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 px-6 py-14 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Prêt à structurer votre entreprise ?</h2>
          <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
            Créez votre organisation en trois étapes, invitez votre équipe et lancez votre premier
            module dès aujourd&apos;hui — sans engagement.
          </p>
          <Button asChild size="lg" className="h-11 px-7">
            <Link href="/register">
              Créer mon organisation <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="bg-[#0f172a] py-8 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} OVYXORA — La suite SaaS tout-en-un : Business &amp; Connect.
        <br />
        Talent AI · CashFlow AI · BooklyPro · OVYXORA AI
      </footer>
    </div>
  )
}
