// Composition du menu de la semaine : choisir N recettes qui tiennent dans le
// budget (paquets entiers) en gaspillant le moins possible. « Gaspiller moins »
// revient à préférer les recettes qui partagent leurs paquets.
import { type ListeAchats, type RecetteACuisiner, calculerAchats } from './achats'
import type { Choix } from './cout'
import type { TypeRecette } from './hellofresh'

export interface Candidat extends RecetteACuisiner {
  type: TypeRecette
  /** Vrai si tous les ingrédients de la recette ont un prix. */
  complete: boolean
}

export interface Demande {
  budget: number
  personnes: number
  repas: number
  /** Types acceptés ; une liste vide les accepte tous. */
  types: TypeRecette[]
  /** Recettes à garder telles quelles (identifiants). */
  garder?: string[]
  /** Recettes à ne pas proposer (identifiants), par exemple celle qu'on remplace. */
  exclure?: string[]
  /** Change le tirage : une autre graine donne un autre menu. */
  graine: number
}

export interface MenuCompose {
  recettes: string[]
  achats: ListeAchats
  dansLeBudget: boolean
}

/** Petit générateur de hasard reproductible : la même graine donne toujours la même suite. */
export function hasard(graine: number): () => number {
  let etat = graine >>> 0
  return () => {
    etat = (etat + 0x6D2B79F5) >>> 0
    let t = etat
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function melanger<T>(liste: T[], tirer: () => number): T[] {
  const copie = [...liste]
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(tirer() * (i + 1))
    ;[copie[i], copie[j]] = [copie[j]!, copie[i]!]
  }
  return copie
}

/**
 * Note d'un menu, à rendre la plus petite possible : dépasser le budget coûte
 * très cher, puis on cherche à laisser le moins possible dans les paquets.
 */
function noter(achats: ListeAchats, budget: number): number {
  const depassement = Math.max(0, achats.total - budget)
  return depassement * 100 + (achats.total - achats.totalUtilise)
}

/**
 * Compose un menu. Part d'un tirage au hasard, puis remplace une recette à la
 * fois tant que le menu s'améliore. Si aucun menu ne tient dans le budget, rend
 * le moins cher trouvé, avec `dansLeBudget` à faux.
 */
export function composerMenu(candidats: Candidat[], demande: Demande, choisir: (nom: string) => Choix): MenuCompose {
  const tirer = hasard(demande.graine)
  const parId = new Map(candidats.map((c) => [c.id, c]))
  const gardees = (demande.garder ?? []).filter((id) => parId.has(id)).slice(0, demande.repas)
  const exclues = new Set([...(demande.exclure ?? []), ...gardees])

  let reserve = candidats.filter((c) => !exclues.has(c.id) && (demande.types.length === 0 || demande.types.includes(c.type)))
  const aChoisir = Math.max(0, demande.repas - gardees.length)
  // On ne propose une recette à l'ingrédient introuvable que s'il n'y a pas assez de recettes complètes.
  const completes = reserve.filter((c) => c.complete)
  if (completes.length >= aChoisir) reserve = completes
  reserve = melanger(reserve, tirer)

  const evaluer = (ids: string[]) => calculerAchats(ids.map((id) => parId.get(id)!), demande.personnes, choisir)

  let menu = [...gardees, ...reserve.slice(0, aChoisir).map((c) => c.id)]
  let achats = evaluer(menu)
  let note = noter(achats, demande.budget)

  for (let tour = 0; tour < 4; tour++) {
    let ameliore = false
    for (let place = gardees.length; place < menu.length; place++) {
      for (const candidat of reserve) {
        if (menu.includes(candidat.id)) continue
        const essai = [...menu]
        essai[place] = candidat.id
        const achatsEssai = evaluer(essai)
        const noteEssai = noter(achatsEssai, demande.budget)
        if (noteEssai < note - 1e-9) {
          menu = essai
          achats = achatsEssai
          note = noteEssai
          ameliore = true
        }
      }
    }
    if (!ameliore) break
  }

  return { recettes: menu, achats, dansLeBudget: achats.total <= demande.budget + 1e-9 }
}
