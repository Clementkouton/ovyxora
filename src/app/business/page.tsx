import { redirect } from "next/navigation"

/** OVYXORA — /business redirige vers le tableau de bord. */
export default function BusinessIndexPage() {
  redirect("/business/dashboard")
}
