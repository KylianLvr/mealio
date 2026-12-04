// Le garde-manger : ce qui reste, après les courses, dans les paquets qui se
// gardent (sauces, condiments, épices, riz, pâtes, conserves, surgelés…). La
// semaine suivante, Mealio y puise d'abord et n'achète que ce qui manque. Les
// restes frais (fromage, viande, légumes) n'y vont pas : ils ne se gardent pas.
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

/**
 * Combien de semaines ce produit se garde une fois entamé, ou null s'il ne se
 * garde pas (produit frais : ses restes ne vont pas au garde-manger).
 */
export function semainesDeConservation(produit: Pick<Produit, 'nom' | 'rayon' | 'magasin'>): number | null {
  if (produit.magasin === 'estimation' || FRAIS.test(produit.nom)) return null
  const rayon = produit.rayon ?? ''
  for (const [motif, semaines] of RAYONS) if (motif.test(rayon)) return semaines
  for (const [motif, semaines] of NOMS) if (motif.test(produit.nom)) return semaines
  return null
}
