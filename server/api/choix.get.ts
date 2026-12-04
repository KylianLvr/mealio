// Le choix des recettes : ta sélection, son total, et toutes les autres recettes
// classées selon ce qu'elles ajouteraient au total (budget restant, anti-gaspillage).
import { listerRecettesChiffrees, preparerChoix } from '../utils/chiffrage'
import { classerCandidats } from '../utils/choix'
import { lireCandidats, lireSemaine } from '../utils/semaine'
import { laBase } from '../utils/service'

export default defineEventHandler(() => {
  const base = laBase()
  const etat = lireSemaine(base)
  const { personnes, budget } = etat.reglages
  const choisir = preparerChoix(base)
  const candidats = lireCandidats(base, choisir)
  const classement = classerCandidats(candidats, etat.menu, personnes, budget, choisir)

  const recettes = new Map(listerRecettesChiffrees(base, personnes).map((r) => [r.id, r]))
  const carte = (id: string) => {
    const r = recettes.get(id)
    return r && {
      id: r.id, nom: r.nom, sousTitre: r.sousTitre, image: r.image, minutes: r.minutes, type: r.type,
      etiquettes: r.etiquettes, cout: r.cout.total, complete: candidats.find((c) => c.id === id)?.complete ?? false,
    }
  }
  return {
    reglages: etat.reglages,
    valide: etat.valide,
    total: classement.total,
    reste: classement.reste,
    selection: etat.menu.map(carte).filter(Boolean),
    propositions: classement.propositions
      .map((p) => ({ ...carte(p.id)!, coutAjout: p.coutAjout, partages: p.partages, dansLeBudget: p.dansLeBudget }))
      .filter((p) => p.id),
  }
})
