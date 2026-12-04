// Enregistre le total réel d'un panier Colruyt (produits, hors frais) pour
// apprendre l'écart entre les prix Colruyt et l'estimation d'après Aldi.
import { ecartColruyt, enregistrerPanierReel } from '../../utils/base'
import { lireSemaine, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ reel?: unknown } | null>(event)
  const reel = Number(String(corps?.reel ?? '').replace(',', '.'))
  if (!Number.isFinite(reel) || reel <= 0 || reel > 2000) throw createError({ statusCode: 400, message: 'Total invalide.' })
  const base = laBase()
  if (lireSemaine(base).reglages.magasin !== 'colruyt') throw createError({ statusCode: 409, message: 'Seulement pour Colruyt.' })
  // L'estimation affichée inclut déjà l'écart connu : on revient à l'estimation « base Aldi ».
  const estimeAldi = vueSemaine(base).achats.total / ecartColruyt(base)
  return { ecart: enregistrerPanierReel(base, Math.round(estimeAldi * 100) / 100, reel, new Date()) }
})
