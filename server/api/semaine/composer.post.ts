// Compose un nouveau menu (les recettes verrouillées restent). Chaque appel tire un autre menu.
import { lireSemaine, recomposer, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(() => {
  const base = laBase()
  recomposer(base, lireSemaine(base).graine + 1)
  return vueSemaine(base)
})
