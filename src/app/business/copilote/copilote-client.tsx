"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Send, Sparkles } from "lucide-react"
import { askCopilotAction } from "@/lib/actions/copilot"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

/**
 * OVYXORA — Chat du copilote OVYXORA AI : messages utilisateur et réponses
 * RBAC, prompts rapides pré-configurés par rôle, indicateur de traitement.
 */

interface ChatMessage {
  id: string
  author: "user" | "copilot"
  text: string
}

interface CopilotChatProps {
  organizationId: string
  organizationName: string
  roleLabel: string
  userName: string
  quickPrompts: string[]
}

let messageCounter = 0

export function CopilotChat({
  organizationId,
  organizationName,
  roleLabel,
  userName,
  quickPrompts,
}: CopilotChatProps) {
  const router = useRouter()
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      author: "copilot",
      text: `Bonjour ${userName.split(" ")[0]} ! Je suis le copilote OVYXORA AI de ${organizationName}. Je réponds uniquement avec les données autorisées par votre rôle. Posez-moi une question ou choisissez une suggestion ci-dessous.`,
    },
  ])
  const [input, setInput] = useState("")
  const [pending, startTransition] = useTransition()
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages])

  function send(text: string) {
    const clean = text.trim()
    if (!clean || pending) return
    messageCounter += 1
    const userMessage: ChatMessage = { id: `u-${messageCounter}`, author: "user", text: clean }
    setMessages((current) => [...current, userMessage])
    setInput("")

    startTransition(async () => {
      const response = await askCopilotAction({ organizationId, message: clean })
      messageCounter += 1
      if (response.error) {
        setMessages((current) => [
          ...current,
          { id: `e-${messageCounter}`, author: "copilot", text: response.error ?? "Erreur du copilote." },
        ])
      } else if (response.answer) {
        setMessages((current) => [
          ...current,
          { id: `a-${messageCounter}`, author: "copilot", text: response.answer ?? "" },
        ])
        router.refresh()
      }
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <Sparkles className="size-5 text-amber-500" />
            Copilote OVYXORA AI
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Assistant de {organizationName} — cloisonnement strict par rôle.
          </p>
        </div>
        <Badge variant="amber">Rôle : {roleLabel}</Badge>
      </div>

      <Card>
        <CardContent className="flex max-h-[26rem] min-h-[18rem] flex-col gap-3 overflow-y-auto py-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.author === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                  message.author === "user"
                    ? "rounded-br-md bg-[#172554] text-white"
                    : "rounded-bl-md border border-border bg-muted/70 text-foreground"
                }`}
              >
                {message.text}
              </div>
            </div>
          ))}
          {pending ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex size-5 items-center justify-center rounded-full border border-amber-400">
                <Sparkles className="size-3 text-amber-500 animate-pulse" />
              </span>
              Le copilote consulte vos données autorisées…
            </div>
          ) : null}
          <div ref={bottomRef} />
        </CardContent>
      </Card>

      {quickPrompts.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={pending}
              onClick={() => send(prompt)}
              className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-amber-400/60 hover:text-foreground disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      ) : null}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          send(input)
        }}
        className="flex items-center gap-2"
      >
        <Input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Posez votre question au copilote…"
          maxLength={2000}
          disabled={pending}
          aria-label="Message pour le copilote"
        />
        <Button type="submit" disabled={pending || input.trim().length < 2} className="gap-2">
          <Send className="size-4" />
          Envoyer
        </Button>
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Cloisonnement des données</CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            Le copilote n&apos;a accès qu&apos;aux périmètres liés à votre rôle : les données
            financières restent invisibles pour les rôles non financiers, le recrutement pour les
            rôles non RH, et l&apos;agenda est filtré pour les prestataires (uniquement leurs
            rendez-vous). Chaque question est journalisée dans l&apos;audit pour la conformité.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  )
}
