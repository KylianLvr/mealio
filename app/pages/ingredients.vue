<script setup lang="ts">
// Écran des ingrédients : pour chaque ingrédient des recettes, le site propose
// des produits ; tu en valides un, une seule fois, et il le retient.
interface Produit {
  magasin: string
  id: string
  nom: string
  marque: string | null
  conditionnement: string | null
  prix: number | null
  prixDeBase: number | null
  uniteDeBase: string | null
}

type Filtre = 'a-relier' | 'relies' | 'tous'
const FILTRES: { cle: Filtre, nom: string }[] = [
  { cle: 'a-relier', nom: 'À relier' },
  { cle: 'relies', nom: 'Reliés' },
  { cle: 'tous', nom: 'Tous' },
]

const { data, refresh } = await useFetch('/api/ingredients')
const filtre = ref<Filtre>('a-relier')

const visibles = computed(() => (data.value?.ingredients ?? []).filter((i) =>
  filtre.value === 'tous' || (filtre.value === 'relies') === Boolean(i.lien),
))

const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`

function prixDe(p: Produit): string {
  const base = p.prixDeBase !== null && p.uniteDeBase ? `${euros(p.prixDeBase)}/${p.uniteDeBase}` : null
  if (p.prix === null) return base ?? 'prix inconnu'
  return base && p.uniteDeBase !== 'pièce' ? `${euros(p.prix)} · ${base}` : euros(p.prix)
}

const detailDe = (p: Produit) => [p.marque, p.conditionnement].filter(Boolean).join(' · ')

async function valider(ingredient: string, produit: Produit) {
  await $fetch('/api/liens', { method: 'POST', body: { ingredient, magasin: produit.magasin, produitId: produit.id } })
  fermerRecherche()
  await refresh()
}

async function defaire(ingredient: string) {
  await $fetch('/api/liens', { method: 'DELETE', query: { ingredient } })
  await refresh()
}

// Recherche libre, quand aucune proposition ne convient.
const recherche = reactive({ pour: null as string | null, texte: '', resultats: [] as Produit[], faite: false })

function ouvrirRecherche(ingredient: string) {
  Object.assign(recherche, { pour: ingredient, texte: '', resultats: [], faite: false })
}

function fermerRecherche() {
  recherche.pour = null
}

async function chercher() {
  recherche.resultats = await $fetch<Produit[]>('/api/produits', { query: { q: recherche.texte } })
  recherche.faite = true
}
</script>

<template>
  <main>
    <h1>Ingrédients <small>{{ data?.relies ?? 0 }} reliés sur {{ data?.total ?? 0 }}</small></h1>
    <p class="aide">
      Choisis le produit qui correspond à chaque ingrédient. Les prix viennent d'Aldi ; ceux marqués
      « estimation » ne sont pas lus en magasin et servent de point de départ.
    </p>

    <div class="filtres">
      <button v-for="f in FILTRES" :key="f.cle" class="filtre" :class="{ on: filtre === f.cle }" @click="filtre = f.cle">
        {{ f.nom }}
      </button>
    </div>

    <p v-if="!visibles.length" class="vide">
      Rien à afficher ici.
    </p>

    <div v-for="i in visibles" :key="i.nom" class="ligne">
      <div class="ingredient">
        <span class="nom">{{ i.nom }}</span>
        <span class="gris">dans {{ i.utilisations }} recette{{ i.utilisations > 1 ? 's' : '' }}</span>
      </div>

      <div v-if="i.lien" class="choix">
        <span class="produit relie">
          <span class="nom-produit">{{ i.lien.nom }}</span>
          <span class="gris">{{ detailDe(i.lien) }}</span>
          <span class="prix">{{ prixDe(i.lien) }}</span>
          <span v-if="i.lien.magasin === 'estimation'" class="badge">estimation</span>
        </span>
        <button class="lien" @click="defaire(i.nom)">
          Changer
        </button>
      </div>

      <div v-else class="choix">
        <button v-for="p in i.propositions" :key="p.magasin + p.id" class="produit" @click="valider(i.nom, p)">
          <span class="nom-produit">{{ p.nom }}</span>
          <span class="gris">{{ detailDe(p) }}</span>
          <span class="prix">{{ prixDe(p) }}</span>
          <span v-if="p.magasin === 'estimation'" class="badge">estimation</span>
        </button>
        <span v-if="!i.propositions.length" class="gris">Aucun produit au nom proche.</span>
        <button class="lien" @click="recherche.pour === i.nom ? fermerRecherche() : ouvrirRecherche(i.nom)">
          {{ recherche.pour === i.nom ? 'Fermer' : 'Chercher un autre produit' }}
        </button>
      </div>

      <form v-if="recherche.pour === i.nom" class="recherche" @submit.prevent="chercher">
        <input v-model="recherche.texte" placeholder="Nom du produit, par exemple « ail »" autofocus>
        <button class="btn" type="submit" :disabled="recherche.texte.trim().length < 2">
          Chercher
        </button>
        <div class="choix resultats">
          <button v-for="p in recherche.resultats" :key="p.magasin + p.id" class="produit" type="button" @click="valider(i.nom, p)">
            <span class="nom-produit">{{ p.nom }}</span>
            <span class="gris">{{ detailDe(p) }}</span>
            <span class="prix">{{ prixDe(p) }}</span>
            <span v-if="p.magasin === 'estimation'" class="badge">estimation</span>
          </button>
          <span v-if="recherche.faite && !recherche.resultats.length" class="gris">Aucun produit trouvé.</span>
        </div>
      </form>
    </div>
  </main>
</template>

<style scoped>
.aide { color: #9aa1a8; margin: -8px 0 18px; max-width: 760px; }
.ligne { display: grid; grid-template-columns: 250px 1fr; gap: 6px 18px; background: #17191c; border: 1px solid #25282c; border-radius: 10px; padding: 12px 16px; margin-bottom: 8px; }
.ingredient .nom { display: block; font-weight: 650; font-size: 15.5px; }
.choix { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.produit { display: inline-flex; align-items: baseline; gap: 8px; background: #0f1113; border: 1px solid #2a2e33; border-radius: 8px; padding: 7px 11px; color: inherit; font: inherit; text-align: left; }
button.produit { cursor: pointer; }
button.produit:hover { border-color: #ff5a36; }
.produit.relie { border-color: #2f6b3a; }
.nom-produit { font-weight: 600; }
.prix { font-weight: 800; color: #ffb03a; white-space: nowrap; }
.badge { font-size: 11.5px; color: #ffb03a; border: 1px solid #5a4317; border-radius: 5px; padding: 1px 6px; }
.lien { background: none; border: 0; color: #ff5a36; font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; padding: 4px; }
.recherche { grid-column: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.recherche input { flex: 0 0 300px; background: #0f1113; border: 1px solid #2a2e33; border-radius: 8px; padding: 9px 12px; color: inherit; font: inherit; }
.recherche input:focus { outline: none; border-color: #ff5a36; }
.resultats { flex-basis: 100%; }
</style>
