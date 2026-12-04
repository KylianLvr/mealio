// Le choix des recettes, étape par étape. À chaque recette ajoutée, on recalcule
// pour chaque recette restante :
//   - ce qu'elle ajouterait au total (paquets entiers) ;
//   - ce qu'elle ferait aux restes : en finir (elle utilise tes paquets entamés)
//     ou en créer (elle ouvre de nouveaux paquets qu'elle laissera à moitié pleins).
// Le classement combine les deux : c'est l'anti-gaspillage. Celles qui dépassent
// le budget restant sont mises de côté.
import { calculerAchats, type ListeAchats, type RecetteACuisiner } from './achats'
import { auCentime, type Choix } from './cout'

export interface RestesUtilises {
  /** Le produit entamé que la recette finit (en partie). */
  produit: string
  /** Valeur des restes qu'elle utilise, en euros. */
  valeur: number
}

export interface PropositionChoix {
  id: string
  /** Ce que la recette ajoute au total de ta sélection, paquets entiers compris. */
  coutAjout: number
  /** Ce qu'elle coûterait seule (paquets entiers). */
  coutSeule: number
  /** Nombre de produits qu'elle partage avec ta sélection. */
  partages: number
  /** Les restes de ta sélection qu'elle utilise, les plus gros d'abord. */
  restesUtilises: RestesUtilises[]
  /** Variation des restes (en euros) si on l'ajoute : négatif = elle en finit, positif = elle en crée. */
  variationRestes: number
  /** Note de classement : coût ajouté + variation des restes (plus bas = mieux). */
  note: number
  /** Vrai si elle tient dans ce qui reste du budget. */
  dansLeBudget: boolean
}

export interface Classement {
  /** Total de la sélection, paquets entiers. */
  total: number
  /** Ce que valent les quantités réellement cuisinées ; le reste demeure dans les paquets entamés. */
  totalUtilise: number
  /** Ce qui reste dans les paquets entamés, produit par produit, les plus gros d'abord. */
  restes: RestesUtilises[]
  /** Budget restant (négatif si dépassé). */
  reste: number
  /** Les recettes restantes : celles qui tiennent dans le budget d'abord, puis la meilleure note. */
  propositions: PropositionChoix[]
}

const cleProduit = (l: { produit: { magasin: string, id: string } }) => `${l.produit.magasin}|${l.produit.id}`
const restesTotaux = (achats: ListeAchats) => achats.total - achats.totalUtilise

/** Ce qui reste dans chaque paquet entamé, en euros. */
function restesParProduit(achats: ListeAchats): Map<string, { nom: string, valeur: number }> {
  return new Map(achats.lignes.map((l) => [cleProduit(l), { nom: l.produit.nom, valeur: Math.max(0, l.cout - l.coutUtilise) }]))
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
  const restesAvant = restesParProduit(actuel)
  const utiliseAvant = new Map(actuel.lignes.map((l) => [cleProduit(l), l.coutUtilise]))
  const reste = auCentime(budget - actuel.total)

  const propositions = candidats
    .filter((c) => !selection.includes(c.id))
    .map((c): PropositionChoix => {
      const avec = calculerAchats([...choisies, c], personnes, choisir)
      const seule = choisies.length ? calculerAchats([c], personnes, choisir) : avec
      // Les restes qu'elle utilise : pour chaque paquet déjà entamé, la part supplémentaire
      // qu'elle consomme, dans la limite de ce qui restait.
      const restesUtilises: RestesUtilises[] = []
      for (const ligne of avec.lignes) {
        const avant = restesAvant.get(cleProduit(ligne))
        if (!avant || avant.valeur < 0.01) continue
        const enPlus = ligne.coutUtilise - (utiliseAvant.get(cleProduit(ligne)) ?? 0)
        const valeur = auCentime(Math.min(avant.valeur, Math.max(0, enPlus)))
        if (valeur >= 0.05) restesUtilises.push({ produit: avant.nom, valeur })
      }
      restesUtilises.sort((a, b) => b.valeur - a.valeur)
      const coutAjout = auCentime(avec.total - actuel.total)
      const variationRestes = auCentime(restesTotaux(avec) - restesTotaux(actuel))
      return {
        id: c.id,
        coutAjout,
        coutSeule: seule.total,
        partages: seule.lignes.filter((l) => restesAvant.has(cleProduit(l))).length,
        restesUtilises,
        variationRestes,
        note: auCentime(coutAjout + variationRestes),
        dansLeBudget: coutAjout <= reste + 1e-9,
      }
    })
    .sort((a, b) => Number(b.dansLeBudget) - Number(a.dansLeBudget) || a.note - b.note || a.coutAjout - b.coutAjout)

  const restes = [...restesAvant.values()]
    .filter((r) => r.valeur >= 0.05)
    .map((r) => ({ produit: r.nom, valeur: auCentime(r.valeur) }))
    .sort((a, b) => b.valeur - a.valeur)

  return { total: actuel.total, totalUtilise: actuel.totalUtilise, restes, reste, propositions }
}
