"use client"

import * as React from "react"

/**
 * OVYXORA — Fournisseur de thème clair / sombre (classe `.dark` sur <html>).
 * La préférence est conservée dans localStorage ; le premier rendu est
 * aligné par le script anti-flash présent dans le layout racine.
 */

type Theme = "light" | "dark"

interface ThemeContextValue {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
})

export const THEME_STORAGE_KEY = "ovyxora-theme"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = React.useState<Theme>("light")

  React.useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    const initial: Theme = stored === "dark" ? "dark" : "light"
    setTheme(initial)
    document.documentElement.classList.toggle("dark", initial === "dark")
  }, [])

  const toggleTheme = React.useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "dark" ? "light" : "dark"
      document.documentElement.classList.toggle("dark", next === "dark")
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
      return next
    })
  }, [])

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return React.useContext(ThemeContext)
}

/** Script inline anti-flash exécuté avant l'hydratation. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='dark'){document.documentElement.classList.add('dark')}}catch(e){}})()`
