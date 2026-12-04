// Remplace une recette du menu par une autre, sans toucher aux autres jours.
import { lireSemaine, remplacer, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ id?: string } | null>(event)
  if (!corps?.id) throw createError({ statusCode: 400, message: 'Il faut une recette.' })
  const base = laBase()
  remplacer(base, corps.id, lireSemaine(base).graine + 1)
  return vueSemaine(base)
})
