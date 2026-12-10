// Les achats de la semaine : ce qu'il faut réellement acheter pour cuisiner un
// menu. Contrairement au coût d'une recette, on compte ici des PAQUETS ENTIERS,
// et un même paquet est partagé entre toutes les recettes qui l'utilisent.
import type { Produit } from './base'
import { estUnCondiment, seCongele } from './garde-manger'
import {
  type Choix, type Fiabilite, type LigneRecette, type UniteBesoin, auCentime, besoinLigne, normaliserLigne, prixUnitaire, taillePaquet,
} from './cout'

export interface RecetteACuisiner {
  id: string
  nom: string
  /** Nombre de personnes pour lequel les quantités sont données. */
  portions: number
  lignes: LigneRecette[]
}

export interface LigneAchat {
  produit: Produit
  /** Les ingrédients de recette que ce produit couvre. */
  ingredients: string[]
  /** Ce dont les recettes ont besoin, ingrédient par ingrédient (quantités additionnées si même unité). */
  besoins: { ingredient: string, quantite: number | null, unite: string | null }[]
  /** Les recettes du menu qui l'utilisent. */
  recettes: string[]
  /** Quantité totale nécessaire, dans l'unité où le produit est vendu. */
  besoin: number
  unite: UniteBesoin
  /** Nombre de paquets à acheter ; null pour un produit vendu au poids. */
  paquets: number | null
  /** Ce que tu paies en caisse. */
  cout: number
  /** Ce que valent les quantités réellement utilisées. */
  coutUtilise: number
  fiabilite: Fiabilite
  /** Vrai si le produit est une proposition du site, pas encore validée. */
  provisoire: boolean
  /** Vrai si c'est un remplaçant : aucun produit au nom proche n'existait. */
  remplacant: boolean
  /** Quantité prise dans ton garde-manger (restes des semaines passées), dans l'unité du besoin. */
  depuisStock: number
  /** Quantité qui restera après cuisine (garde-manger non utilisé + paquets entamés), dans l'unité du besoin. */
  resteApres: number
  /** Valeur de ce qui restera, en euros. */
  valeurReste: number
  /**
   * Petite dose d'un condiment (moins d'un quart du paquet) : sans doute déjà chez toi,
   * donc ni achetée ni comptée, sauf si tu dis ne pas l'avoir.
   */
  chezToi: boolean
  /** Vrai si on peut le racheter : tu as dit ne pas l'avoir. */
  aAcheter: boolean
  /** Viande ou poisson dont il restera une partie : à congeler. */
  aCongeler: boolean
  /** Vrai si le coût est l'achat minimum d'un produit frais estimé, et non la seule part utilisée. */
  minimum?: boolean
}

/** En dessous de cette part du paquet, un condiment est « sans doute chez toi ». */
export const PETITE_DOSE = 0.25

/**
 * Un produit frais qu'on n'a jamais acheté est estimé au kilo, mais il se vend au paquet :
 * on compte au moins un pot de 20 g pour une herbe (30 €/kg et plus), et 0,75 € pour un
 * fruit ou un légume (la médiane constatée sur un vrai panier Collect&Go).
 */
export const POT_HERBE_KG = 0.02
export const ACHAT_MINIMUM_FRAIS = 0.75
export const achatMinimum = (prixAuKilo: number) => auCentime(prixAuKilo >= 30 ? POT_HERBE_KG * prixAuKilo : ACHAT_MINIMUM_FRAIS)

/** Un reste au garde-manger : produit, quantité et unité (celle du besoin : kg, l, pièce ou paquet). */
export interface EntreeStock {
  produit: Produit
  quantite: number
  unite: UniteBesoin
}

/** Le garde-manger, rangé par produit (« magasin|id »). */
export type Stock = Map<string, EntreeStock>

export interface IngredientManquant {
  recette: string
  ingredient: string
}

export interface ListeAchats {
  lignes: LigneAchat[]
  /** Total à payer, paquets entiers. */
  total: number
  /** Valeur de ce qui est réellement utilisé. La différence avec le total, c'est ce qui reste dans les paquets. */
  totalUtilise: number
  /** Ingrédients sans produit ni prix : ils ne sont pas dans le total. */
  manquants: IngredientManquant[]
  /** Ingrédients que tu as au placard : ni achetés ni comptés. */
  placard: string[]
  /** Ingrédients dont tu as choisi de te passer. */
  sans: string[]
  /** Valeur totale des restes après cuisine : paquets entamés + garde-manger non utilisé. */
  valeurRestes: number
  /** Les restes du garde-manger que ce menu n'utilise pas. */
  stockNonUtilise: (EntreeStock & { valeur: number })[]
}

