// Les achats de la semaine : ce qu'il faut réellement acheter pour cuisiner un
// menu. Contrairement au coût d'une recette, on compte ici des PAQUETS ENTIERS,
// et un même paquet est partagé entre toutes les recettes qui l'utilisent.
import type { Produit } from './base'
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
}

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
}

/** Calcule la liste d'achats d'un menu pour un nombre de personnes. */
export function calculerAchats(
  recettes: RecetteACuisiner[], personnes: number, choisir: (nom: string) => Choix,
): ListeAchats {
  const parProduit = new Map<string, LigneAchat>()
  const manquants: IngredientManquant[] = []
  const placard = new Set<string>()
  const sans = new Set<string>()

  for (const recette of recettes) {
    const facteur = recette.portions > 0 ? personnes / recette.portions : 1
    for (const ligne of recette.lignes) {
      const { statut, produit, remplacant } = choisir(ligne.nom)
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
      parProduit.set(cle, achat)
    }
  }

  const lignes = [...parProduit.values()].map((achat) => {
    const { produit } = achat
    const prix = prixUnitaire(achat.unite, produit)
    achat.coutUtilise = auCentime(achat.besoin * prix)
    if (achat.unite === 'paquet') {
      achat.paquets = Math.ceil(achat.besoin - 1e-9)
      achat.cout = auCentime(achat.paquets * (produit.prix ?? 0))
    } else {
      const taille = taillePaquet(produit)
      if (produit.prix !== null && taille && taille.unite === achat.unite && taille.valeur > 0) {
        achat.paquets = Math.ceil(achat.besoin / taille.valeur - 1e-9)
        achat.cout = auCentime(achat.paquets * produit.prix)
      } else {
        // Vendu au poids (fruits et légumes) : on paie ce qu'on prend.
        achat.cout = achat.coutUtilise
      }
    }
    return achat
  }).sort((a, b) => (a.produit.rayon ?? '').localeCompare(b.produit.rayon ?? '') || a.produit.nom.localeCompare(b.produit.nom))

  return {
    lignes,
    total: auCentime(lignes.reduce((somme, l) => somme + l.cout, 0)),
    totalUtilise: auCentime(lignes.reduce((somme, l) => somme + l.coutUtilise, 0)),
    manquants,
    placard: [...placard].sort((a, b) => a.localeCompare(b)),
    sans: [...sans].sort((a, b) => a.localeCompare(b)),
  }
}
