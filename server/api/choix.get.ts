// Le choix des recettes : ta sélection, son total, et les recettes d'une semaine
// (la semaine en cours par défaut, « ?semaine=2026-W49 » pour une semaine
// précédente) classées selon ce qu'elles ajouteraient au total.
import { listerSemaines, lireRevisions, recettesDeLaSemaine } from '../utils/base'
import { listerRecettesChiffrees, preparerChoix } from '../utils/chiffrage'
import { classerCandidats } from '../utils/choix'
import { couverts, lireCandidats, lireSemaine, stockDeLaSemaine } from '../utils/semaine'
import { lireDerniereActualisation } from '../utils/reserve'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const base = laBase()
  const semaines = listerSemaines(base)
  const courante = lireDerniereActualisation(base).semaine ?? semaines[0]?.semaine ?? null
  const demandee = String(getQuery(event).semaine ?? '')
  const affichee = semaines.some((s) => s.semaine === demandee) ? demandee : courante
  const dansLaSemaine = affichee ? recettesDeLaSemaine(base, affichee) : null
  const etat = lireSemaine(base)
  const { budget } = etat.reglages
  const personnes = couverts(etat.reglages)
  const choisir = preparerChoix(base)
  const candidats = lireCandidats(base, choisir)
  const classement = classerCandidats(candidats, etat.menu, personnes, budget, choisir, stockDeLaSemaine(base, etat, new Date()))

  const revisitees = lireRevisions(base)
  const recettes = new Map(listerRecettesChiffrees(base, personnes).map((r) => [r.id, r]))
  const carte = (id: string) => {
    const r = recettes.get(id)
    return r && {
      id: r.id, nom: r.nom, sousTitre: r.sousTitre, image: r.image, minutes: r.minutes, type: r.type,
      etiquettes: r.etiquettes, source: r.source, revisitee: revisitees.has(r.id), cout: r.cout.total, complete: candidats.find((c) => c.id === id)?.complete ?? false,
    }
  }
  // Une recette Jow ou Marmiton dont un ingrédient est introuvable n'est pas proposée :
  // elle paraîtrait moins chère qu'elle n'est, et c'est justement ce qu'on veut éviter.
  const proposable = (id: string) => {
    const r = recettes.get(id)
    return !!r && r.source === 'hellofresh'
  }
  return {
    reglages: etat.reglages,
    valide: etat.valide,
    total: classement.total,
    totalUtilise: classement.totalUtilise,
    restes: classement.restes,
    valeurRestes: classement.valeurRestes,
    reste: classement.reste,
    selection: etat.menu.map(carte).filter(Boolean),
    semaines,
    semaineCourante: courante,
    semaineAffichee: affichee,
    propositions: classement.propositions
      .filter((p) => (!dansLaSemaine || dansLaSemaine.has(p.id)) && (proposable(p.id) || etat.menu.includes(p.id)))
      .map((p) => ({
        ...carte(p.id)!, coutAjout: p.coutAjout, partages: p.partages, dansLeBudget: p.dansLeBudget,
        restesUtilises: p.restesUtilises, variationRestes: p.variationRestes,
      }))
      .filter((p) => p.id),
  }
})
