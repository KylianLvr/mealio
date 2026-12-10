// Chiffrage : réunit les recettes de la base, tes choix de produits et le
// calcul de coût, pour donner le prix estimé de chaque recette.
import { lireAAcheter, lireRevisions,
  type Base, type RecetteReserve, lireStock, listerIngredientsDistincts, listerProduitsAvecPrix, listerRecettes,
} from './base'
import { type Choix, type LigneRecette, type RecetteChiffree, chiffrerRecette } from './cout'
import type { TypeRecette } from './hellofresh'
import { indexer, motsCles, proposer } from './rapprochement'
import { proposerRemplacants } from './remplacements'

type Rapprochements = {
  cle: string
  index: ReturnType<typeof indexer>
  propositions: Map<string, ReturnType<typeof proposer>>
  remplacants: Map<string, ReturnType<typeof proposerRemplacants>>
}
/** Par base ouverte : chercher un produit pour chaque ingrédient est lent, on ne le refait que si les produits ont changé. */
const memoire = new WeakMap<Base, Rapprochements>()

/**
 * L'index des produits et les propositions déjà calculées par ingrédient. Gardés d'une
 * demande à l'autre tant que les produits, leurs prix, tes corrections, le magasin et
 * l'écart Colruyt n'ont pas changé (sinon chaque page recalculait tout : 17 secondes).
 */
function rapprochementsDe(base: Base): Rapprochements {
  const cle = JSON.stringify([
    base.prepare('select count(*) as n, max(lu_le) as m from produits').get(),
    base.prepare('select count(*) as n, max(corrige_le) as m from corrections').get(),
    base.prepare("select group_concat(valeur, '|') as v from reglages where cle in ('semaine.magasin', 'colruyt.rapports')").get(),
  ])
  let connus = memoire.get(base)
  if (!connus || connus.cle !== cle) {
    connus = { cle, index: indexer(listerProduitsAvecPrix(base)), propositions: new Map(), remplacants: new Map() }
    memoire.set(base, connus)
  }
  return connus
}

/**
 * Prépare la fonction qui dit, pour un ingrédient, quel produit utiliser :
 * le placard d'abord, puis le produit que tu as validé, sinon la meilleure
 * proposition du site (provisoire), sinon rien.
 */
/** L'eau du robinet (« Eau pour les pommes de terre ») : jamais à acheter. Pas l'eau de coco ni l'eau gazeuse. */
export const estDeLEau = (nom: string) => /^eau\b(?! (de (coco|rose|fleur)|gazeuse|p[ée]tillante))/i.test(nom.trim())

