// Coût d'une recette : ce que coûte la part RÉELLEMENT utilisée de chaque
// produit (100 g d'un pot de 250 g = 40 % de son prix). Le compte en paquets
// entiers, lui, se fera au niveau du menu de la semaine, où un même pot peut
// servir à plusieurs recettes.
import type { Produit } from './base'

/** « ok » : calcul direct. « approximatif » : il a fallu supposer un poids ou une équivalence. */
export type Fiabilite = 'ok' | 'approximatif'

/** Unités de poids, converties en kilos. */
const EN_KILOS: Record<string, number> = { g: 0.001, kg: 1, pincée: 0.0005 }
/** Unités de volume, converties en litres. Une cuillère à soupe = 15 ml, à café = 5 ml. */
const EN_LITRES: Record<string, number> = { ml: 0.001, cl: 0.01, l: 1, cs: 0.015, cc: 0.005 }
/** Poids supposé d'une unité quand le produit ne le précise pas (en grammes). */
const POIDS_SUPPOSE_G: Record<string, number> = { pièce: 150, tranche: 20, boule: 125, sachet: 5, bouquet: 20, brin: 2 }

export interface Quantite {
  quantite: number | null
  unite: string | null
}

/**
 * Coût de la quantité demandée, d'après le prix du produit. Rend null quand
 * le produit n'a aucun prix utilisable.
 */
export function coutLigne(ligne: Quantite, produit: Produit): { cout: number, fiabilite: Fiabilite } | null {
  // « À votre convenance » (sel, poivre) : pas de quantité, donc pas de coût.
  if (ligne.quantite === null) return { cout: 0, fiabilite: 'ok' }

  const { prix, prixDeBase, uniteDeBase } = produit
  const auPoidsOuVolume = prixDeBase !== null && (uniteDeBase === 'kg' || uniteDeBase === 'l')
  const paquetEntier = () => (prix !== null ? { cout: ligne.quantite! * prix, fiabilite: 'approximatif' as const } : null)
  const unite = ligne.unite ?? ''

  // La recette donne un poids ou un volume.
  if (unite in EN_KILOS || unite in EN_LITRES) {
    const estUnPoids = unite in EN_KILOS
    const mesure = ligne.quantite * (estUnPoids ? EN_KILOS[unite]! : EN_LITRES[unite]!)
    if (auPoidsOuVolume) {
      // Poids contre litre (ou l'inverse) : on suppose qu'un litre pèse un kilo.
      const memeNature = estUnPoids === (uniteDeBase === 'kg')
      return { cout: mesure * prixDeBase, fiabilite: memeNature ? 'ok' : 'approximatif' }
    }
    if (uniteDeBase === 'pièce' && prixDeBase !== null && produit.poidsPieceG) {
      return { cout: (mesure * 1000 / produit.poidsPieceG) * prixDeBase, fiabilite: 'approximatif' }
    }
    // Produit vendu au paquet sans prix au kilo : on compte un paquet.
    return prix !== null ? { cout: prix, fiabilite: 'approximatif' } : null
  }

  // La recette compte des unités : pièces, sachets, tranches, ou rien (« 1 Concentré de tomate »).
  if (uniteDeBase === 'pièce' && prixDeBase !== null) return { cout: ligne.quantite * prixDeBase, fiabilite: 'ok' }
  if (auPoidsOuVolume) {
    const poids = produit.poidsPieceG ?? POIDS_SUPPOSE_G[unite]
    if (poids) {
      return { cout: ligne.quantite * (poids / 1000) * prixDeBase, fiabilite: produit.poidsPieceG ? 'ok' : 'approximatif' }
    }
  }
  return paquetEntier()
}

export interface LigneRecette extends Quantite {
  brut: string
  nom: string
}

/**
 * D'où vient le produit d'une ligne : « valide » (tu l'as choisi), « provisoire »
 * (meilleure proposition du site, pas encore validée), « placard » (hors budget)
 * ou « manquant » (aucun produit trouvé).
 */
export type Statut = 'valide' | 'provisoire' | 'placard' | 'manquant'

export interface Choix {
  statut: Statut
  produit: Produit | null
}

export interface LigneChiffree {
  brut: string
  nom: string
  statut: Statut
  produit: Produit | null
  cout: number | null
  fiabilite: Fiabilite | null
}

export interface RecetteChiffree {
  /** Coût estimé pour le nombre de personnes demandé, arrondi au centime. */
  total: number
  /** Lignes sans prix : le total est sous-estimé d'autant. */
  manquants: number
  /** Lignes au produit provisoire ou au calcul approximatif. */
  incertains: number
  lignes: LigneChiffree[]
}

const auCentime = (montant: number) => Math.round(montant * 100) / 100

/**
 * Chiffre une recette pour un nombre de personnes. Les quantités de la recette
 * valent pour `portions` personnes et sont adaptées en proportion.
 */
export function chiffrerRecette(
  lignes: LigneRecette[], portions: number, personnes: number, choisir: (nom: string) => Choix,
): RecetteChiffree {
  const facteur = portions > 0 ? personnes / portions : 1
  let total = 0
  let manquants = 0
  let incertains = 0
  const chiffrees = lignes.map((ligne): LigneChiffree => {
    const { statut, produit } = choisir(ligne.nom)
    if (statut === 'placard') return { brut: ligne.brut, nom: ligne.nom, statut, produit: null, cout: 0, fiabilite: 'ok' }

    const resultat = produit ? coutLigne({ quantite: ligne.quantite === null ? null : ligne.quantite * facteur, unite: ligne.unite }, produit) : null
    if (!resultat) {
      // Sans quantité (« à votre convenance »), l'absence de produit ne fausse pas le total.
      if (ligne.quantite !== null) manquants++
      return { brut: ligne.brut, nom: ligne.nom, statut: 'manquant', produit: null, cout: null, fiabilite: null }
    }
    total += resultat.cout
    if (resultat.cout > 0 && (statut === 'provisoire' || resultat.fiabilite === 'approximatif')) incertains++
    return { brut: ligne.brut, nom: ligne.nom, statut, produit, cout: auCentime(resultat.cout), fiabilite: resultat.fiabilite }
  })
  return { total: auCentime(total), manquants, incertains, lignes: chiffrees }
}
