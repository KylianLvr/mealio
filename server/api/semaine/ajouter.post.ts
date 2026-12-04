// Ajoute une recette à ta sélection.
import { ajouterALaSelection } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ id?: string } | null>(event)
  if (!corps?.id) throw createError({ statusCode: 400, message: 'Il faut une recette.' })
  return { menu: ajouterALaSelection(laBase(), corps.id).menu }
})
