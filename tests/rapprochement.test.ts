import { describe, expect, test } from 'bun:test'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  type Produit, enregistrerFiche, enregistrerMenu, enregistrerProduits, listerIngredientsDistincts,
  creerProduitPerso, listerProduitsAvecPrix, mettreAuPlacard, nePlusSePasserDe, ouvrirBase, retirerLien, semerEstimations, semerPlacard,
  sePasserDe, sortirDuPlacard, validerLien,
} from '../server/utils/base'
import { ESTIMATIONS_DE_DEPART } from '../server/utils/frais'
import { decouperIngredient } from '../server/utils/hellofresh'
import { indexer, motsCles, noter, proposer } from '../server/utils/rapprochement'

function produit(nom: string, prixDeBase: number | null = 5, id = nom): Produit {
  return { magasin: 'aldi', id, nom, marque: null, conditionnement: null, prix: prixDeBase, prixDeBase, uniteDeBase: 'kg', poidsPieceG: null, rayon: null, prixCorrige: false }
}

describe('motsCles', () => {
  test('enlève accents, pluriels, petits mots et crochets', () => {
    expect(motsCles('Crème fraîche épaisse [végétale]')).toEqual(['creme', 'epaisse'])
    expect(motsCles('Gousse d\'ail')).toEqual(['gousse', 'ail'])
    expect(motsCles('Haricots verts')).toEqual(['haricot', 'vert'])
    expect(motsCles('Œufs bio')).toEqual(['oeuf'])
  })
  test('ne touche pas aux mots courts', () => {
    expect(motsCles('Riz')).toEqual(['riz'])
  })
  test('« dés » n\'est pas le petit mot « des »', () => {
    expect(motsCles('Dés de tomates')).toEqual(['des', 'tomate'])
    expect(motsCles('Salade des champs')).toEqual(['salade', 'champ'])
  })
})

describe('noter', () => {
  test('1 pour des noms identiques, 0 sans mot commun', () => {
    expect(noter(motsCles('Oignon rouge'), motsCles('Oignons rouges'))).toBe(1)
    expect(noter(motsCles('Oignon rouge'), motsCles('Farfalle'))).toBe(0)
    expect(noter([], motsCles('Farfalle'))).toBe(0)
  })
  test('le premier mot de l\'ingrédient compte double', () => {
    const oignon = noter(motsCles('Oignon rouge'), motsCles('Oignon'))
    const rouge = noter(motsCles('Oignon rouge'), motsCles('Chou rouge'))
    expect(oignon).toBeGreaterThan(rouge)
  })
  test('un produit qui commence par un autre mot est moins bien noté', () => {
    const beurre = noter(motsCles('Beurre'), motsCles('Beurre de laiterie'))
    const croissant = noter(motsCles('Beurre'), motsCles('Croissant au beurre'))
    expect(beurre).toBeGreaterThan(croissant)
    expect(noter(motsCles('Tomate'), motsCles('Tomates'))).toBeGreaterThan(noter(motsCles('Tomate'), motsCles('Dés de tomates')))
  })
  test('« pâté » n\'est pas « pâte »', () => {
    expect(motsCles('Pâte de curry jaune')).not.toContain(motsCles('Pâté')[0])
    expect(motsCles('Poulet haché')).toEqual(motsCles('Haché de poulet').reverse())
  })
  test('un produit nommé d\'après autre chose est nettement moins bien noté', () => {
    const vraie = noter(motsCles('Sauce de poisson'), motsCles('Sauce poisson'))
    const filet = noter(motsCles('Sauce de poisson'), motsCles('Filet de poisson en sauce'))
    expect(filet).toBeLessThan(0.55)
    expect(vraie).toBeGreaterThan(filet)
  })
  test('un nom de produit plus long est moins bien noté', () => {
    const court = noter(motsCles('Huile d\'olive'), motsCles('Huile d\'olive'))
    const long = noter(motsCles('Huile d\'olive'), motsCles('Thon à l\'huile d\'olive vierge extra'))
    expect(court).toBeGreaterThan(long)
  })
})

