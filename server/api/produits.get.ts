// Produits proposés. « ?q=… » : recherche libre. « ?ingredient=… » : les produits
// au nom proche de l'ingrédient, complétés par des remplaçants s'il y en a peu.
import { listerProduitsAvecPrix } from '../utils/base'
import { indexer, proposer } from '../utils/rapprochement'
import { proposerRemplacants } from '../utils/remplacements'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const query = getQuery(event)
  const index = indexer(listerProduitsAvecPrix(laBase()))
  const ingredient = String(query.ingredient ?? '').trim()
  if (ingredient) {
    const proches = proposer(ingredient, index, 4).map((p) => ({ ...p.produit, remplacant: false }))
    const vus = new Set(proches.map((p) => `${p.magasin}|${p.id}`))
    const remplacants = proposerRemplacants(ingredient, index, 6)
      .map((p) => ({ ...p.produit, remplacant: true }))
      .filter((p) => !vus.has(`${p.magasin}|${p.id}`))
    return [...proches, ...remplacants].slice(0, 5)
  }
  const texte = String(query.q ?? '').trim()
  if (texte.length < 2) return []
  return proposer(texte, index, 8).map((p) => ({ ...p.produit, remplacant: false }))
})
