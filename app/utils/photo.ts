// Les photos des recettes, des ingrédients et des étapes, servies par le service
// d'images de HelloFresh à la largeur voulue (une photo de 640 px pèse environ 50 Ko).
// Les photos Jow et Marmiton sont des adresses complètes, gardées telles quelles.
export function photo(lienOuChemin: string | null | undefined, largeur = 640): string | null {
  if (!lienOuChemin) return null
  if (/^https?:\/\/(static\.jow\.fr|assets\.afcdn\.com)\//.test(lienOuChemin)) return lienOuChemin
  const chemin = lienOuChemin.startsWith('/') ? lienOuChemin : /\/image\/.+$/.exec(lienOuChemin)?.[0]
  return chemin ? `https://img.hellofresh.com/f_auto,fl_lossy,q_auto,w_${largeur}/hellofresh_s3${chemin}` : lienOuChemin
}

/** Le nom affiché du site d'où vient une recette. */
export const SITES: Record<string, string> = { hellofresh: 'HelloFresh', jow: 'Jow', marmiton: 'Marmiton' }

export const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`

const FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]
const UNITES: Record<string, string> = { cs: 'c. à soupe', cc: 'c. à café' }

/** « 0.5 pièce » → « ½ pièce », « 1.5 cs » → « 1 ½ c. à soupe », « 266.67 g » → « 265 g ». */
export function quantiteLisible(quantite: number | null, unite: string | null): string {
  if (quantite === null) return 'à votre convenance'
  const nomUnite = unite ? ` ${UNITES[unite] ?? unite}` : ''
  if (unite === 'g' || unite === 'ml') {
    const arrondi = quantite >= 20 ? Math.round(quantite / 5) * 5 : Math.round(quantite)
    return `${Math.max(1, arrondi)}${nomUnite}`
  }
  const entier = Math.floor(quantite + 1e-9)
  const reste = quantite - entier
  if (reste < 0.05) return `${entier}${nomUnite}`
  if (reste > 0.95) return `${entier + 1}${nomUnite}`
  const fraction = FRACTIONS.reduce((meilleure, f) => (Math.abs(f[0] - reste) < Math.abs(meilleure[0] - reste) ? f : meilleure))
  return `${entier ? `${entier} ` : ''}${fraction[1]}${nomUnite}`
}
