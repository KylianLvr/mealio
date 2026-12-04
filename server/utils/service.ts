// Le lien entre le site et la logique : ouvre le fichier de base de données
// une seule fois et lance les actualisations (recettes, puis prix) en tâche de fond.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { type Base, ouvrirBase, semerEstimations, semerPlacard } from './base'
import { ESTIMATIONS_DE_DEPART, PLACARD_DE_DEPART } from './frais'
import { actualiserCatalogue, lireEtatCatalogue } from './catalogue'
import { type Outils, actualiserReserve, doitActualiser, lireDerniereActualisation } from './reserve'

let base: Base | null = null

/** La base du site : le fichier data/mealio.db, créé au premier lancement. */
export function laBase(): Base {
  if (!base) {
    const dossier = join(process.cwd(), 'data')
    mkdirSync(dossier, { recursive: true })
    base = ouvrirBase(join(dossier, 'mealio.db'))
    semerEstimations(base, ESTIMATIONS_DE_DEPART, new Date())
    semerPlacard(base, PLACARD_DE_DEPART, new Date())
  }
  return base
}

type Etape = 'recettes' | 'prix'

const avancement = {
  enCours: false,
  /** Ce qui est en train d'être lu : les recettes HelloFresh ou les prix Aldi. */
  etape: null as Etape | null,
  faits: 0,
  total: 0,
  nouvelles: 0,
  erreur: null as string | null,
}

export function etatReserve() {
  return {
    ...avancement,
    ...lireDerniereActualisation(laBase()),
    prix: lireEtatCatalogue(laBase()),
  }
}

async function telecharger(adresse: string): Promise<string> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(30_000) })
  if (!reponse.ok) throw new Error(`${new URL(adresse).hostname} a répondu ${reponse.status}`)
  return reponse.text()
}

function outilsPour(etape: Etape): Outils {
  Object.assign(avancement, { etape, faits: 0, total: 0 })
  return {
    telecharger,
    pause: (ms) => new Promise((suite) => setTimeout(suite, ms)),
    maintenant: () => new Date(),
    suivi: (faits, total) => Object.assign(avancement, { faits, total }),
  }
}

/**
 * Lance ce qui est dû cette semaine (ou tout, si on force), sans attendre la
 * fin : la première lecture complète prend plusieurs minutes.
 */
export function lancerActualisation(forcer: boolean) {
  if (avancement.enCours) return etatReserve()

  const maintenant = new Date()
  const recettesDues = forcer || doitActualiser(lireDerniereActualisation(laBase()).derniereActualisation, maintenant)
  const prixDus = forcer || doitActualiser(lireEtatCatalogue(laBase()).derniereActualisation, maintenant)
  if (!recettesDues && !prixDus) return etatReserve()

  Object.assign(avancement, { enCours: true, nouvelles: 0, erreur: null })
  const travail = async () => {
    if (recettesDues) {
      const bilan = await actualiserReserve(laBase(), outilsPour('recettes'))
      avancement.nouvelles = bilan.nouvelles
      semerPlacard(laBase(), PLACARD_DE_DEPART, new Date())
    }
    if (prixDus) await actualiserCatalogue(laBase(), outilsPour('prix'))
  }
  travail()
    .catch((erreur) => { avancement.erreur = erreur instanceof Error ? erreur.message : String(erreur) })
    .finally(() => Object.assign(avancement, { enCours: false, etape: null }))
  return etatReserve()
}
