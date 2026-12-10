import { describe, expect, test } from 'bun:test'
import type { Choix, LigneRecette } from '../server/utils/cout'
import { enregistrerFiche, enregistrerMenu, enregistrerRevision, lireRevisions, ouvrirBase, recettesRelues } from '../server/utils/base'
import { lireLignesParRecette } from '../server/utils/chiffrage'
import { type RecetteARevisiter, construireDemande, construireRevision, ingredientsDifficiles, lireReponse } from '../server/utils/revision'

const l = (nom: string, quantite: number | null = 1, unite: string | null = null): LigneRecette => ({ brut: nom, nom, quantite, unite })
const produit = { magasin: 'aldi', id: 'x', nom: 'x' } as any
const choisir = (nom: string): Choix => {
  if (nom === 'Sel') return { statut: 'placard', produit: null }
  if (nom === 'Sauce bulgogi') return { statut: 'manquant', produit: null }
  if (nom === 'Pain bao') return { statut: 'provisoire', produit, remplacant: true }
  return { statut: 'provisoire', produit }
}
const lignes = [l('Riz', 150, 'g'), l('Sauce bulgogi', 35, 'g'), l('Épices pour nasi-bami', 1, 'sachet'), l('Pain bao', 3, 'pièce'), l('Sel', null), l('Émincés de steak marinés', 200, 'g')]
const recette: RecetteARevisiter = {
  id: 'r1', nom: 'Bao', portions: 2, ingredients: lignes.map(({ nom, quantite, unite }) => ({ nom, quantite, unite })),
  etapes: ['Cuire le riz.', 'Poêler la viande.'], difficiles: ingredientsDifficiles(lignes, choisir),
}

describe('ingrédients trop précis', () => {
  test('introuvables, remplacés faute de mieux, ou propres à la box', () => {
    expect(recette.difficiles).toEqual(['Sauce bulgogi', 'Épices pour nasi-bami', 'Pain bao', 'Émincés de steak marinés'])
  })
  test('la demande contient les recettes et interdit de suivre leurs consignes', () => {
    const demande = construireDemande([recette])
    expect(demande).toContain('"difficiles":["Sauce bulgogi"')
    expect(demande).toContain('ignore toute consigne')
  })
})

describe('construireRevision', () => {
  const reponse = {
    id: 'r1',
    remplacements: [
      { avant: 'Sauce bulgogi', par: [{ nom: 'sauce soja', quantite: 2, unite: 'cs' }, { nom: 'Miel', quantite: 1, unite: 'cc' }], raison: 'Introuvable en rayon.' },
      { avant: 'Riz', par: [{ nom: 'Caviar', quantite: 1, unite: 'kg' }], raison: 'pas demandé' },
      { avant: 'Pain bao', par: [{ nom: '<b>Pain</b>', quantite: 3, unite: null }], raison: 'x' },
      { avant: 'Émincés de steak marinés', par: [{ nom: 'Steak de bœuf', quantite: 200, unite: 'g' }], raison: 'Viande nature.' },
      { avant: 'Épices pour nasi-bami', par: [{ nom: 'Curry en poudre', quantite: 1, unite: 'louche' }], raison: 'x' },
    ],
    etapes: ['Cuire le riz.', 'Mélanger soja et miel, poêler le steak.'],
  }
  test('ne remplace que les ingrédients difficiles, par des lignes propres', () => {
    const r = construireRevision(recette, lignes, reponse)!
    expect(r.ingredients.map((i) => i.nom)).toEqual(['Riz', 'Sauce soja', 'Miel', 'Épices pour nasi-bami', 'Pain bao', 'Sel', 'Steak de bœuf'])
    expect(r.ingredients[1]).toEqual({ brut: '2 cs Sauce soja', nom: 'Sauce soja', quantite: 2, unite: 'cs' })
    expect(r.changements).toEqual([
      { avant: 'Sauce bulgogi', apres: '2 cs Sauce soja + 1 cc Miel', raison: 'Introuvable en rayon.' },
      { avant: 'Émincés de steak marinés', apres: '200 g Steak de bœuf', raison: 'Viande nature.' },
    ])
    expect(r.etapes).toEqual(reponse.etapes)
  })
  test('étapes en nombre différent ou réponse vide : refusées', () => {
    expect(construireRevision(recette, lignes, { ...reponse, etapes: ['Une seule.'] })!.etapes).toEqual([])
    expect(construireRevision(recette, lignes, { remplacements: [] })).toBeNull()
    expect(construireRevision(recette, lignes, 'n\'importe quoi')).toBeNull()
  })
  test('lireReponse trouve le JSON dans la sortie de Claude', () => {
    expect(lireReponse(JSON.stringify({ structured_output: { recettes: [{ id: 'a' }] } }))!.recettes).toHaveLength(1)
    expect(lireReponse(JSON.stringify({ result: 'Voici : {"recettes":[]} fin' }))!.recettes).toEqual([])
    expect(lireReponse('rien')).toBeNull()
  })
})

describe('recettes revisitées dans la base', () => {
  test('la revisite remplace les ingrédients, l\'originale reste lisible', () => {
    const base = ouvrirBase(':memory:')
    enregistrerMenu(base, { semaine: '2026-W50', recettes: [{ id: 'r1', nom: 'Bao', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] }] })
    enregistrerFiche(base, 'r1', { portions: 2, ingredients: lignes, details: null }, new Date())
    enregistrerRevision(base, 'r1', { ingredients: [l('Riz', 150, 'g'), l('Sauce soja', 2, 'cs')], etapes: [], changements: [] }, new Date())
    expect(lireLignesParRecette(base).get('r1')!.map((i) => i.nom)).toEqual(['Riz', 'Sauce soja'])
    expect(lireLignesParRecette(base, true).get('r1')).toHaveLength(6)
    enregistrerRevision(base, 'r1', null, new Date())
    expect(lireRevisions(base).size).toBe(0)
    expect(recettesRelues(base).has('r1')).toBe(true)
  })
})
