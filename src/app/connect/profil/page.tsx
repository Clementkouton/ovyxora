import { redirect } from "next/navigation"
import { GraduationCap, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { formatDate } from "@/lib/format"
import { getCommunicationPrefs } from "@/lib/connect-prefs"
import { Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ProfileAvatarForm,
  ProfileCvForm,
  ProfileIdentityForm,
  ProfilePasswordForm,
  ProfilePrefsForm,
  ProfileSkillsEditor,
} from "./profile-client"

/**
 * ===========================================================================
 * OVYXORA — Profil Connect éditable (Étape 6/6)
 * ---------------------------------------------------------------------------
 * Le candidat/client gère intégralement son dossier depuis OVYXORA Connect :
 * identité, photo facultative, CV principal, compétences, mot de passe et
 * préférences de communication (section 7 du cahier des charges). Toute
 * mutation passe par les Server Actions de src/lib/actions/connect.ts et est
 * journalisée dans AuditLog.
 * ===========================================================================
 */

export const metadata = { title: "Mon profil" }

export default async function ConnectProfilePage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?next=/connect/profil")
  }

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true, phone: true, avatarUrl: true, cvUrl: true, skills: true, createdAt: true, emailVerified: true },
  })
  if (!profile) {
    redirect("/login")
  }

  const prefs = await getCommunicationPrefs(user.id)

  let skills: string[] = []
  try {
    const parsed = JSON.parse(profile.skills)
    if (Array.isArray(parsed)) skills = parsed.map((skill) => String(skill))
  } catch {
    skills = []
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar name={profile.name} src={profile.avatarUrl} className="size-14 text-lg" />
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{profile.name}</h1>
          <Badge variant={profile.emailVerified ? "success" : "warning"}>
            {profile.emailVerified ? "E-mail vérifié" : "E-mail non vérifié"}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="size-4 text-primary" /> Informations personnelles
          </CardTitle>
          <CardDescription>
            Vos coordonnées, visibles par les organisations que vous contactez. Membre depuis le{" "}
            {formatDate(profile.createdAt)}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ProfileAvatarForm name={profile.name} avatarUrl={profile.avatarUrl} />
          <div className="border-t border-border" />
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="size-4" /> {profile.email} — l&apos;adresse e-mail est votre identifiant et ne peut pas
            être modifiée ici.
          </p>
          <ProfileIdentityForm name={profile.name} phone={profile.phone ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="size-4 text-primary" /> Dossier candidat
          </CardTitle>
          <CardDescription>CV principal et compétences — votre vitrine auprès des recruteurs.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ProfileCvForm cvUrl={profile.cvUrl} />
          <div className="border-t border-border" />
          <ProfileSkillsEditor skills={skills} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> Sécurité du compte
          </CardTitle>
          <CardDescription>
            Changez votre mot de passe en confirmant le mot de passe actuel (5 tentatives maximum par heure).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfilePasswordForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" /> Préférences de communication
          </CardTitle>
          <CardDescription>
            Choisissez les e-mails que vous souhaitez recevoir. Les notifications internes de votre espace restent
            actives.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfilePrefsForm booking={prefs.booking} application={prefs.application} />
        </CardContent>
      </Card>
    </div>
  )
}
