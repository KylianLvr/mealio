// Le garde-manger : ce qui reste, après les courses, dans les paquets qui se
// gardent (sauces, condiments, épices, riz, pâtes, conserves, surgelés…). La
// semaine suivante, Mealio y puise d'abord et n'achète que ce qui manque. Les
// restes frais (fromage, viande, légumes) n'y vont pas : ils ne se gardent pas,
// sauf les légumes de garde (oignons, ail, pommes de terre, carottes, pommes) : 2 semaines.
import type { Produit } from './base'

/** Rayons Aldi dont les produits se gardent, et combien de semaines une fois entamés. */
const RAYONS: [RegExp, number][] = [
  [/^sauces-epices-et-conserves\/(sauces|graisses)/, 6],
  [/^sauces-epices-et-conserves/, 26],
  [/^pates-riz-et-cuisine-du-monde/, 26],
  [/^cereales-garnitures-et-toasts/, 12],
  [/^cafe-et-the/, 26],
  [/^chips-noix-et-fruits-secs/, 12],
  [/^produits-surgeles/, 12],
  [/^pain-boulangerie-et-cuisson-maison\/cuisson-maison/, 26],
]

/** Par le nom, quand le rayon ne dit rien (produits Delhaize, prix « perso »…). */
const NOMS: [RegExp, number][] = [
  [/mayonnaise|ketchup|moutarde|sauce|pesto|harissa|vinaigre|huile|tahin|chutney|confiture/i, 6],
  [/miel|sucre|farine|f[ée]cule|ma[iï]zena|levure|[ée]pice|curry|paprika|cumin|curcuma|poivre|sel\b|bouillon|riz|p[âa]tes|spaghetti|macaroni|nouilles|couscous|semoule|boulgour|lentilles|pois chiches|haricots secs|conserve|concentr[ée]|cubes de tomates|d[ée]s de tomates|passata|ma[iï]s doux|thon|cacahu[èe]tes|noix|graines|chapelure|panko/i, 26],
]

/** Les mots qui trahissent un produit frais, même dans un rayon qui se garde. */
const FRAIS = /\bfrais\b|fra[îi]che|fra[îi]ches|grenade|avocat|guacamole|houmous/i

/** Les légumes et fruits de garde : entiers et crus, ils tiennent 2 semaines dans un endroit frais. */
const DE_GARDE = /^(?:\S+ )?(?:oignons?|[ée]chalotes?|ail|gousses? d'ail|pommes? de terre|grenailles|carottes?|panais|pommes?|patates? douces?|courges?|butternut|potimarron)\b/i
const PLUS_DE_GARDE = /r[âa]p[ée]|coup[ée]|[ée]minc[ée]|nouveaux?|nouvelles?|botte|pur[ée]e|compote|jus|cuit|grenade|en poudre|semoule|chips|frites|croquettes|r[öo]sti/i
/** Vrai pour un légume ou un fruit de garde, d'après son nom (« BONI carottes fines 500g », « Oignons »). */
export const estDeGarde = (nom: string) => DE_GARDE.test(nom) && !PLUS_DE_GARDE.test(nom)
export const SEMAINES_DE_GARDE = 2

/** Viande et poisson frais : le reste d'une barquette se congèle. */
const A_CONGELER = /^(viande\/|poissons-et-fruits-de-mer\/(poisson|fruits-de-mer)$)/

/** Vrai pour la viande et le poisson frais, dont le reste se congèle (3 mois). */
export function seCongele(produit: Pick<Produit, 'rayon'>): boolean {
  return A_CONGELER.test(produit.rayon ?? '')
}

/** Les condiments : ce qu'on utilise par petites doses et qu'on a souvent déjà chez soi. */
const CONDIMENTS_RAYONS = /^sauces-epices-et-conserves\/(epices|graisses|sauces)/
const CONDIMENTS_NOMS = /mayonnaise|ketchup|moutarde|sauce|pesto|harissa|vinaigre|huile|tahin|chutney|miel|sucre|cassonade|[ée]pice|curry|paprika|cumin|curcuma|cannelle|muscade|poivre|\bsel\b|bouillon|origan|thym|romarin|herbes|laurier|en poudre|sirop|ma[iï]zena|f[ée]cule|levure/i

/** Vrai pour un condiment qui se garde (sauce, épice, huile, vinaigre, sucre, bouillon…). */
export function estUnCondiment(produit: Pick<Produit, 'nom' | 'rayon' | 'magasin'>): boolean {
  if (produit.magasin === 'estimation' || FRAIS.test(produit.nom)) return false
  return CONDIMENTS_RAYONS.test(produit.rayon ?? '') || CONDIMENTS_NOMS.test(produit.nom)
}

/**
 * Combien de semaines ce produit se garde une fois entamé, ou null s'il ne se
 * garde pas (produit frais : ses restes ne vont pas au garde-manger).
 * La viande et le poisson frais se congèlent : 12 semaines.
 */
export function semainesDeConservation(produit: Pick<Produit, 'nom' | 'rayon' | 'magasin'>): number | null {
  if (seCongele(produit)) return 12
  // Une estimation n'a pas de vrai paquet : son reste n'est pas fiable.
  if (produit.magasin === 'estimation' || FRAIS.test(produit.nom)) return null
  const rayon = produit.rayon ?? ''
  for (const [motif, semaines] of RAYONS) if (motif.test(rayon)) return semaines
  for (const [motif, semaines] of NOMS) if (motif.test(produit.nom)) return semaines
  if (estDeGarde(produit.nom)) return SEMAINES_DE_GARDE
  return null
}
