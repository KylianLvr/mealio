// Attendre le réseau avant la mise à jour du dimanche : à 19 h le Mac sort parfois
// de veille sans connexion, et la tâche abandonnait aussitôt pour toute la semaine.

/** Les attentes entre deux essais : rapprochées au réveil du Mac, puis toutes les 10 minutes pendant 2 heures. */
export const ATTENTES_RESEAU_MS = [15_000, 30_000, 60_000, ...Array<number>(12).fill(600_000)]

/**
 * Rend vrai dès que « joignable » réussit, faux si tous les essais ont échoué.
 * Un essai qui lève une erreur compte comme un échec.
 */
export async function attendreReseau(
  joignable: () => Promise<boolean>,
  pause: (ms: number) => Promise<unknown>,
  attentes: number[] = ATTENTES_RESEAU_MS,
): Promise<boolean> {
  for (let essai = 0; ; essai++) {
    if (await joignable().catch(() => false)) return true
    const attente = attentes[essai]
    if (attente === undefined) return false
    await pause(attente)
  }
}
