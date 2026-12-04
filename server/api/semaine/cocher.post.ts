// Coche ou décoche un produit de la liste de courses (pratique en magasin).
import { enregistrerSemaine, lireSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ cle?: string, coche?: boolean } | null>(event)
  if (!corps?.cle) throw createError({ statusCode: 400, message: 'Il faut un produit.' })
  const base = laBase()
  const etat = lireSemaine(base)
  const autres = etat.coches.filter((c) => c !== corps.cle)
  enregistrerSemaine(base, { ...etat, coches: corps.coche ? [...autres, corps.cle] : autres })
  return { ok: true }
})