describe('proposer', () => {
  const index = indexer([
    produit('Oignons rouges', 1.8),
    produit('Oignons', 1.3),
    produit('Chou rouge', 1.5),
    produit('Crème épaisse', 4, 'creme-chere'),
    produit('Crème épaisse', 3, 'creme-pas-chere'),
    produit('Olives vertes', 6),
  ])
  test('le plus ressemblant d\'abord', () => {
    expect(proposer('Oignon rouge', index).map((p) => p.produit.nom)).toEqual(['Oignons rouges', 'Oignons'])
  })
  test('à ressemblance égale, le moins cher d\'abord', () => {
    expect(proposer('Crème fraîche épaisse', index).map((p) => p.produit.id)).toEqual(['creme-pas-chere', 'creme-chere'])
  })
  test('écarte les ressemblances trop faibles', () => {
    expect(proposer('Huile d\'olive', index)).toEqual([])
  })
  test('respecte le nombre maximum', () => {
    expect(proposer('Oignon rouge', index, 1)).toHaveLength(1)
  })
})

describe('base : estimations et liens', () => {
  function baseAvecRecette() {
    const base = ouvrirBase(':memory:')
    enregistrerMenu(base, { semaine: '2026-W50', recettes: [
      { id: 'a', nom: 'A', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] },
      { id: 'b', nom: 'B', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] },
    ] })
    const maintenant = new Date('2026-12-04T10:00:00')
    enregistrerFiche(base, 'a', { portions: 2, ingredients: ['1 pièce(s) Oignon', '100 g Crème épaisse'].map(decouperIngredient) }, maintenant)
    enregistrerFiche(base, 'b', { portions: 2, ingredients: ['2 pièce(s) Oignon'].map(decouperIngredient) }, maintenant)
    enregistrerProduits(base, 'aldi', 'frais/creme', [
      { id: '1', nom: 'Crème épaisse', marque: 'MILSANI', conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg' },
      { id: '2', nom: 'Fenouil', marque: null, conditionnement: 'le kg', prix: null, prixDeBase: null, uniteDeBase: null },
    ], maintenant)
    return { base, maintenant }
  }

  test('les estimations de départ ont toutes un identifiant unique et un prix', () => {
    const ids = ESTIMATIONS_DE_DEPART.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ESTIMATIONS_DE_DEPART.every((p) => p.prix > 0 && p.id.length > 0)).toBe(true)
  })

  test('semer deux fois n\'écrase pas un prix corrigé', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(semerEstimations(base, ESTIMATIONS_DE_DEPART, maintenant)).toBe(ESTIMATIONS_DE_DEPART.length)
    base.prepare('update produits set prix_base = 9.99 where magasin = \'estimation\' and id = \'oignon\'').run()
    expect(semerEstimations(base, ESTIMATIONS_DE_DEPART, maintenant)).toBe(0)
    const oignon = listerProduitsAvecPrix(base).find((p) => p.magasin === 'estimation' && p.id === 'oignon')
    expect(oignon).toMatchObject({ prixDeBase: 9.99, uniteDeBase: 'kg', poidsPieceG: 120, prix: null })
  })

  test('seuls les produits qui ont un prix servent au rapprochement', () => {
    const { base } = baseAvecRecette()
    expect(listerProduitsAvecPrix(base).map((p) => p.nom)).toEqual(['Crème épaisse'])
  })

  test('les ingrédients distincts sont comptés, les plus utilisés d\'abord', () => {
    const { base } = baseAvecRecette()
    expect(listerIngredientsDistincts(base)).toEqual([
      { nom: 'Oignon', utilisations: 2, auPlacard: false, sansLui: false, lien: null },
      { nom: 'Crème épaisse', utilisations: 1, auPlacard: false, sansLui: false, lien: null },
    ])
  })

  test('valider, remplacer puis retirer un lien', () => {
    const { base, maintenant } = baseAvecRecette()
    semerEstimations(base, ESTIMATIONS_DE_DEPART, maintenant)
    expect(validerLien(base, 'Oignon', 'estimation', 'oignon-rouge', maintenant)).toBe(true)
    expect(validerLien(base, 'Oignon', 'estimation', 'oignon', maintenant)).toBe(true)
    expect(listerIngredientsDistincts(base)[0]!.lien).toMatchObject({ magasin: 'estimation', id: 'oignon', nom: 'Oignon' })
    retirerLien(base, 'Oignon')
    expect(listerIngredientsDistincts(base)[0]!.lien).toBeNull()
  })

  test('mettre un ingrédient au placard puis l\'en sortir', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(mettreAuPlacard(base, 'Oignon', maintenant)).toBe(true)
    expect(mettreAuPlacard(base, 'Oignon', maintenant)).toBe(true)
    expect(listerIngredientsDistincts(base).map((i) => [i.nom, i.auPlacard])).toEqual([['Oignon', true], ['Crème épaisse', false]])
    sortirDuPlacard(base, 'Oignon')
    expect(listerIngredientsDistincts(base).every((i) => !i.auPlacard)).toBe(true)
  })

  test('le placard refuse un ingrédient qu\'aucune recette n\'utilise', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(mettreAuPlacard(base, 'Licorne', maintenant)).toBe(false)
  })

  test('un ingrédient peut être à la fois relié et au placard', () => {
    const { base, maintenant } = baseAvecRecette()
    semerEstimations(base, ESTIMATIONS_DE_DEPART, maintenant)
    validerLien(base, 'Oignon', 'estimation', 'oignon', maintenant)
    mettreAuPlacard(base, 'Oignon', maintenant)
    expect(listerIngredientsDistincts(base)[0]).toMatchObject({ auPlacard: true, lien: { id: 'oignon' } })
  })

  test('le placard de départ n\'est rangé qu\'une fois, et seulement ce que les recettes utilisent', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(semerPlacard(base, ['Oignon', 'Sel'], maintenant)).toBe(1)
    sortirDuPlacard(base, 'Oignon')
    expect(semerPlacard(base, ['Oignon', 'Sel'], maintenant)).toBe(0)
    expect(listerIngredientsDistincts(base).every((i) => !i.auPlacard)).toBe(true)
  })

  test('sans recettes, le placard de départ attend la première lecture', () => {
    const base = ouvrirBase(':memory:')
    expect(semerPlacard(base, ['Sel'], new Date())).toBe(0)
    expect(base.prepare('select valeur from reglages where cle = \'placard.seme\'').get()).toBeUndefined()
  })

  test('« je m\'en passe » puis revenir dessus', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(sePasserDe(base, 'Oignon', maintenant)).toBe(true)
    expect(sePasserDe(base, 'Licorne', maintenant)).toBe(false)
    expect(listerIngredientsDistincts(base)[0]).toMatchObject({ nom: 'Oignon', sansLui: true })
    nePlusSePasserDe(base, 'Oignon')
    expect(listerIngredientsDistincts(base)[0]!.sansLui).toBe(false)
  })

  test('« mettre un prix » crée un produit à ton prix et le relie', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(creerProduitPerso(base, 'Crème épaisse', 1.5, maintenant)).toBe(true)
    expect(listerIngredientsDistincts(base).find((i) => i.nom === 'Crème épaisse')!.lien)
      .toMatchObject({ magasin: 'perso', nom: 'Crème épaisse', prix: 1.5, conditionnement: 'ton prix' })
    expect(creerProduitPerso(base, 'Licorne', 1, maintenant)).toBe(false)
  })

  test('refuse un lien vers un produit ou un ingrédient inconnu', () => {
    const { base, maintenant } = baseAvecRecette()
    expect(validerLien(base, 'Oignon', 'aldi', 'inexistant', maintenant)).toBe(false)
    expect(validerLien(base, 'Licorne', 'aldi', '1', maintenant)).toBe(false)
  })
})

