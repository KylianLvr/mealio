// Données d'exemple pour les maquettes. Les prix sont FICTIFS.
const SEMAINE = {
  budget: 60, personnes: 2, repas: 5, magasin: "Colruyt",
  types: ["Rapide", "Classique", "Mijoté"],
  typesActifs: ["Rapide", "Classique"],
};
const MENU = [
  { jour: "Lun", nom: "Courgettes à la carbonara", source: "Marmiton", temps: 20, type: "Rapide", prix: 7.4, teinte: 95 },
  { jour: "Mar", nom: "Farfalle crémeuses au poulet haché", source: "HelloFresh", temps: 25, type: "Rapide", prix: 11.9, teinte: 40 },
  { jour: "Mer", nom: "Dahl de lentilles corail et épinards", source: "Marmiton", temps: 30, type: "Classique", prix: 6.8, teinte: 25 },
  { jour: "Jeu", nom: "Gratin de chicons au jambon", source: "Marmiton", temps: 45, type: "Classique", prix: 9.6, teinte: 60 },
  { jour: "Ven", nom: "Wraps au poulet, fenouil et crème", source: "HelloFresh", temps: 20, type: "Rapide", prix: 10.2, teinte: 15 },
];
const LISTE = [
  { rayon: "Légumes", lignes: [["Courgettes", "750 g", 2.1], ["Épinards frais", "300 g", 2.4], ["Chicons", "4 pièces", 2.3], ["Fenouil", "2 pièces", 2.6]] },
  { rayon: "Viande", lignes: [["Lardons fumés", "2 × 100 g", 2.2], ["Poulet haché", "400 g", 5.9], ["Jambon cuit", "4 tranches", 2.5]] },
  { rayon: "Frais", lignes: [["Crème fraîche épaisse", "1 pot 250 g", 1.6], ["Gruyère râpé", "150 g", 2.3]] },
  { rayon: "Épicerie", lignes: [["Farfalle", "500 g", 1.1], ["Lentilles corail", "500 g", 2.4], ["Wraps", "1 paquet", 1.9]] },
];
const PLACARD = ["Huile d'olive", "Sel, poivre", "Ail", "Oignons", "Œufs"];
const ASTUCE = "Le pot de crème fraîche sert lundi, mardi et vendredi : rien ne reste entamé.";
const TOTAL = MENU.reduce((s, r) => s + r.prix, 0);
const euro = (n) => n.toFixed(2).replace(".", ",") + " €";
