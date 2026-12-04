// Retirer un reste du garde-manger (fini, jeté, ou il n'y en a plus).
import { retirerDuStock } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const { magasin, id } = getQuery(event)
  if (typeof magasin !== 'string' || typeof id !== 'string') throw createError({ statusCode: 400, message: 'Il faut un produit.' })
  retirerDuStock(laBase(), magasin, id)
  return { ok: true }
})
