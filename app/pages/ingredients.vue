<script setup lang="ts">
// Écran des ingrédients : pour chaque ingrédient des recettes, le site propose
// des produits ; tu en valides un, une seule fois, et il le retient. Ce que tu
// as toujours à la maison va « au placard » et ne comptera pas dans le budget.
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

type Filtre = 'a-relier' | 'relies' | 'placard' | 'tous'
const FILTRES: { cle: Filtre, nom: string }[] = [
  { cle: 'a-relier', nom: 'À relier' },
  { cle: 'relies', nom: 'Reliés' },
  { cle: 'placard', nom: 'Placard' },
  { cle: 'tous', nom: 'Tous' },
]

const { data, refresh } = await useFetch('/api/ingredients')
const filtre = ref<Filtre>('a-relier')

const visibles = computed(() => (data.value?.ingredients ?? []).filter((i) => {
  if (filtre.value === 'tous') return true
  if (filtre.value === 'placard') return i.auPlacard
  if (filtre.value === 'relies') return Boolean(i.lien) && !i.auPlacard
  return !i.lien && !i.auPlacard
}))

const aRelier = computed(() => (data.value?.total ?? 0) - (data.value?.relies ?? 0) - (data.value?.auPlacard ?? 0))

// Le nombre de prix Aldi vient de l'état tenu par le cadre commun (app.vue).
const { data: etat } = useNuxtData<{ magasin: string, prix: { total: number, avecPrix: number } }>('reserve')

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

async function mettreAuPlacard(ingredient: string) {
  await $fetch('/api/placard', { method: 'POST', body: { ingredient } })
  fermerRecherche()
  await refresh()
}

async function sortirDuPlacard(ingredient: string) {
  await $fetch('/api/placard', { method: 'DELETE', query: { ingredient } })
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
    <h1>Ingrédients</h1>
    <p class="sous-titre">
      Choisis le produit qui correspond à chaque ingrédient, ou range-le au placard si tu l'as toujours à la maison.
      Les prix viennent {{ etat?.magasin === 'delhaize' ? 'de Delhaize' : 'd\'Aldi' }} ; ceux marqués « estimation » ne sont pas lus en magasin.
      Tes choix sont retenus séparément pour Delhaize et pour Aldi/Colruyt.
    </p>

    <div class="tuiles">
      <div class="verre tuile sombre">
        <div class="libelle">À relier</div>
        <div class="valeur">{{ aRelier }}</div>
        <div class="note">sur {{ data?.total ?? 0 }} ingrédients</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Reliés</div>
        <div class="valeur">{{ data?.relies ?? 0 }}</div>
        <div class="note">produit validé</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Au placard</div>
        <div class="valeur">{{ data?.auPlacard ?? 0 }}</div>
        <div class="note">hors budget</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Prix {{ etat?.magasin === 'delhaize' ? 'Delhaize' : 'Aldi' }} lus</div>
        <div class="valeur">{{ etat?.prix.avecPrix ?? 0 }}</div>
        <div class="note">sur {{ etat?.prix.total ?? 0 }} produits</div>
      </div>
    </div>

    <div class="filtres">
      <button v-for="f in FILTRES" :key="f.cle" class="filtre" :class="{ on: filtre === f.cle }" @click="filtre = f.cle">
        {{ f.nom }}
      </button>
    </div>

    <p v-if="!visibles.length" class="vide">
      Rien à afficher ici.
    </p>

    <div v-for="i in visibles" :key="i.nom" class="verre ligne">
      <div class="ingredient">
        <span class="nom">{{ i.nom }}</span>
        <span class="gris">dans {{ i.utilisations }} recette{{ i.utilisations > 1 ? 's' : '' }}</span>
      </div>

      <div v-if="i.auPlacard" class="choix">
        <span class="produit placard">Dans mon placard · hors budget</span>
        <button class="lien" @click="sortirDuPlacard(i.nom)">
          Sortir du placard
        </button>
      </div>

      <div v-else-if="i.lien" class="choix">
        <span class="produit relie">
          <span class="nom-produit">{{ i.lien.nom }}</span>
          <span class="gris">{{ detailDe(i.lien) }}</span>
          <span class="prix">{{ prixDe(i.lien) }}</span>
          <span v-if="i.lien.magasin === 'estimation'" class="badge">estimation</span>
        </span>
        <button class="lien" @click="defaire(i.nom)">
          Changer
        </button>
        <button class="lien" @click="mettreAuPlacard(i.nom)">
          Au placard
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
        <button class="lien" @click="mettreAuPlacard(i.nom)">
          Au placard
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
.ligne { display: grid; grid-template-columns: 250px 1fr; gap: 6px 18px; padding: 12px 18px; margin-bottom: 8px; }
.ingredient .nom { display: block; font-weight: 600; font-size: 15.5px; }
.choix { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.produit { display: inline-flex; align-items: baseline; gap: 8px; background: rgba(255, 255, 255, .07); border: 1px solid var(--bord); border-radius: 12px; padding: 7px 12px; color: inherit; font: inherit; text-align: left; transition: transform .15s, background .15s, border-color .15s; }
button.produit { cursor: pointer; }
button.produit:hover { background: rgba(255, 255, 255, .13); border-color: var(--accent); transform: translateY(-1px); }
.produit.relie { background: var(--sombre); border-color: rgba(155, 231, 176, .5); }
.produit.placard { background: var(--sombre); color: var(--texte-doux); }
.nom-produit { font-weight: 600; }
.prix { font-weight: 700; color: var(--prix); white-space: nowrap; }
.badge { font-size: 11.5px; color: var(--prix); border: 1px solid rgba(255, 176, 58, .45); border-radius: 999px; padding: 1px 8px; }
.lien { background: none; border: 0; color: var(--accent); font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; padding: 4px 6px; }
.lien:hover { text-decoration: underline; text-underline-offset: 3px; }
.recherche { grid-column: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.recherche input { flex: 0 0 300px; background: rgba(0, 0, 0, .35); border: 1px solid var(--bord); border-radius: 999px; padding: 9px 16px; color: inherit; font: inherit; }
.recherche input::placeholder { color: var(--texte-pale); }
.recherche input:focus { outline: none; border-color: var(--accent); }
.resultats { flex-basis: 100%; }
</style>
