// Coût d'une recette : ce que coûte la part RÉELLEMENT utilisée de chaque
// produit (100 g d'un pot de 250 g = 40 % de son prix). Le compte en paquets
// entiers se fait au niveau du menu de la semaine (voir achats.ts), où un même
// pot peut servir à plusieurs recettes.
import type { Produit } from './base'

/** « ok » : calcul direct. « approximatif » : il a fallu supposer un poids ou une équivalence. */
export type Fiabilite = 'ok' | 'approximatif'

/** Unités de poids, converties en kilos. */
const EN_KILOS: Record<string, number> = { g: 0.001, kg: 1, pincée: 0.0005 }
/** Unités de volume, converties en litres. Une cuillère à soupe = 15 ml, à café = 5 ml. */
const EN_LITRES: Record<string, number> = { ml: 0.001, cl: 0.01, l: 1, cs: 0.015, cc: 0.005 }
/** Poids supposé d'une unité quand le produit ne le précise pas (en grammes). */
const POIDS_SUPPOSE_G: Record<string, number> = { pièce: 150, tranche: 20, boule: 125, sachet: 5, bouquet: 20, brin: 2, tube: 25 }

export interface Quantite {
  quantite: number | null
  unite: string | null
}

export type UniteDeBase = 'kg' | 'l' | 'pièce'
/** « paquet » : le produit n'a qu'un prix au paquet, on compte donc en (fractions de) paquets. */
export type UniteBesoin = UniteDeBase | 'paquet'

const estUneUniteDeBase = (unite: string | null): unite is UniteDeBase => unite === 'kg' || unite === 'l' || unite === 'pièce'

/**
 * Ce que contient un paquet, dans l'unité de base du produit : « 500 g » → 0,5 kg.
 * Déduit du prix (paquet ÷ prix au kilo) quand c'est possible, sinon lu sur
 * l'étiquette (« 2 x 250 g », « 75 cl », « 6 pcs »). Rend null si on ne sait pas.
 */
