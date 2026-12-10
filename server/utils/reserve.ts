// La réserve de recettes : décide quand actualiser, va chercher le menu
// HelloFresh de la semaine, puis lit la fiche de chaque nouvelle recette.
import {
  type Base, ecrireReglage, enregistrerFiche, enregistrerMenu, enregistrerRecetteWeb, lireReglage, recettesConnues,
  recettesDeLaSemaine, recettesSansIngredients,
} from './base'
import { extraireFiche, extraireMenu } from './hellofresh'
import { type Source, identifiantWeb, liensJow, liensMarmiton, lireRecetteWeb, recetteConvient } from './recettes-web'

export const ADRESSE_MENU = 'https://www.hellofresh.be/menus?locale=fr-BE'
const CLE_DERNIERE = 'reserve.derniere_actualisation'
const CLE_SEMAINE = 'reserve.semaine'

/**
 * Ajoute la langue à l'adresse d'une recette. Sans elle, HelloFresh sert
 * certaines fiches en néerlandais.
 */
export function adresseFiche(url: string): string {
  const adresse = new URL(url)
  adresse.searchParams.set('locale', 'fr-BE')
  return adresse.toString()
}

/** Le début de la semaine Mealio qui contient cette date (le dimanche précédent, 18 h). */
export function debutDeSemaine(date: Date): Date {
  // La semaine Mealio commence le dimanche à 18 h : c'est l'heure de la mise à
  // jour automatique, pour que tout soit prêt pour les courses de la semaine.
  const dimanche = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 18)
  dimanche.setDate(dimanche.getDate() - dimanche.getDay())
  if (dimanche > date) dimanche.setDate(dimanche.getDate() - 7)
  return dimanche
}

/** Vrai si la réserve n'a jamais été actualisée, ou pas encore cette semaine. */
export function doitActualiser(derniere: string | null, maintenant: Date): boolean {
  if (!derniere) return true
  const date = new Date(derniere)
  if (Number.isNaN(date.getTime())) return true
  return date < debutDeSemaine(maintenant)
}

export interface Outils {
  /** Télécharge une page et rend son texte. Remplacé par un faux dans les tests. */
  telecharger: (adresse: string) => Promise<string>
  /** Attente entre deux pages, pour ne pas surcharger HelloFresh. */
  pause: (millisecondes: number) => Promise<void>
  maintenant: () => Date
  /** Appelé après chaque fiche, pour suivre l'avancement. */
  suivi?: (faits: number, total: number) => void
  /** Tirage au hasard (entre 0 et 1), remplacé par un tirage fixe dans les tests. */
  hasard?: () => number
}

/** Combien de recettes de chaque autre site ajouter chaque semaine, et combien de pages lire au plus pour les trouver. */
/**
 * Jow et Marmiton ne sont plus ajoutés à la liste (choix du 10 décembre 2026 : on reste
 * sur HelloFresh, revisité quand un ingrédient est trop précis). Le code reste prêt.
 */
export const AUTRES_SITES_ACTIFS = false
export const PAR_SOURCE = 25
export const PAGES_MAX_PAR_SOURCE = 45
export const ADRESSE_JOW = 'https://jow.fr/sitemap.xml'
/** Les plats principaux de Marmiton sont rangés sur des pages numérotées (1 à 30 environ). */
export const adresseMarmiton = (page: number) =>
  `https://www.marmiton.org/recettes/index/categorie/plat-principal/${page > 1 ? page : ''}`
const CLE_ECARTEES = 'reserve.recettes_ecartees'

export interface Bilan {
  semaine: string | null
  nouvelles: number
  fichesLues: number
  fichesEnEchec: number
  /** Recettes ajoutées depuis les autres sites, par site. */
  autresSites: Record<Source, number>
}

function melanger<T>(liste: T[], hasard: () => number): T[] {
  const copie = [...liste]
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1))
    ;[copie[i], copie[j]] = [copie[j]!, copie[i]!]
  }
  return copie
}

