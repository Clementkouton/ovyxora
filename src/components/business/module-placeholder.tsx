import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

/**
 * OVYXORA — Écran d'accueil transitoire d'un module.
 * Chaque module reçoit son interface complète dans les lots suivants
 * (LOT 3 : équipe & paramètres — LOT 4 : Talent AI — LOT 5 : CashFlow AI —
 * LOT 6 : BooklyPro & copilote). Le garde d'accès reste déjà actif.
 */

interface ModulePlaceholderProps {
  icon: LucideIcon
  title: string
  tagline: string
  bulletPoints: string[]
  lot: string
}

export function ModulePlaceholder({ icon: Icon, title, tagline, bulletPoints, lot }: ModulePlaceholderProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="size-6" />
        </span>
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{tagline}</p>
        </div>
        <Badge variant="amber" className="ml-auto">
          {lot}
        </Badge>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 py-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            L&apos;accès à ce module est déjà sécurisé par votre rôle et votre organisation. Les
            fonctionnalités suivantes arrivent avec les prochains lots de déploiement :
          </p>
          <ul className="flex flex-col gap-2">
            {bulletPoints.map((point) => (
              <li key={point} className="flex items-start gap-2 text-sm text-foreground">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
                {point}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
