// Les photos des recettes, servies par le service d'images de HelloFresh à la
// largeur voulue (une photo de 640 px pèse environ 50 Ko au lieu de plusieurs Mo).
export function photo(lien: string | null | undefined, largeur = 640): string | null {
  if (!lien) return null
  const chemin = /\/image\/.+$/.exec(lien)?.[0]
  return chemin ? `https://img.hellofresh.com/f_auto,fl_lossy,q_auto,w_${largeur}/hellofresh_s3${chemin}` : lien
}

export const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`