export function taillePaquet(produit: Produit): { valeur: number, unite: UniteDeBase } | null {
  if (produit.prix !== null && produit.prixDeBase !== null && produit.prixDeBase > 0 && estUneUniteDeBase(produit.uniteDeBase)) {
    return { valeur: produit.prix / produit.prixDeBase, unite: produit.uniteDeBase }
  }
  const etiquette = (produit.conditionnement ?? '').toLowerCase().replace(/,/g, '.')
  const mesure = /(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/.exec(etiquette)
  if (mesure) {
    const unite = mesure[3]!
    const facteur = unite in EN_KILOS ? EN_KILOS[unite]! : EN_LITRES[unite]!
    return { valeur: Number(mesure[1] ?? 1) * Number(mesure[2]) * facteur, unite: unite in EN_KILOS ? 'kg' : 'l' }
  }
  const pieces = /(\d+)\s*(?:pcs|pce|pièces?)\b/.exec(etiquette)
  return pieces ? { valeur: Number(pieces[1]), unite: 'pièce' } : null
}

export interface Besoin {
  quantite: number
  unite: UniteBesoin
  fiabilite: Fiabilite
}

/**
 * La quantité de produit qu'une ligne de recette demande, dans l'unité où le
 * produit est vendu. Rend null quand le produit n'a aucun prix utilisable.
 */
export function besoinLigne(ligne: Quantite, produit: Produit): Besoin | null {
  const { prix, prixDeBase, uniteDeBase } = produit
  const aUnPrixDeBase = prixDeBase !== null && estUneUniteDeBase(uniteDeBase)
  if (!aUnPrixDeBase && prix === null) return null

  // « À votre convenance » (sel, poivre) : pas de quantité, donc rien à compter.
  if (ligne.quantite === null) return { quantite: 0, unite: aUnPrixDeBase ? uniteDeBase as UniteDeBase : 'paquet', fiabilite: 'ok' }

  const unite = ligne.unite ?? ''
  const auPoidsOuVolume = aUnPrixDeBase && uniteDeBase !== 'pièce'

  // La recette donne un poids ou un volume.
  if (unite in EN_KILOS || unite in EN_LITRES) {
    const estUnPoids = unite in EN_KILOS
    const mesure = ligne.quantite * (estUnPoids ? EN_KILOS[unite]! : EN_LITRES[unite]!)
    if (auPoidsOuVolume) {
      // Poids contre litre (ou l'inverse) : on suppose qu'un litre pèse un kilo.
      const memeNature = estUnPoids === (uniteDeBase === 'kg')
      return { quantite: mesure, unite: uniteDeBase as UniteDeBase, fiabilite: memeNature ? 'ok' : 'approximatif' }
    }
    if (aUnPrixDeBase && produit.poidsPieceG) {
      return { quantite: mesure * 1000 / produit.poidsPieceG, unite: 'pièce', fiabilite: 'approximatif' }
    }
    if (prix === null) return null
    // Produit vendu au paquet sans prix au kilo : une fraction du paquet si on connaît sa taille, sinon un paquet.
    const taille = taillePaquet(produit)
    if (taille && taille.unite !== 'pièce' && taille.valeur > 0) {
      const memeNature = estUnPoids === (taille.unite === 'kg')
      return { quantite: mesure / taille.valeur, unite: 'paquet', fiabilite: memeNature ? 'ok' : 'approximatif' }
    }
    return { quantite: 1, unite: 'paquet', fiabilite: 'approximatif' }
  }

  // La recette compte des unités : pièces, sachets, tranches, ou rien (« 1 Concentré de tomate »).
  if (aUnPrixDeBase && uniteDeBase === 'pièce') return { quantite: ligne.quantite, unite: 'pièce', fiabilite: 'ok' }
  // « 5 Gyozas » et un paquet « Gyozas, 5 pcs » : on compte les pièces du paquet.
  const piecesParPaquet = (unite === '' || unite === 'pièce') && prix !== null
    ? Number(/(\d+)\s*(?:pcs|pce|pièces)\b/i.exec(`${produit.nom} ${produit.conditionnement ?? ''}`)?.[1] ?? 0)
    : 0
  if (piecesParPaquet > 1) return { quantite: ligne.quantite / piecesParPaquet, unite: 'paquet', fiabilite: 'approximatif' }
  if (auPoidsOuVolume) {
    // Sans unité (« 1 cuisse de poulet ») : une pièce de poids moyen.
    let poids = produit.poidsPieceG ?? POIDS_SUPPOSE_G[unite || 'pièce']
    // « 1 Concentré de tomate » et une boîte de 70 g : une unité ne dépasse pas un paquet entier.
    const paquet = !produit.poidsPieceG && unite === '' && prix !== null ? taillePaquet(produit) : null
    if (poids && paquet && paquet.unite === 'kg' && paquet.valeur > 0) poids = Math.min(poids, paquet.valeur * 1000)
    if (poids) {
      return { quantite: ligne.quantite * poids / 1000, unite: uniteDeBase as UniteDeBase, fiabilite: produit.poidsPieceG ? 'ok' : 'approximatif' }
    }
  }
  // Vendu au paquet dont on connaît le poids : « 8 boulettes » ne font pas 8 barquettes.
  const taille = prix !== null ? taillePaquet(produit) : null
  const poidsSuppose = unite ? POIDS_SUPPOSE_G[unite] : undefined
  if (taille && taille.unite === 'kg' && taille.valeur > 0 && poidsSuppose) {
    return { quantite: ligne.quantite * poidsSuppose / 1000 / taille.valeur, unite: 'paquet', fiabilite: 'approximatif' }
  }
  return prix !== null ? { quantite: ligne.quantite, unite: 'paquet', fiabilite: 'approximatif' } : null
}

/** Prix d'une unité de besoin : le paquet, ou le kilo, le litre, la pièce. */
export function prixUnitaire(unite: UniteBesoin, produit: Produit): number {
  return (unite === 'paquet' ? produit.prix : produit.prixDeBase) ?? 0
}

/** Coût de la quantité demandée, d'après le prix du produit. Rend null quand le produit n'a aucun prix utilisable. */
export function coutLigne(ligne: Quantite, produit: Produit): { cout: number, fiabilite: Fiabilite } | null {
  const besoin = besoinLigne(ligne, produit)
  return besoin ? { cout: besoin.quantite * prixUnitaire(besoin.unite, produit), fiabilite: besoin.fiabilite } : null
}

/**
 * Ajuste une ligne de recette avant le calcul quand la recette parle d'un
 * liquide préparé mais qu'on achète autre chose : « 150 ml de bouillon » se fait
 * avec des cubes (un cube de 10 g pour 500 ml), pas avec 150 g de cubes.
 */
export function normaliserLigne(nom: string, ligne: Quantite): Quantite {
  if (ligne.quantite === null || !/bouillon|fond de/i.test(nom)) return ligne
  const millilitres = ligne.unite === 'ml' ? ligne.quantite : ligne.unite === 'cl' ? ligne.quantite * 10 : ligne.unite === 'l' ? ligne.quantite * 1000 : null
  return millilitres === null ? ligne : { quantite: (millilitres / 500) * 10, unite: 'g' }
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
export type Statut = 'valide' | 'provisoire' | 'placard' | 'sans' | 'manquant'

export interface Choix {
  statut: Statut
  produit: Produit | null
  /** Vrai si le produit est un remplaçant (aucun produit au nom proche n'existait). */
  remplacant?: boolean
  /** Vrai si tu as dit ne pas l'avoir : à acheter même pour une petite dose de condiment. */
  aAcheter?: boolean
}

export interface LigneChiffree {
  brut: string
  nom: string
  /** Quantité adaptée au nombre de personnes demandé. */
  quantite: number | null
  unite: string | null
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

export const auCentime = (montant: number) => Math.round(montant * 100) / 100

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
    const quantite = ligne.quantite === null ? null : ligne.quantite * facteur
    const base = { brut: ligne.brut, nom: ligne.nom, quantite, unite: ligne.unite }
    // Au placard ou « je m'en passe » : rien à acheter, rien à compter.
    if (statut === 'placard' || statut === 'sans') return { ...base, statut, produit: null, cout: 0, fiabilite: 'ok' }

    const resultat = produit ? coutLigne(normaliserLigne(ligne.nom, { quantite, unite: ligne.unite }), produit) : null
    if (!resultat) {
      // Sans quantité (« à votre convenance »), l'absence de produit ne fausse pas le total.
      if (ligne.quantite !== null) manquants++
      return { ...base, statut: 'manquant', produit: null, cout: null, fiabilite: null }
    }
    total += resultat.cout
    if (resultat.cout > 0 && (statut === 'provisoire' || resultat.fiabilite === 'approximatif')) incertains++
    return { ...base, statut, produit, cout: auCentime(resultat.cout), fiabilite: resultat.fiabilite }
  })
  return { total: auCentime(total), manquants, incertains, lignes: chiffrees }
}