/** Calcule la liste d'achats d'un menu pour un nombre de personnes. */
export function calculerAchats(
  recettes: RecetteACuisiner[], personnes: number, choisir: (nom: string) => Choix, stock: Stock = new Map(),
): ListeAchats {
  const parProduit = new Map<string, LigneAchat>()
  const manquants: IngredientManquant[] = []
  const placard = new Set<string>()
  const sans = new Set<string>()

  for (const recette of recettes) {
    const facteur = recette.portions > 0 ? personnes / recette.portions : 1
    for (const ligne of recette.lignes) {
      const { statut, produit, remplacant, aAcheter } = choisir(ligne.nom)
      if (statut === 'placard') {
        placard.add(ligne.nom)
        continue
      }
      if (statut === 'sans') {
        sans.add(ligne.nom)
        continue
      }
      const besoin = produit
        ? besoinLigne(normaliserLigne(ligne.nom, { quantite: ligne.quantite === null ? null : ligne.quantite * facteur, unite: ligne.unite }), produit)
        : null
      if (!produit || !besoin) {
        if (ligne.quantite !== null) manquants.push({ recette: recette.nom, ingredient: ligne.nom })
        continue
      }
      // Sans quantité (« à votre convenance »), rien à acheter exprès.
      if (besoin.quantite === 0) continue

      const cle = `${produit.magasin}|${produit.id}`
      const achat = parProduit.get(cle) ?? {
        produit, ingredients: [], besoins: [], recettes: [], besoin: 0, unite: besoin.unite, paquets: null,
        cout: 0, coutUtilise: 0, fiabilite: 'ok' as Fiabilite, provisoire: false, remplacant: false,
        depuisStock: 0, resteApres: 0, valeurReste: 0, chezToi: false, aAcheter: false, aCongeler: false,
      }
      achat.besoin += besoin.quantite
      if (!achat.ingredients.includes(ligne.nom)) achat.ingredients.push(ligne.nom)
      const quantite = ligne.quantite === null ? null : ligne.quantite * facteur
      const deja = achat.besoins.find((b) => b.ingredient === ligne.nom && b.unite === ligne.unite)
      if (deja && deja.quantite !== null && quantite !== null) deja.quantite += quantite
      else if (!deja) achat.besoins.push({ ingredient: ligne.nom, quantite, unite: ligne.unite })
      if (!achat.recettes.includes(recette.nom)) achat.recettes.push(recette.nom)
      if (besoin.fiabilite === 'approximatif') achat.fiabilite = 'approximatif'
      if (statut === 'provisoire') achat.provisoire = true
      if (remplacant) achat.remplacant = true
      if (aAcheter) achat.aAcheter = true
      parProduit.set(cle, achat)
    }
  }

  const lignes = [...parProduit.values()].map((achat) => {
    const { produit } = achat
    const prix = prixUnitaire(achat.unite, produit)
    achat.coutUtilise = auCentime(achat.besoin * prix)
    // D'abord le garde-manger : on n'achète que ce qui manque.
    const enStock = stock.get(`${produit.magasin}|${produit.id}`)
    const disponible = enStock && enStock.unite === achat.unite ? enStock.quantite : 0
    achat.depuisStock = Math.min(disponible, achat.besoin)
    const aAcheter = Math.max(0, achat.besoin - achat.depuisStock)
    let achete = aAcheter
    const taille = taillePaquet(produit)
    const partDuPaquet = achat.unite === 'paquet' ? aAcheter
      : taille && taille.unite === achat.unite && taille.valeur > 0 ? aAcheter / taille.valeur : null
    if (aAcheter >= 1e-9 && !achat.aAcheter && estUnCondiment(produit) && partDuPaquet !== null && partDuPaquet < PETITE_DOSE) {
      // Une demi-cuillère de mayonnaise : on ne compte pas un pot entier, tu en as sans doute.
      achat.chezToi = true
      achat.paquets = 0
      achat.cout = 0
      achat.resteApres = Math.max(0, disponible - achat.depuisStock)
      achat.valeurReste = auCentime(achat.resteApres * prix)
      return achat
    }
    if (aAcheter < 1e-9) {
      achat.paquets = 0
      achat.cout = 0
    } else if (achat.unite === 'paquet') {
      achat.paquets = Math.ceil(aAcheter - 1e-9)
      achete = achat.paquets
      achat.cout = auCentime(achat.paquets * (produit.prix ?? 0))
    } else {
      if (produit.prix !== null && taille && taille.unite === achat.unite && taille.valeur > 0) {
        achat.paquets = Math.ceil(aAcheter / taille.valeur - 1e-9)
        achete = achat.paquets * taille.valeur
        achat.cout = auCentime(achat.paquets * produit.prix)
      } else {
        // Vendu au poids (fruits et légumes) : on paie ce qu'on prend.
        achat.cout = auCentime(aAcheter * prix)
        if (produit.magasin === 'estimation' && achat.unite === 'kg' && prix > 0 && achat.cout < achatMinimum(prix)) {
          achat.cout = achatMinimum(prix)
          achete = achat.cout / prix
          achat.minimum = true
        }
      }
    }
    achat.resteApres = Math.max(0, disponible - achat.depuisStock) + Math.max(0, achete - aAcheter)
    achat.valeurReste = auCentime(achat.resteApres * prix)
    achat.aCongeler = seCongele(produit) && achat.resteApres > 1e-9
    return achat
  }).sort((a, b) => (a.produit.rayon ?? '').localeCompare(b.produit.rayon ?? '') || a.produit.nom.localeCompare(b.produit.nom))

  const utilises = new Set(lignes.map((l) => `${l.produit.magasin}|${l.produit.id}`))
  const stockNonUtilise = [...stock.entries()]
    .filter(([cle, entree]) => !utilises.has(cle) && entree.quantite > 1e-9)
    .map(([, entree]) => ({ ...entree, valeur: auCentime(entree.quantite * prixUnitaire(entree.unite, entree.produit)) }))
  return {
    lignes,
    valeurRestes: auCentime(lignes.reduce((s, l) => s + l.valeurReste, 0) + stockNonUtilise.reduce((s, e) => s + e.valeur, 0)),
    stockNonUtilise,
    total: auCentime(lignes.reduce((somme, l) => somme + l.cout, 0)),
    totalUtilise: auCentime(lignes.reduce((somme, l) => somme + l.coutUtilise, 0)),
    manquants,
    placard: [...placard].sort((a, b) => a.localeCompare(b)),
    sans: [...sans].sort((a, b) => a.localeCompare(b)),
  }
}
