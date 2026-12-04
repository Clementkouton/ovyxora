import { NextResponse, type NextRequest } from "next/server"
import { AUTH_COOKIE_NAME, verifySessionToken } from "@/lib/security/token"

/**
 * ===========================================================================
 * OVYXORA — Garde de routes (Edge Middleware)
 * ---------------------------------------------------------------------------
 * Contrôle léger basé uniquement sur le JWT (aucune requête base de données) :
 *  - les pages d'authentification redirigent vers l'espace de l'utilisateur
 *    déjà connecté ;
 *  - /onboarding et /business/* exigent une session BUSINESS_USER ;
 *  - /connect/* exige une session CONNECT_USER.
 * Les vérifications fines (appartenance, permissions, modules) restent dans
 * les pages et actions serveur via session.ts / rbac.ts.
 * ===========================================================================
 */

/** Pages accessibles uniquement aux visiteurs non connectés. */
const GUEST_ONLY_ROUTES = new Set(["/login", "/register", "/forgot-password"])

/** Espace réservé aux comptes Business (onboarding + console d'administration). */
function isBusinessRoute(pathname: string): boolean {
  return pathname === "/onboarding" || pathname.startsWith("/business")
}

/** Espace réservé aux comptes Connect (candidats & clients finaux). */
function isConnectRoute(pathname: string): boolean {
  return pathname === "/connect" || pathname.startsWith("/connect/")
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value ?? null
  const session = token ? await verifySessionToken(token) : null

  // 1. Utilisateur connecté : pas de retour sur les pages invités.
  if (session && GUEST_ONLY_ROUTES.has(pathname)) {
    const target = session.globalRole === "BUSINESS_USER" ? "/business/dashboard" : "/connect"
    return NextResponse.redirect(new URL(target, request.url))
  }

  // 2. Zones protégées : session obligatoire.
  const needsSession = isBusinessRoute(pathname) || isConnectRoute(pathname)
  if (needsSession) {
    if (!session) {
      const loginUrl = new URL("/login", request.url)
      loginUrl.searchParams.set("next", pathname)
      return NextResponse.redirect(loginUrl)
    }

    // 3. Cloisonnement strict des deux espaces.
    if (isBusinessRoute(pathname) && session.globalRole !== "BUSINESS_USER") {
      return NextResponse.redirect(new URL("/connect", request.url))
    }
    if (isConnectRoute(pathname) && session.globalRole !== "CONNECT_USER") {
      return NextResponse.redirect(new URL("/business/dashboard", request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    // Tout sauf : API, assets Next, favicon et images statiques.
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt)$).*)",
  ],
}
