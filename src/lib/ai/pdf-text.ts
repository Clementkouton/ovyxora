/**
 * ===========================================================================
 * OVYXORA — Extracteur de texte PDF (CV candidats)
 * ---------------------------------------------------------------------------
 * Utilise le build legacy de pdfjs-dist en runtime Node. Le texte extrait
 * alimente le moteur d'analyse Talent AI ; en cas d'échec (PDF scanné ou
 * corrompu), la fonction retourne une chaîne vide et l'analyse bascule sur
 * la lettre de motivation et le profil du candidat.
 * ===========================================================================
 */

export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")

    // Worker désactivé : extraction synchronisée dans le runtime Node.
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: false,
      isEvalSupported: false,
    }).promise

    const pageTexts: string[] = []
    const maxPages = Math.min(doc.numPages, 12)
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const pageText = content.items
        .map((item) => (typeof item === "object" && item !== null && "str" in item ? String((item as { str?: unknown }).str ?? "") : ""))
        .filter((text) => text.length > 0)
        .join(" ")
      pageTexts.push(pageText)
      await page.cleanup()
    }
    await doc.destroy()

    return pageTexts
      .join("\n")
      .replace(/\s{3,}/g, "  ")
      .trim()
      .slice(0, 20000)
  } catch (error) {
    console.error("[OVYXORA TALENT] Extraction du texte PDF impossible :", error)
    return ""
  }
}
