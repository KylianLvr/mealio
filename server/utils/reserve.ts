// La réserve de recettes : décide quand actualiser, va chercher le menu
// HelloFresh de la semaine, puis lit la fiche de chaque nouvelle recette.
import {
  type Base, ecrireReglage, enregistrerFiche, enregistrerMenu, lireReglage, recettesSansIngredients,
} from './base'
import { extraireFiche, extraireMenu } from './hellofresh'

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
}

export interface Bilan {
  semaine: string | null
  nouvelles: number
  fichesLues: number
  fichesEnEchec: number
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

  ecrireReglage(base, CLE_DERNIERE, outils.maintenant().toISOString())
  if (menu.semaine) ecrireReglage(base, CLE_SEMAINE, menu.semaine)
  return { semaine: menu.semaine, nouvelles, fichesLues, fichesEnEchec }
}

export function lireDerniereActualisation(base: Base) {
  return { derniereActualisation: lireReglage(base, CLE_DERNIERE), semaine: lireReglage(base, CLE_SEMAINE) }
}
