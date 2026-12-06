"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { Building2, Eye, EyeOff, MailCheck, UserRound } from "lucide-react"
import { registerAction } from "@/lib/actions/auth"
import { INITIAL_AUTH_STATE, type InvitationProps } from "@/lib/actions/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { SubmitButton } from "@/app/(auth)/submit-button"

/**
 * OVYXORA — Création de compte (Business ou Connect).
 * La vérification par code OTP suit immédiatement l'inscription.
 * Lien d'invitation présent : le compte est forcé en Business, l'e-mail
 * de l'invité(e) est verrouillé et le rôle attendu est affiché.
 */

type AccountType = "BUSINESS_USER" | "CONNECT_USER"

const ACCOUNT_OPTIONS: Array<{
  value: AccountType
  title: string
  description: string
  icon: typeof Building2
}> = [
  {
    value: "BUSINESS_USER",
    title: "Entreprise",
    description: "Recrutement, facturation, rendez-vous",
    icon: Building2,
  },
  {
    value: "CONNECT_USER",
    title: "Candidat / Client",
    description: "Offres d'emploi et rendez-vous en ligne",
    icon: UserRound,
  },
]

export function RegisterForm({ invite }: { invite: InvitationProps | null }) {
  const [state, formAction] = useActionState(registerAction, INITIAL_AUTH_STATE)
  const [accountType, setAccountType] = useState<AccountType>("BUSINESS_USER")
  const [showPassword, setShowPassword] = useState(false)

  if (invite) {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            <MailCheck className="size-4 text-amber-600" />
            Invitation reçue de {invite.organizationName}
          </p>
          <p className="mt-1.5 text-muted-foreground">
            Créez votre compte OVYXORA BUSINESS avec l&apos;adresse{" "}
            <strong className="text-foreground">{invite.email}</strong> pour rejoindre cette
            organisation en tant que{" "}
            <Badge variant="amber" className="mx-0.5">
              {invite.roleLabel}
            </Badge>
            .
          </p>
        </div>

        <h1 className="text-xl font-bold sm:text-2xl">Créer votre compte</h1>

        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="accountType" value="BUSINESS_USER" />
          <input type="hidden" name="invite" value={invite.token} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nom complet</Label>
            <Input id="name" name="name" required minLength={2} maxLength={80} placeholder="Ex. Awa Diop" autoComplete="name" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Adresse e-mail (celle de votre invitation)</Label>
            <Input id="email" name="email" type="email" required value={invite.email} readOnly className="bg-muted" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">
              Téléphone <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
            </Label>
            <Input id="phone" name="phone" type="tel" maxLength={30} placeholder="+221 77 000 00 00" autoComplete="tel" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Mot de passe</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                placeholder="8 caractères minimum, 1 lettre et 1 chiffre"
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {state.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {state.error}
            </p>
          ) : null}

          <SubmitButton pendingLabel="Création du compte…">Créer mon compte et rejoindre l&apos;équipe</SubmitButton>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          Vous avez déjà un compte OVYXORA avec cette adresse ?{" "}
          <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Créer votre compte</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Rejoignez OVYXORA en moins de deux minutes. Un code de vérification vous sera envoyé par e-mail.
        </p>
      </div>

      {/* Type de compte */}
      <div className="grid grid-cols-2 gap-3">
        {ACCOUNT_OPTIONS.map((option) => {
          const Icon = option.icon
          const selected = accountType === option.value
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setAccountType(option.value)}
              className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition-all ${
                selected
                  ? "border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:bg-amber-500/10"
                  : "border-border bg-background hover:border-amber-400/60 hover:bg-muted"
              }`}
            >
              <Icon className={`size-5 ${selected ? "text-amber-600" : "text-muted-foreground"}`} />
              <span className="text-sm font-semibold">{option.title}</span>
              <span className="text-xs leading-snug text-muted-foreground">{option.description}</span>
            </button>
          )
        })}
      </div>

      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="accountType" value={accountType} />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Nom complet</Label>
          <Input id="name" name="name" required minLength={2} maxLength={80} placeholder="Ex. Awa Diop" autoComplete="name" />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse e-mail</Label>
          <Input id="email" name="email" type="email" required placeholder="vous@entreprise.com" autoComplete="email" />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="phone">
            Téléphone <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
          </Label>
          <Input id="phone" name="phone" type="tel" maxLength={30} placeholder="+221 77 000 00 00" autoComplete="tel" />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Mot de passe</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              placeholder="8 caractères minimum, 1 lettre et 1 chiffre"
              autoComplete="new-password"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {state.error}
          </p>
        ) : null}

        <SubmitButton pendingLabel="Création du compte…">Créer mon compte</SubmitButton>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Vous avez déjà un compte ?{" "}
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  )
}
