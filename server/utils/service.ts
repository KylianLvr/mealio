// Le lien entre le site et la logique : ouvre le fichier de base de données
// une seule fois et lance l'actualisation de la réserve en tâche de fond.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { type Base, ouvrirBase } from './base'
import { type EtatReserve, actualiserReserve, doitActualiser, lireDerniereActualisation } from './reserve'

let base: Base | null = null

/** La base du site : le fichier data/mealio.db, créé au premier lancement. */
export function laBase(): Base {
  if (!base) {
    const dossier = join(process.cwd(), 'data')
    mkdirSync(dossier, { recursive: true })
    base = ouvrirBase(join(dossier, 'mealio.db'))
  }
  return base
}

const avancement = { enCours: false, faits: 0, total: 0, nouvelles: 0, erreur: null as string | null }

export function etatReserve(): EtatReserve {
  return { ...avancement, ...lireDerniereActualisation(laBase()) }
}

async function telecharger(adresse: string): Promise<string> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(30_000) })
  if (!reponse.ok) throw new Error(`HelloFresh a répondu ${reponse.status} pour ${adresse}`)
  return reponse.text()
}

/**
 * Lance l'actualisation si elle est due (ou si on la force), sans attendre
 * qu'elle se termine : elle prend deux à trois minutes la première fois.
 */
export function lancerActualisation(forcer: boolean): EtatReserve {
  const { derniereActualisation } = lireDerniereActualisation(laBase())
  const due = forcer || doitActualiser(derniereActualisation, new Date())
  if (avancement.enCours || !due) return etatReserve()

  Object.assign(avancement, { enCours: true, faits: 0, total: 0, nouvelles: 0, erreur: null })
  actualiserReserve(laBase(), {
    telecharger,
    pause: (ms) => new Promise((suite) => setTimeout(suite, ms)),
    maintenant: () => new Date(),
    suivi: (faits, total) => Object.assign(avancement, { faits, total }),
  })
    .then((bilan) => { avancement.nouvelles = bilan.nouvelles })
    .catch((erreur) => { avancement.erreur = erreur instanceof Error ? erreur.message : String(erreur) })
    .finally(() => { avancement.enCours = false })
  return etatReserve()
}
