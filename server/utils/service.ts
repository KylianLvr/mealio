// Le lien entre le site et la logique : ouvre le fichier de base de données
// une seule fois et lance les actualisations (recettes, puis prix du magasin) en tâche de fond.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { type Base, familleDe, lireMagasinChoisi, ouvrirBase, semerEstimations, semerPlacard } from './base'
import { ESTIMATIONS_DE_DEPART, PLACARD_DE_DEPART } from './frais'
import {
  actualiserCatalogue, actualiserCatalogueDelhaize, lireEtatCatalogue, lireEtatCatalogueDelhaize,
} from './catalogue'
import { ADRESSE_DELHAIZE, NOM_OPERATION } from './delhaize'
import { type Outils, actualiserReserve, doitActualiser, lireDerniereActualisation } from './reserve'

let base: Base | null = null

/**
 * Le dossier des données : MEALIO_DONNEES s'il est donné (l'app installée y met
 * le dossier standard du système), sinon « data » dans le dossier courant.
 */
export const dossierDonnees = () => process.env.MEALIO_DONNEES || join(process.cwd(), 'data')

/** La base du site : le fichier mealio.db du dossier des données, créé au premier lancement. */
export function laBase(): Base {
  if (!base) {
    const dossier = dossierDonnees()
    mkdirSync(dossier, { recursive: true })
    base = ouvrirBase(join(dossier, 'mealio.db'))
    semerEstimations(base, ESTIMATIONS_DE_DEPART, new Date())
    semerPlacard(base, PLACARD_DE_DEPART, new Date())
  }
  return base
}

type Etape = 'recettes' | 'prix' | 'delhaize'

const avancement = {
  enCours: false,
  /** Ce qui est en train d'être lu : les recettes HelloFresh, les prix Aldi ou les prix Delhaize. */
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
    prix: familleDe(lireMagasinChoisi(laBase())) === 'delhaize' ? lireEtatCatalogueDelhaize(laBase()) : lireEtatCatalogue(laBase()),
    magasin: lireMagasinChoisi(laBase()),
  }
}

async function telecharger(adresse: string): Promise<string> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(30_000) })
  if (!reponse.ok) throw new Error(`${new URL(adresse).hostname} a répondu ${reponse.status}`)
  return reponse.text()
}

/**
 * Pose une question de recherche à Delhaize, comme le fait sa propre page
 * « Rechercher ». L'en-tête avec le nom de l'opération est celui que son
 * serveur demande à toute requête ; aucune protection n'est contournée.
 */
async function chercherDelhaize(corps: string): Promise<string> {
  const reponse = await fetch(ADRESSE_DELHAIZE, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-apollo-operation-name': NOM_OPERATION },
    body: corps,
    signal: AbortSignal.timeout(30_000),
  })
  if (!reponse.ok) throw new Error(`delhaize.be a répondu ${reponse.status}`)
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
  // On ne lit que les prix du magasin choisi : Aldi (qui sert aussi pour Colruyt) ou Delhaize.
  const delhaize = familleDe(lireMagasinChoisi(laBase())) === 'delhaize'
  const etatPrix = delhaize ? lireEtatCatalogueDelhaize(laBase()) : lireEtatCatalogue(laBase())
  const prixDus = forcer || doitActualiser(etatPrix.derniereActualisation, maintenant)
  if (!recettesDues && !prixDus) return etatReserve()

  Object.assign(avancement, { enCours: true, nouvelles: 0, erreur: null })
  const travail = async () => {
    if (recettesDues) {
      const bilan = await actualiserReserve(laBase(), outilsPour('recettes'))
      avancement.nouvelles = bilan.nouvelles + bilan.autresSites.jow + bilan.autresSites.marmiton
      semerPlacard(laBase(), PLACARD_DE_DEPART, new Date())
    }
    if (prixDus && delhaize) {
      const { telecharger: _inutile, ...outils } = outilsPour('delhaize')
      await actualiserCatalogueDelhaize(laBase(), { ...outils, chercher: chercherDelhaize })
    } else if (prixDus) {
      await actualiserCatalogue(laBase(), outilsPour('prix'))
    }
  }
  travail()
    .catch((erreur) => { avancement.erreur = erreur instanceof Error ? erreur.message : String(erreur) })
    .finally(() => Object.assign(avancement, { enCours: false, etape: null }))
  return etatReserve()
}