describe('versions de la base', () => {
  test('une base de l\'ancienne version est mise à niveau sans perdre ses données', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'mealio-test-'))
    const chemin = join(dossier, 'ancienne.db')
    try {
      // Une base telle qu'elle existait avant l'ajout des versions (numéro 0, table produits sans poids).
      const ancienne = new DatabaseSync(chemin)
      ancienne.exec(`
        create table produits (magasin text not null, id text not null, nom text not null, marque text, conditionnement text,
          prix real, prix_base real, unite_base text, rayon text not null, lu_le text not null, primary key (magasin, id));
        insert into produits (magasin, id, nom, prix, rayon, lu_le) values ('aldi', '1', 'Crème', 1.5, 'r', 'd');
      `)
      ancienne.close()

      const base = ouvrirBase(chemin)
      expect(listerProduitsAvecPrix(base)).toMatchObject([{ nom: 'Crème', prix: 1.5, poidsPieceG: null }])
      expect((base.prepare('pragma user_version').get() as any).user_version).toBe(12)
      expect(base.prepare('select count(*) as n from placard').get()).toEqual({ n: 0 })
      base.close()

      // La rouvrir ne rejoue rien.
      expect(() => ouvrirBase(chemin).close()).not.toThrow()
    } finally {
      rmSync(dossier, { recursive: true, force: true })
    }
  })
})

