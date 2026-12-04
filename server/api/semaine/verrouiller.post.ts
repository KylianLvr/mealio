// Verrouille ou déverrouille une recette du menu.
import { enregistrerSemaine, lireSemaine, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ id?: string, verrou?: boolean } | null>(event)
  if (!corps?.id) throw createError({ statusCode: 400, message: 'Il faut une recette.' })
  const base = laBase()
  const etat = lireSemaine(base)
  const autres = etat.verrouillees.filter((id) => id !== corps.id)
  const verrouillees = corps.verrou && etat.menu.includes(corps.id) ? [...autres, corps.id] : autres
  enregistrerSemaine(base, { ...etat, verrouillees })
  return vueSemaine(base)
})
