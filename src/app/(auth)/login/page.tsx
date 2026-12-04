import { LoginForm } from "@/app/(auth)/login/login-form"

/**
 * OVYXORA — Page de connexion (composant serveur).
 * Le paramètre « next » est résolu côté serveur puis transmis au formulaire
 * client, ce qui évite l'usage de useSearchParams() hors limite Suspense.
 */

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const rawNext = typeof params.next === "string" ? params.next : ""
  // Sécurité : uniquement des chemins internes (jamais d'URL externe).
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : ""

  return <LoginForm nextPath={nextPath} />
}
