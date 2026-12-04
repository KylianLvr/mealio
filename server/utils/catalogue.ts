// Le catalogue de prix : va lire les rayons Aldi et range les produits dans la base.
// Ces prix servent de base d'estimation pour Colruyt, qui ne se laisse pas lire.
import { ADRESSE_RAYONS, extraireProduits, extraireRayons } from './aldi'
import {
  type Base, compterProduits, ecrireReglage, enregistrerProduits, lireReglage, retirerProduitsDisparus,
} from './base'
import type { Outils } from './reserve'

export const MAGASIN_PRIX = 'aldi'
const CLE_DERNIERE = 'catalogue.aldi.derniere_actualisation'

export interface BilanCatalogue {
  rayonsLus: number
  rayonsEnEchec: number
  produits: number
  avecPrix: number
  retires: number
}

/**
 * Lit la liste des rayons, puis une page par rayon. Les produits disparus ne
 * sont retirés que si tous les rayons ont été lus : un rayon en panne ne doit
 * pas faire croire que ses produits n'existent plus.
 */
export async function actualiserCatalogue(base: Base, outils: Outils, delaiMs = 1500): Promise<BilanCatalogue> {
  const debut = outils.maintenant()
  const rayons = extraireRayons(await outils.telecharger(ADRESSE_RAYONS))
  if (rayons.length === 0) throw new Error('Page Aldi non reconnue : aucun rayon trouvé.')

  let rayonsLus = 0
  let rayonsEnEchec = 0
  for (const [position, rayon] of rayons.entries()) {
    await outils.pause(delaiMs)
    try {
      const produits = extraireProduits(await outils.telecharger(rayon.url))
      enregistrerProduits(base, MAGASIN_PRIX, rayon.cle, produits, outils.maintenant())
      rayonsLus++
    } catch {
      rayonsEnEchec++
    }
    outils.suivi?.(position + 1, rayons.length)
  }

  const retires = rayonsEnEchec === 0 ? retirerProduitsDisparus(base, MAGASIN_PRIX, debut) : 0
  ecrireReglage(base, CLE_DERNIERE, outils.maintenant().toISOString())
  const { total, avecPrix } = compterProduits(base, MAGASIN_PRIX)
  return { rayonsLus, rayonsEnEchec, produits: total, avecPrix, retires }
}

export function lireEtatCatalogue(base: Base) {
  return { derniereActualisation: lireReglage(base, CLE_DERNIERE), ...compterProduits(base, MAGASIN_PRIX) }
}
