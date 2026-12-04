// Valide ta sélection (la liste de courses est alors calculée), ou la rouvre.
import { validerSelection } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ valide?: boolean } | null>(event)
  return { valide: validerSelection(laBase(), corps?.valide !== false).valide }
})
