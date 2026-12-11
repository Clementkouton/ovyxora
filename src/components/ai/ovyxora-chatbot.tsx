"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import {
  IconCopy,
  IconHistory,
  IconMessages,
  IconPlus,
  IconSend,
  IconSparkles,
  IconX,
} from "@tabler/icons-react"

/**
 * ===========================================================================
 * OVYXORA — Chatbot flottant « OVYXORA AI »
 * ---------------------------------------------------------------------------
 * Disponible sur toute la plateforme via le layout racine. Trois modes
 * contextuels (badge en en-tête) :
 *   - Guide Public        : visiteur du site marketing ;
 *   - Concierge Connect   : candidats & clients finaux ;
 *   - Copilote Business   : membres d'organisation (rôle affiché).
 * Le mode réel est déterminé côté serveur ; l'UI reflète la réponse.
 *
 * Persistance : conversations PostgreSQL Neon (reprise via historique),
 * identifiant local mémorisé par mode dans localStorage. Chips de suggestions
 * adaptées à l'URL courante, rendu Markdown léger, bouton « Copier » sur les
 * réponses et boutons d'action cliquables.
 * ===========================================================================
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatAction {
  label: string
  href: string
}

interface UiMessage {
  id: string
  author: "user" | "assistant"
  text: string
  actions?: ChatAction[]
}

interface ConversationSummary {
  id: string
  title: string
  contextMode: string
  messageCount: number
}

type Mode = "PUBLIC" | "CONNECT" | "BUSINESS"

let messageCounter = 0

// ---------------------------------------------------------------------------
// Suggestions rapides contextuelles (adaptables à l'URL courante)
// ---------------------------------------------------------------------------

function suggestionsForPath(pathname: string): string[] {
  const path = pathname.toLowerCase()
  if (path === "/pricing") {
    return ["Quel plan choisir ?", "Starter ou Business Pro ?", "Comment payer avec SasPay ?"]
  }
  if (path.startsWith("/business/cashflow") || path.startsWith("/business/finance")) {
    return ["Liste mes factures impayées", "Ma trésorerie prévisionnelle ?", "Rédige une relance courtoise"]
  }
  if (path.startsWith("/business/talent")) {
    return ["Compare les meilleurs candidats", "Combien de candidatures nouvelles ?", "Génère une fiche de poste"]
  }
  if (path.startsWith("/business/bookly")) {
    return ["Mes rendez-vous cette semaine ?", "Réservations en attente ?", "Qui sont mes prestataires ?"]
  }
  if (path.startsWith("/business")) {
    return ["Où en sont mes recrutements ?", "Mon chiffre d'affaires du mois ?", "Factures en retard ?"]
  }
  if (path.startsWith("/connect")) {
    return ["Où voir mes candidatures ?", "Mes réservations à venir ?", "Payer ma facture en ligne ?"]
  }
  if (path.startsWith("/emplois")) {
    return ["Comment postuler ?", "Comment optimiser mon CV ?"]
  }
  if (path.startsWith("/modules")) {
    return ["À quoi sert Talent AI ?", "BooklyPro, ça marche comment ?", "CashFlow AI pour ma facturation ?"]
  }
  if (path === "/" || path === "") {
    return ["Quels modules existe-t-il ?", "Comment fonctionne SasPay ?", "Quels sont vos tarifs ?"]
  }
  return ["Que peut faire OVYXORA AI ?", "Quels sont vos tarifs ?", "Créer un compte entreprise"]
}

// ---------------------------------------------------------------------------
// Rendu Markdown minimal (sans dépendance externe, sans innerHTML)
// ---------------------------------------------------------------------------

function renderInline(text: string, keyPrefix: string) {
  // Découpe sur **gras** et `code` uniquement — aucun HTML n'est injecté.
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={key} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      )
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code key={key} className="rounded bg-slate-100 px-1 py-0.5 text-[11px] font-semibold text-[#172554]">
          {token.slice(1, -1)}
        </code>
      )
    }
    return <span key={key}>{token}</span>
  })
}

function MarkdownContent({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n")
  const blocks: Array<{ type: "ul" | "ol" | "p" | "h"; items: string[] }> = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.length === 0) {
      blocks.push({ type: "p", items: [""] })
      continue
    }
    if (/^#{1,4}\s/.test(trimmed)) {
      blocks.push({ type: "h", items: [trimmed.replace(/^#{1,4}\s/, "")] })
      continue
    }
    if (/^[-·*]\s+/.test(trimmed)) {
      const last = blocks[blocks.length - 1]
      if (last?.type === "ul") {
        last.items.push(trimmed.replace(/^[-·*]\s+/, ""))
      } else {
        blocks.push({ type: "ul", items: [trimmed.replace(/^[-·*]\s+/, "")] })
      }
      continue
    }
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const last = blocks[blocks.length - 1]
      if (last?.type === "ol") {
        last.items.push(trimmed.replace(/^\d+[.)]\s+/, ""))
      } else {
        blocks.push({ type: "ol", items: [trimmed.replace(/^\d+[.)]\s+/, "")] })
      }
      continue
    }
    const last = blocks[blocks.length - 1]
    if (last?.type === "p" && last.items.length === 1 && last.items[0] === "") {
      blocks.pop()
    }
    blocks.push({ type: "p", items: [trimmed] })
  }

  return (
    <div className="space-y-1.5">
      {blocks.map((block, blockIndex) => {
        if (block.type === "ul") {
          return (
            <ul key={blockIndex} className="list-disc space-y-1 pl-4">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, `${blockIndex}-${itemIndex}`)}</li>
              ))}
            </ul>
          )
        }
        if (block.type === "ol") {
          return (
            <ol key={blockIndex} className="list-decimal space-y-1 pl-4">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, `${blockIndex}-${itemIndex}`)}</li>
              ))}
            </ol>
          )
        }
        if (block.type === "h") {
          return (
            <p key={blockIndex} className="font-bold">
              {renderInline(block.items[0] ?? "", `${blockIndex}-0`)}
            </p>
          )
        }
        const paragraph = block.items[0] ?? ""
        if (paragraph.length === 0) {
          return <div key={blockIndex} className="h-1" />
        }
        return <p key={blockIndex}>{renderInline(paragraph, `${blockIndex}-0`)}</p>
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Composant principal
// ---------------------------------------------------------------------------

export function OvyxoraChatbot() {
  const pathname = usePathname() ?? "/"

  // Le chatbot ne s'affiche pas pendant l'onboarding ni dans les documents imprimables.
  const hidden = pathname.startsWith("/onboarding") || pathname.startsWith("/facture/")
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>("PUBLIC")
  const [roleLabel, setRoleLabel] = useState<string | null>(null)
  const [history, setHistory] = useState<ConversationSummary[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const suggestions = useMemo(() => suggestionsForPath(pathname), [pathname])

  // Clé localStorage dépendante du mode détecté côté client.
  const clientMode: Mode = pathname.startsWith("/business") ? "BUSINESS" : pathname.startsWith("/connect") ? "CONNECT" : "PUBLIC"
  const storageKey = `ovyxora-chat-${clientMode}`

  const welcomeMessage = useMemo<UiMessage>(() => {
    if (clientMode === "BUSINESS") {
      return {
        id: "welcome",
        author: "assistant",
        text: "Bonjour ! Je suis le **copilote OVYXORA AI** de votre organisation. Je réponds uniquement avec les données que votre rôle est autorisé à consulter. Comment puis-je vous aider ?",
        actions: [
          { label: "Tableau de bord", href: "/business/dashboard" },
          { label: "Facturation", href: "/business/cashflow" },
        ],
      }
    }
    if (clientMode === "CONNECT") {
      return {
        id: "welcome",
        author: "assistant",
        text: "Bonjour ! Je suis votre **concierge OVYXORA Connect** : candidatures, réservations, factures — dites-moi ce dont vous avez besoin.",
        actions: [
          { label: "Offres d'emploi", href: "/emplois" },
          { label: "Mon espace", href: "/connect" },
        ],
      }
    }
    return {
      id: "welcome",
      author: "assistant",
      text: "Bonjour ! Je suis **OVYXORA AI**, votre guide sur la plateforme : modules Talent AI, CashFlow AI et BooklyPro, tarifs Business Pro et paiements SasPay (Mobile Money & cartes). Posez-moi votre question !",
      actions: [
        { label: "Découvrir les modules", href: "/modules" },
        { label: "Voir les tarifs", href: "/pricing" },
        { label: "Créer un compte", href: "/register" },
      ],
    }
  }, [clientMode])

  // Reprise de conversation locale au premier affichage du mode.
  useEffect(() => {
    if (!open) return
    setMode(clientMode)
    const stored = window.localStorage.getItem(storageKey)
    if (stored && stored !== conversationId) {
      fetch(`/api/ai/assistant?conversationId=${encodeURIComponent(stored)}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.conversation?.messages) && data.conversation.messages.length > 0) {
            setConversationId(data.conversation.id)
            setMessages(
              data.conversation.messages.map((message: { id: string; author: string; text: string; metadata?: { actions?: ChatAction[] } }) => ({
                id: message.id,
                author: message.author === "user" ? "user" : "assistant",
                text: message.text,
                actions: message.metadata?.actions,
              }))
            )
          } else {
            window.localStorage.removeItem(storageKey)
            setConversationId(null)
            setMessages([welcomeMessage])
          }
        })
        .catch(() => {
          setMessages([welcomeMessage])
        })
    } else if (messages.length === 0) {
      setMessages([welcomeMessage])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientMode, storageKey])

  // Chargement de l'historique (utilisateurs connectés uniquement).
  const refreshHistory = useCallback(() => {
    fetch("/api/ai/assistant")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.ok && Array.isArray(data.conversations)) {
          setHistory(data.conversations as ConversationSummary[])
        }
      })
      .catch(() => setHistory([]))
  }, [])

  useEffect(() => {
    if (open) {
      refreshHistory()
    }
  }, [open, refreshHistory])

  // Scroll automatique en bas.
  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
    }
  }, [messages, open, loading])

  async function send(text: string) {
    const clean = text.trim()
    if (clean.length < 2 || loading) return
    messageCounter += 1
    setMessages((current) => [...current, { id: `u-${messageCounter}`, author: "user", text: clean }])
    setInput("")
    setLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          conversationId: conversationId ?? undefined,
          page: pathname,
        }),
      })
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        conversationId?: string
        mode?: Mode
        role?: string
        answer?: string
        actions?: ChatAction[]
      } | null

      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "L'assistant n'a pas pu répondre. Réessayez.")
        return
      }

      messageCounter += 1
      setConversationId(data.conversationId ?? null)
      if (data.conversationId) {
        window.localStorage.setItem(storageKey, data.conversationId)
      }
      setMode(data.mode ?? clientMode)
      setRoleLabel(data.role ?? null)
      setMessages((current) => [
        ...current,
        { id: `a-${messageCounter}`, author: "assistant", text: data.answer ?? "", actions: data.actions },
      ])
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau.")
    } finally {
      setLoading(false)
    }
  }

  function startNewConversation() {
    setConversationId(null)
    setMessages([welcomeMessage])
    setError(null)
    setHistoryOpen(false)
    window.localStorage.removeItem(storageKey)
  }

  async function loadConversation(id: string) {
    setHistoryOpen(false)
    try {
      const response = await fetch(`/api/ai/assistant?conversationId=${encodeURIComponent(id)}`)
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        conversation?: { id: string; messages: Array<{ id: string; author: string; text: string; metadata?: { actions?: ChatAction[] } }> }
      } | null
      if (data?.ok && data.conversation) {
        setConversationId(data.conversation.id)
        window.localStorage.setItem(storageKey, data.conversation.id)
        setMessages(
          data.conversation.messages.map((message) => ({
            id: message.id,
            author: message.author === "user" ? "user" : "assistant",
            text: message.text,
            actions: message.metadata?.actions,
          }))
        )
      }
    } catch {
      setError("Impossible de charger cette discussion.")
    }
  }

  if (hidden) {
    return null
  }

  const modeBadge =
    mode === "BUSINESS"
      ? `Copilote Business${roleLabel ? ` — ${roleLabel}` : ""}`
      : mode === "CONNECT"
        ? "Concierge Connect"
        : "Guide Public"

  return (
    <>
      {/* Bouton flottant — bulle bleu nuit, étincelle ambre */}
      <button
        type="button"
        aria-label="Ouvrir l'assistant OVYXORA AI"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="group fixed bottom-5 right-5 z-[60] flex size-14 items-center justify-center rounded-full bg-[#172554] shadow-xl shadow-[#172554]/40 transition-transform duration-300 hover:scale-105 sm:bottom-6 sm:right-6"
      >
        {open ? (
          <IconX className="size-6 text-[#F59E0B] transition-transform group-hover:rotate-90" stroke={2} />
        ) : (
          <IconSparkles className="size-6 animate-pulse text-[#F59E0B]" stroke={2} />
        )}
        {!open ? (
          <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-[#F59E0B] text-[9px] font-black text-white shadow">
            AI
          </span>
        ) : null}
      </button>

      {/* Fenêtre de chat — Popover desktop / Drawer mobile */}
      {open ? (
        <div
          role="dialog"
          aria-label="Assistant OVYXORA AI"
          className="fixed inset-x-0 bottom-0 z-[59] flex h-[82dvh] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[min(620px,80dvh)] sm:w-[26.5rem] sm:rounded-3xl"
        >
          {/* En-tête */}
          <div className="flex flex-col gap-2 bg-[#172554] px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <IconSparkles className="size-5 text-[#F59E0B]" stroke={2} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black tracking-wide text-white">
                    OVY<span className="text-[#F59E0B]">XORA</span> AI
                  </p>
                  <span className="inline-flex items-center rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {modeBadge}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Historique des discussions"
                  onClick={() => setHistoryOpen((current) => !current)}
                  className="rounded-lg p-2 text-amber-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <IconHistory className="size-4.5" stroke={2} />
                </button>
                <button
                  type="button"
                  aria-label="Nouvelle discussion"
                  onClick={startNewConversation}
                  className="rounded-lg p-2 text-amber-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <IconPlus className="size-4.5" stroke={2} />
                </button>
              </div>
            </div>

            {/* Sélecteur d'historique */}
            {historyOpen ? (
              <div className="max-h-40 overflow-y-auto rounded-xl bg-white/10 p-1.5">
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <IconPlus className="size-3.5 text-[#F59E0B]" stroke={2} />
                  Nouvelle discussion
                </button>
                {history.length === 0 ? (
                  <p className="px-2.5 py-2 text-[11px] text-slate-300">
                    Connectez-vous pour retrouver vos discussions sur tous vos appareils.
                  </p>
                ) : (
                  history.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => loadConversation(conversation.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/10 ${
                        conversation.id === conversationId ? "bg-white/10" : ""
                      }`}
                    >
                      <IconMessages className="size-3.5 shrink-0 text-[#F59E0B]" stroke={2} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-white">{conversation.title}</span>
                        <span className="text-[10px] text-slate-300">
                          {conversation.contextMode.toLowerCase()} · {conversation.messageCount} message(s)
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4">
            {messages.map((message) =>
              message.author === "user" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-[#172554] px-3.5 py-2.5 text-sm leading-relaxed text-white">
                    {message.text}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex justify-start">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 shadow-sm">
                    <MarkdownContent text={message.text} />
                    {message.actions && message.actions.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {message.actions.map((action) => (
                          <Link
                            key={action.href + action.label}
                            href={action.href}
                            onClick={() => setOpen(false)}
                            className="rounded-full border border-[#172554]/20 bg-[#172554]/[0.06] px-3 py-1.5 text-xs font-bold text-[#172554] transition-colors hover:border-[#F59E0B] hover:bg-[#F59E0B]/10 hover:text-[#d97706]"
                          >
                            {action.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                    {message.text.length > 120 ? (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(message.text)
                        }}
                        className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-[#172554]"
                        aria-label="Copier la réponse"
                      >
                        <IconCopy className="size-3.5" stroke={2} />
                        Copier
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            )}
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <IconSparkles className="size-4 animate-pulse text-[#F59E0B]" stroke={2} />
                OVYXORA AI consulte vos données autorisées…
              </div>
            ) : null}
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            ) : null}
          </div>

          {/* Suggestions rapides contextuelles */}
          <div className="border-t border-slate-100 bg-white px-4 pt-3">
            <div className="flex gap-1.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={loading}
                  onClick={() => send(suggestion)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#F59E0B]/60 hover:text-[#172554] disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* Saisie */}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void send(input)
            }}
            className="flex items-center gap-2 bg-white px-4 pb-4 pt-1"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Posez votre question…"
              maxLength={2000}
              disabled={loading}
              aria-label="Message pour OVYXORA AI"
              className="h-10 w-full rounded-full border border-slate-200 bg-slate-50 px-4 text-sm outline-none transition-colors focus:border-[#F59E0B] focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              aria-label="Envoyer"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#172554] text-white transition-all hover:bg-[#1e2f6e] disabled:opacity-50"
            >
              <IconSend className="size-4" stroke={2} />
            </button>
          </form>
        </div>
      ) : null}

      {/* Fermeture au clic extérieur (desktop) */}
      {open ? (
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[55] cursor-default bg-[#172554]/10 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
        />
      ) : null}
    </>
  )
}