export function preparerChoix(base: Base): (nom: string) => Choix {
  const { index, propositions, remplacants } = rapprochementsDe(base)
  // Les produits du garde-manger : à ressemblance proche, on préfère celui qu'on a déjà.
  const enStock = new Set(lireStock(base, new Date()).keys())
  const meilleur = <T extends { note: number, produit: { magasin: string, id: string } }>(liste: T[]): T | undefined =>
    liste.find((p) => enStock.has(`${p.produit.magasin}|${p.produit.id}`) && p.note >= (liste[0]?.note ?? 0) - 0.15) ?? liste[0]
  const connus = new Map(listerIngredientsDistincts(base).map((i) => [i.nom, i]))
  // Une huile ou un vinaigre introuvable (huile de sésame) : celle de ton placard fait l'affaire,
  // plutôt qu'acheter 2 litres d'une autre pour une cuillère.
  const famillesAuPlacard = new Set([...connus.values()].filter((i) => i.auPlacard).map((i) => motsCles(i.nom)[0]))
  const PAR_CELLE_DU_PLACARD = new Set(['huile', 'vinaigre'])
  const dejaCalcules = new Map<string, Choix>()
  const aAcheter = lireAAcheter(base)

  return (nom) => {
    let choix = dejaCalcules.get(nom)
    if (!choix) {
      const ingredient = connus.get(nom)
      if (ingredient?.auPlacard || estDeLEau(nom)) choix = { statut: 'placard', produit: null }
      else if (ingredient?.sansLui) choix = { statut: 'sans', produit: null }
      else if (ingredient?.lien) choix = { statut: 'valide', produit: ingredient.lien }
      else {
        const famille = motsCles(nom)[0] ?? ''
        let proposees = propositions.get(nom)
        if (!proposees) propositions.set(nom, proposees = proposer(nom, index, 5))
        const proposition = meilleur(proposees)
        if (!proposition && PAR_CELLE_DU_PLACARD.has(famille) && famillesAuPlacard.has(famille)) {
          choix = { statut: 'placard', produit: null }
          dejaCalcules.set(nom, choix)
          return choix
        }
        // Rien au nom proche : on prend le meilleur remplaçant (guanciale → lardons…).
        let remplacables = proposition ? [] : remplacants.get(nom)
        if (!remplacables) remplacants.set(nom, remplacables = proposerRemplacants(nom, index, 4))
        const remplacant = proposition ? undefined : meilleur(remplacables)
        choix = proposition
          ? { statut: 'provisoire', produit: proposition.produit }
          : remplacant
            ? { statut: 'provisoire', produit: remplacant.produit, remplacant: true }
            : { statut: 'manquant', produit: null }
      }
      if (choix.produit && aAcheter.has(`${choix.produit.magasin}|${choix.produit.id}`)) choix = { ...choix, aAcheter: true }
      dejaCalcules.set(nom, choix)
    }
    return choix
  }
}

/**
 * Les lignes d'ingrédients de toutes les recettes, rangées par recette. Une recette
 * revisitée donne ses ingrédients revisités, sauf si on demande les originales.
 */
export function lireLignesParRecette(base: Base, originales = false): Map<string, LigneRecette[]> {
  const parRecette = new Map<string, LigneRecette[]>()
  const lignes = base.prepare(
    'select recette_id, brut, nom, quantite, unite from ingredients order by recette_id, position',
  ).all() as any[]
  for (const l of lignes) {
    const liste = parRecette.get(l.recette_id) ?? []
    liste.push({ brut: l.brut, nom: l.nom, quantite: l.quantite, unite: l.unite })
    parRecette.set(l.recette_id, liste)
  }
  if (!originales) for (const [id, revision] of lireRevisions(base)) if (parRecette.has(id)) parRecette.set(id, revision.ingredients)
  return parRecette
}

export type RecetteAvecCout = RecetteReserve & { cout: Omit<RecetteChiffree, 'lignes'> }

/** Les recettes de la réserve avec leur coût estimé pour ce nombre de personnes. */
export function listerRecettesChiffrees(base: Base, personnes: number, type?: TypeRecette): RecetteAvecCout[] {
  const choisir = preparerChoix(base)
  const lignes = lireLignesParRecette(base)
  return listerRecettes(base, type).map((recette) => {
    const { total, manquants, incertains } = chiffrerRecette(lignes.get(recette.id) ?? [], recette.portions ?? 2, personnes, choisir)
    return { ...recette, cout: { total, manquants, incertains } }
  })
}

/** Le détail chiffré d'une recette, ligne par ligne. Rend null si la recette n'existe pas. */
export function chiffrerUneRecette(base: Base, recetteId: string, personnes: number, originale = false): RecetteChiffree | null {
  const recette = base.prepare('select portions from recettes where id = ?').get(recetteId) as { portions: number | null } | undefined
  if (!recette) return null
  const lignes = lireLignesParRecette(base, originale).get(recetteId) ?? []
  return chiffrerRecette(lignes, recette.portions ?? 2, personnes, preparerChoix(base))
}

/** Lit le nombre de personnes d'une demande : entre 1 et 12, 2 par défaut. */
export function lirePersonnes(valeur: unknown): number {
  const nombre = Math.round(Number(valeur))
  return Number.isFinite(nombre) && nombre >= 1 && nombre <= 12 ? nombre : 2
}
