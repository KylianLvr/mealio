// Le choix des recettes, étape par étape : à chaque recette ajoutée, on recalcule
// ce que coûterait chaque recette restante EN PLUS de ta sélection (paquets
// entiers). Une recette qui réutilise des paquets déjà entamés coûte moins à
// ajouter : c'est l'anti-gaspillage. Celles qui dépassent le budget restant
// sont mises de côté.
import { calculerAchats, type RecetteACuisiner } from './achats'
import { auCentime, type Choix } from './cout'

export interface PropositionChoix {
  id: string
  /** Ce que la recette ajoute au total de ta sélection, paquets entiers compris. */
  coutAjout: number
  /** Ce qu'elle coûterait seule (paquets entiers). */
  coutSeule: number
  /** Nombre de produits qu'elle partage avec ta sélection. */
  partages: number
  /** Vrai si elle tient dans ce qui reste du budget. */
  dansLeBudget: boolean
}

export interface Classement {
  /** Total de la sélection, paquets entiers. */
  total: number
  /** Ce que valent les quantités réellement cuisinées ; le reste demeure dans les paquets entamés. */
  totalUtilise: number
  /** Budget restant (négatif si dépassé). */
  reste: number
  /** Les recettes restantes, celles qui tiennent dans le budget d'abord, puis les moins chères à ajouter. */
  propositions: PropositionChoix[]
}

/**
 * Classe les recettes que tu peux encore ajouter. `candidats` contient toutes
 * les recettes (y compris celles déjà choisies, qui sont écartées du classement).
 */
export function classerCandidats(
  candidats: RecetteACuisiner[], selection: string[], personnes: number, budget: number, choisir: (nom: string) => Choix,
): Classement {
  const parId = new Map(candidats.map((c) => [c.id, c]))
  const choisies = selection.map((id) => parId.get(id)).filter((c) => c !== undefined)
  const actuel = calculerAchats(choisies, personnes, choisir)
  const produitsChoisis = new Set(actuel.lignes.map((l) => `${l.produit.magasin}|${l.produit.id}`))
  const reste = auCentime(budget - actuel.total)

  const propositions = candidats
    .filter((c) => !selection.includes(c.id))
    .map((c): PropositionChoix => {
      const avec = calculerAchats([...choisies, c], personnes, choisir)
      const seule = choisies.length ? calculerAchats([c], personnes, choisir) : avec
      const partages = seule.lignes.filter((l) => produitsChoisis.has(`${l.produit.magasin}|${l.produit.id}`)).length
      const coutAjout = auCentime(avec.total - actuel.total)
      return { id: c.id, coutAjout, coutSeule: seule.total, partages, dansLeBudget: coutAjout <= reste + 1e-9 }
    })
    .sort((a, b) => Number(b.dansLeBudget) - Number(a.dansLeBudget) || a.coutAjout - b.coutAjout || b.partages - a.partages)

  return { total: actuel.total, totalUtilise: actuel.totalUtilise, reste, propositions }
}
