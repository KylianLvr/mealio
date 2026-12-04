// Demande une actualisation. Sans « forcer », elle n'a lieu qu'une fois par semaine.
import { lancerActualisation } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ forcer?: boolean } | null>(event)
  return lancerActualisation(corps?.forcer === true)
})
