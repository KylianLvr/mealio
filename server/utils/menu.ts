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
 * Envie du jour, en euros : un petit écart tiré au hasard pour chaque recette.
 * C'est ce qui fait qu'un nouveau clic sur « Recomposer » donne un autre menu,
 * sans jamais prendre le pas sur le budget ni beaucoup sur le gaspillage.
 */
const ENVIE_MAX = 5

/**
 * Note d'un menu, à rendre la plus petite possible : dépasser le budget coûte
 * très cher, puis on cherche à laisser le moins possible dans les paquets, à
 * l'envie du jour près.
 */
function noter(menu: string[], achats: ListeAchats, budget: number, envie: Map<string, number>): number {
  const depassement = Math.max(0, achats.total - budget)
  const gout = menu.reduce((somme, id) => somme + (envie.get(id) ?? 0), 0)
  return depassement * 100 + (achats.total - achats.totalUtilise) + gout
}

/** Améliore un menu en remplaçant une recette à la fois tant que la note baisse. */
function ameliorer(
  depart: string[], fixes: number, reserve: Candidat[], evaluer: (ids: string[]) => ListeAchats, budget: number,
  envie: Map<string, number>,
): { menu: string[], achats: ListeAchats, note: number } {
  let menu = depart
  let achats = evaluer(menu)
  let note = noter(menu, achats, budget, envie)
  for (let tour = 0; tour < 4; tour++) {
    let ameliore = false
    for (let place = fixes; place < menu.length; place++) {
      for (const candidat of reserve) {
        if (menu.includes(candidat.id)) continue
        const essai = [...menu]
        essai[place] = candidat.id
        const achatsEssai = evaluer(essai)
        const noteEssai = noter(essai, achatsEssai, budget, envie)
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
  return { menu, achats, note }
}

/** Nombre de points de départ au hasard essayés, en plus du départ « les moins chères d'abord ». */
const DEPARTS_AU_HASARD = 3

/**
 * Compose un menu. Essaie plusieurs points de départ (les recettes les moins
 * chères, puis des tirages au hasard), améliore chacun en remplaçant une
 * recette à la fois, et garde le meilleur. Si aucun menu ne tient dans le
 * budget, rend le moins cher trouvé, avec `dansLeBudget` à faux.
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
  const envie = new Map(reserve.map((c) => [c.id, tirer() * ENVIE_MAX]))

  const evaluer = (ids: string[]) => calculerAchats(ids.map((id) => parId.get(id)!), demande.personnes, choisir)

  // Départ « économe » : les recettes qui coûtent le moins seules, paquets entiers compris.
  const prixSeule = new Map(reserve.map((c) => [c.id, evaluer([c.id]).total]))
  const economes = [...reserve].sort((a, b) => prixSeule.get(a.id)! - prixSeule.get(b.id)!)
  const departs = [economes.slice(0, aChoisir)]
  for (let i = 0; i < DEPARTS_AU_HASARD; i++) departs.push(melanger(reserve, tirer).slice(0, aChoisir))

  let meilleur: ReturnType<typeof ameliorer> | null = null
  for (const depart of departs) {
    const essai = ameliorer([...gardees, ...depart.map((c) => c.id)], gardees.length, reserve, evaluer, demande.budget, envie)
    if (!meilleur || essai.note < meilleur.note - 1e-9) meilleur = essai
  }
  const { menu, achats } = meilleur!
  return { recettes: menu, achats, dansLeBudget: achats.total <= demande.budget + 1e-9 }
}
