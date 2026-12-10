// Prix de départ des fruits, légumes et herbes frais.
//
// ATTENTION : ce ne sont PAS des prix lus en magasin. Aldi ne publie pas le
// prix de ses produits frais vendus au poids, donc ces valeurs sont des
// estimations de départ, à corriger quand tu vois le vrai prix en rayon.
// Le poids par pièce sert à chiffrer « 1 pièce Oignon » à partir d'un prix au kilo.
import type { ProduitEstime } from './base'

function auKilo(nom: string, prix: number, poidsPieceG?: number): ProduitEstime {
  const id = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return { id, nom, conditionnement: 'le kg', prix, unite: 'kg', poidsPieceG }
}

export const ESTIMATIONS_DE_DEPART: ProduitEstime[] = [
  // Légumes
  auKilo('Gousse d\'ail', 9, 5),
  auKilo('Oignon', 1.3, 120),
  auKilo('Oignon rouge', 1.8, 120),
  auKilo('Oignon nouveau', 8, 15),
  auKilo('Échalote', 3.5, 30),
  auKilo('Carotte', 1.2, 100),
  auKilo('Carotte jaune', 2.5, 100),
  auKilo('Poivron', 3.5, 180),
  auKilo('Poivron rouge pointu', 5, 120),
  auKilo('Poivron vert pointu', 5, 120),
  auKilo('Tomate', 2.8, 120),
  auKilo('Tomates prunes', 3, 80),
  auKilo('Tomates cerises', 5.5, 15),
  auKilo('Mini-tomates roma', 5.5, 15),
  auKilo('Concombre', 2.2, 400),
  auKilo('Mini-concombre', 5, 80),
  auKilo('Courgette', 2.5, 250),
  auKilo('Aubergine', 3, 300),
  auKilo('Fenouil', 3, 300),
  auKilo('Poireau', 2.2, 200),
  auKilo('Brocoli', 3, 400),
  auKilo('Chou-fleur', 2.5, 800),
  auKilo('Chou rouge', 1.5, 1000),
  auKilo('Chou blanc', 1.3, 1200),
  auKilo('Chicon', 3.5, 150),
  auKilo('Champignons', 5, 20),
  auKilo('Champignons blonds', 6, 20),
  auKilo('Portobello', 9, 80),
  auKilo('Épinards', 6),
  auKilo('Haricots verts', 5),
  auKilo('Pois mange-tout', 10),
  auKilo('Sugar snaps', 10),
  auKilo('Germes de soja', 4),
  auKilo('Laitue', 3, 400),
  auKilo('Mâche', 12),
  auKilo('Roquette', 12),
  auKilo('Mesclun', 10),
  auKilo('Radis', 5, 200),
  auKilo('Céleri-rave', 2, 700),
  auKilo('Panais', 3, 150),
  auKilo('Courge butternut', 1.8, 1000),
  auKilo('Patate douce', 2.5, 300),
  auKilo('Pomme de terre', 1.1, 150),
  auKilo('Grenailles', 1.8, 30),
  auKilo('Piment rouge', 12, 15),
  auKilo('Gingembre frais', 7),
  // Aldi n'en vend pas : un petit pot de 40 g coûte environ 1,60 €.
  auKilo('Gingembre en poudre', 40),
  // Fruits
  auKilo('Citron', 3, 120),
  auKilo('Citron vert', 5, 70),
  auKilo('Orange', 2, 200),
  auKilo('Pomme', 2.2, 180),
  auKilo('Poire', 2.5, 180),
  auKilo('Mangue', 4, 400),
  auKilo('Grenade', 4.5, 300),
  // Herbes fraîches : vendues en botte ou en pot d'environ 25 g
  auKilo('Persil plat frais', 50),
  auKilo('Persil frisé frais', 50),
  auKilo('Coriandre fraîche', 50),
  auKilo('Basilic frais', 50),
  auKilo('Menthe fraîche', 50),
  auKilo('Ciboulette fraîche', 50),
  auKilo('Aneth frais', 50),
  auKilo('Thym frais', 50),
  auKilo('Romarin frais', 50),
  auKilo('Sauge fraîche', 50),
  auKilo('Estragon frais', 50),
]

/** Les produits de base rangés au placard au premier lancement (voir semerPlacard). */
export const PLACARD_DE_DEPART = [
  'Poivre et sel', 'Sel', 'Poivre',
  'Huile d\'olive', 'Huile d\'olive vierge extra', 'Huile de tournesol',
  'Eau', 'Eau pour la sauce', 'Eau pour le riz',
  'Sucre', 'Farine',
]