/** Les adresses de recettes d'un site, dans le désordre. */
async function adressesDe(source: Source, outils: Outils, hasard: () => number): Promise<string[]> {
  if (source === 'jow') return melanger(liensJow(await outils.telecharger(ADRESSE_JOW)), hasard)
  // Trois pages de plats Marmiton tirées au hasard, pour changer chaque semaine.
  const pages = melanger(Array.from({ length: 30 }, (_, i) => i + 1), hasard).slice(0, 3)
  const liens: string[] = []
  for (const page of pages) {
    try {
      liens.push(...liensMarmiton(await outils.telecharger(adresseMarmiton(page))))
    } catch {
      // une page de liste qui échoue : on fait avec les autres
    }
  }
  return melanger([...new Set(liens)], hasard)
}

/**
 * Ajoute à la semaine des recettes Jow et Marmiton : des plats du quotidien,
 * simples et bien notés, jamais vus. Celles qui ne conviennent pas sont retenues
 * pour ne pas relire leur page. Si la semaine en a déjà assez (actualisation
 * relancée), on n'en ajoute pas.
 */
export async function ajouterAutresSites(
  base: Base, semaine: string, outils: Outils, delaiMs = 1500,
): Promise<Record<Source, number>> {
  const hasard = outils.hasard ?? Math.random
  const ecartees = new Set<string>(JSON.parse(lireReglage(base, CLE_ECARTEES) ?? '[]'))
  const dejaLa = recettesDeLaSemaine(base, semaine)
  const ajoutees: Record<Source, number> = { jow: 0, marmiton: 0 }

  for (const source of ['jow', 'marmiton'] as const) {
    const manquent = PAR_SOURCE - [...dejaLa].filter((id) => id.startsWith(`${source}:`)).length
    if (manquent <= 0) continue
    let adresses: string[]
    try {
      adresses = await adressesDe(source, outils, hasard)
    } catch {
      continue // le site ne répond pas : on réessaiera à la prochaine actualisation
    }
    const connues = recettesConnues(base, source)
    const aLire = adresses.filter((url) => {
      const id = identifiantWeb(source, url)
      return !connues.has(id) && !ecartees.has(id)
    })
    let lues = 0
    for (const url of aLire) {
      if (ajoutees[source] >= manquent || lues >= PAGES_MAX_PAR_SOURCE) break
      await outils.pause(delaiMs)
      lues++
      try {
        const recette = lireRecetteWeb(await outils.telecharger(url), source, url)
        if (recette && recetteConvient(recette)) {
          enregistrerRecetteWeb(base, recette, semaine, outils.maintenant())
          ajoutees[source]++
        } else {
          ecartees.add(identifiantWeb(source, url))
        }
      } catch {
        // page en échec : elle pourra être retentée une autre semaine
      }
    }
  }
  ecrireReglage(base, CLE_ECARTEES, JSON.stringify([...ecartees]))
  return ajoutees
}

/**
 * Actualise la réserve : une page pour le menu, puis une page par recette
 * dont on ne connaît pas encore les ingrédients. Une fiche qui échoue est
 * simplement retentée à la prochaine actualisation.
 */
export async function actualiserReserve(base: Base, outils: Outils, delaiMs = 1500): Promise<Bilan> {
  const menu = extraireMenu(await outils.telecharger(ADRESSE_MENU))
  const nouvelles = enregistrerMenu(base, menu)

  const aLire = recettesSansIngredients(base)
  let fichesLues = 0
  let fichesEnEchec = 0
  for (const [position, recette] of aLire.entries()) {
    if (position > 0) await outils.pause(delaiMs)
    try {
      const fiche = extraireFiche(await outils.telecharger(adresseFiche(recette.url)))
      if (fiche) {
        enregistrerFiche(base, recette.id, fiche, outils.maintenant())
        fichesLues++
      } else {
        fichesEnEchec++
      }
    } catch {
      fichesEnEchec++
    }
    outils.suivi?.(position + 1, aLire.length)
  }

  const autresSites = AUTRES_SITES_ACTIFS && menu.semaine
    ? await ajouterAutresSites(base, menu.semaine, outils, delaiMs)
    : { jow: 0, marmiton: 0 }

  ecrireReglage(base, CLE_DERNIERE, outils.maintenant().toISOString())
  if (menu.semaine) ecrireReglage(base, CLE_SEMAINE, menu.semaine)
  return { semaine: menu.semaine, nouvelles, fichesLues, fichesEnEchec, autresSites }
}

export function lireDerniereActualisation(base: Base) {
  return { derniereActualisation: lireReglage(base, CLE_DERNIERE), semaine: lireReglage(base, CLE_SEMAINE) }
}
