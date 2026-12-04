// Recherche libre d'un produit, pour choisir toi-même quand aucune proposition ne convient.
import { listerProduitsAvecPrix } from '../utils/base'
import { indexer, proposer } from '../utils/rapprochement'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const texte = String(getQuery(event).q ?? '').trim()
  if (texte.length < 2) return []
  return proposer(texte, indexer(listerProduitsAvecPrix(laBase())), 8).map((p) => p.produit)
})