describe('produit « sans … »', () => {
  test('« Salami sans ail » n\'est pas proposé pour de l\'ail', () => {
    const { exclut, motsCles } = require('../server/utils/rapprochement')
    expect(exclut('Salami sans ail', motsCles('Ail en poudre'))).toBe(true)
    expect(exclut('Pâtes sans gluten', motsCles('Pâtes'))).toBe(false)
  })
})

describe('erreurs vues sur un vrai panier (bowl de steak à l\'asiatique)', () => {
  const index = indexer([
    produit('Steaks de cerf', 25), produit('Steak irlandais', 29), produit('Sauce', 10),
    produit('Filet de poisson en sauce', 12), produit('Sauce pour wok', 11), produit('Pesto', 6),
  ])
  const premier = (nom: string) => proposer(nom, index, 1)[0]?.produit.nom
  test('un steak n\'est pas du cerf', () => {
    expect(premier('Steak')).toBe('Steak irlandais')
    expect(premier('Steak de cerf')).toBe('Steaks de cerf')
  })
  test('« Sauce » tout court ou un filet en sauce ne sont pas de la sauce de poisson', () => {
    expect(noter(motsCles('Sauce de poisson'), motsCles('Sauce'))).toBe(0)
    expect(noter(motsCles('Sauce de poisson'), motsCles('Filet de poisson en sauce'))).toBe(0)
  })
  test('sauces asiatiques → sauce pour wok, sauce pesto → pesto', () => {
    expect(premier('Sauce de poisson')).toBe('Sauce pour wok')
    expect(premier('Sauce teriyaki')).toBe('Sauce pour wok')
    expect(premier('Sauce pesto')).toBe('Pesto')
  })
})

describe('gingembre moulu', () => {
  const index = indexer([produit('Gingembre frais', 7), produit('Gingembre en poudre', 40), produit('Gingembre bio', 9)])
  const premier = (nom: string) => proposer(nom, index, 1)[0]?.produit.nom
  test('le gingembre moulu ou en poudre n\'est pas du gingembre frais', () => {
    expect(premier('Gingembre moulu')).toBe('Gingembre en poudre')
    expect(premier('Gingembre en poudre')).toBe('Gingembre en poudre')
  })
  test('le gingembre frais reste frais', () => {
    expect(premier('Gingembre frais')).not.toBe('Gingembre en poudre')
    expect(premier('Gingembre')).not.toBe('Gingembre en poudre')
  })
})

describe('erreurs vues sur un vrai panier de 9 recettes', () => {
  const index = indexer([
    produit('Beurre de cacahuètes', 5), produit('Margarine tartinable', 2), produit('Spaghettis', 1), produit('Courgette', 2.5),
    produit('Crème fraîche', 4), produit('Vinaigre balsamique', 6), produit('Tranches de lard de porc', 10), produit('Escalope de porc', 11),
  ])
  const premier = (nom: string) => proposer(nom, index, 1)[0]?.produit.nom
  test('chaque ingrédient tombe sur le bon rayon', () => {
    expect(premier('Beurre [végétal]')).toBe('Margarine tartinable')
    expect(premier('Spaghetti de courgette')).toBe('Courgette')
    expect(premier('Crème balsamique')).toBe('Vinaigre balsamique')
    expect(premier('Émincés de porc')).toBe('Escalope de porc')
  })
  test('sans toucher aux voisins', () => {
    expect(premier('Spaghetti')).toBe('Spaghettis')
    expect(premier('Crème fraîche')).toBe('Crème fraîche')
    expect(premier('Beurre de cacahuètes')).toBe('Beurre de cacahuètes')
  })
})
