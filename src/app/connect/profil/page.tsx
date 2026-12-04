import { redirect } from "next/navigation"
import { FileCheck2, FileWarning, GraduationCap, Phone, Mail, CalendarDays } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { formatDate } from "@/lib/format"
import { Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * OVYXORA — Profil Connect (consultation).
 * L'édition complète (téléversement de CV, compétences) arrive au LOT 7
 * avec les offres publiques ; les données affichées sont réelles.
 */

export const metadata = { title: "Mon profil" }

export default async function ConnectProfilePage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?next=/connect/profil")
  }

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true, phone: true, cvUrl: true, skills: true, createdAt: true, emailVerified: true },
  })
  if (!profile) {
    redirect("/login")
  }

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
        <Avatar name={profile.name} className="size-14 text-lg" />
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{profile.name}</h1>
          <Badge variant={profile.emailVerified ? "success" : "warning"}>
            {profile.emailVerified ? "E-mail vérifié" : "E-mail non vérifié"}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Informations du compte</CardTitle>
          <CardDescription>Vos coordonnées, visibles par les organisations que vous contactez.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm">
            <Mail className="size-4 text-muted-foreground" /> {profile.email}
          </p>
          <p className="flex items-center gap-2 text-sm">
            <Phone className="size-4 text-muted-foreground" /> {profile.phone || "Non renseigné"}
          </p>
          <p className="flex items-center gap-2 text-sm">
            <CalendarDays className="size-4 text-muted-foreground" /> Membre depuis le {formatDate(profile.createdAt)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="size-4 text-primary" /> Dossier candidat
          </CardTitle>
          <CardDescription>CV principal et compétences.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm">
            {profile.cvUrl ? (
              <>
                <FileCheck2 className="size-4 text-emerald-600" />
                CV principal enregistré — visible par les recruteurs.
              </>
            ) : (
              <>
                <FileWarning className="size-4 text-amber-600" />
                Aucun CV téléversé — le dépôt de candidatures en reste impacté.
              </>
            )}
          </p>
          <div>
            <p className="mb-2 text-sm font-medium">Compétences</p>
            {skills.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune compétence renseignée pour le moment.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <Badge key={skill} variant="navy">
                    {skill}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            La modification du profil (téléversement de CV, compétences) sera disponible avec les
            offres publiques de OVYXORA Connect.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
