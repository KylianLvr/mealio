// Libellés des semaines HelloFresh (« 2026-W50 ») pour l'écran.
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/** Le lundi d'une semaine ISO (« 2026-W50 » → lundi 7 décembre 2026), ou null si illisible. */
export function lundiDeLaSemaine(semaine: string): Date | null {
  const morceaux = /^(\d{4})-W(\d{1,2})$/.exec(semaine)
  if (!morceaux) return null
  const annee = Number(morceaux[1])
  const numero = Number(morceaux[2])
  // Le 4 janvier est toujours dans la semaine 1.
  const quatreJanvier = new Date(Date.UTC(annee, 0, 4))
  const lundi = new Date(quatreJanvier)
  lundi.setUTCDate(4 - ((quatreJanvier.getUTCDay() + 6) % 7) + (numero - 1) * 7)
  return lundi
}

/**
 * Les dates du menu, comme HelloFresh les affiche : du samedi au vendredi
 * (« 2026-W50 » → « du 5 au 11 déc. », comme « Menu du 5 déc. au 11 déc. »).
 */
export function libelleSemaine(semaine: string): string {
  const lundi = lundiDeLaSemaine(semaine)
  if (!lundi) return semaine
  const samedi = new Date(lundi)
  samedi.setUTCDate(lundi.getUTCDate() - 2)
  const vendredi = new Date(lundi)
  vendredi.setUTCDate(lundi.getUTCDate() + 4)
  const memeMois = samedi.getUTCMonth() === vendredi.getUTCMonth()
  const debut = memeMois ? `${samedi.getUTCDate()}` : `${samedi.getUTCDate()} ${MOIS[samedi.getUTCMonth()]}`
  return `du ${debut} au ${vendredi.getUTCDate()} ${MOIS[vendredi.getUTCMonth()]}`
}
