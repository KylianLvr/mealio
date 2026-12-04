<script setup lang="ts">
// Écran de la réserve de recettes. Les réglages, le menu et la liste de
// courses de la maquette viendront aux étapes suivantes.
type TypeRecette = 'rapide' | 'classique' | 'longue'

const TYPES: { cle: TypeRecette, nom: string }[] = [
  { cle: 'rapide', nom: 'Rapide · 20 min max' },
  { cle: 'classique', nom: 'Classique · 25 à 35 min' },
  { cle: 'longue', nom: 'Longue · 40 min et plus' },
]

const typeChoisi = ref<TypeRecette | null>(null)
const { data: recettes, refresh: relireRecettes } = await useFetch('/api/recettes', {
  query: computed(() => (typeChoisi.value ? { type: typeChoisi.value } : {})),
})

// L'état de l'actualisation est tenu par le cadre commun (app.vue) :
// pendant qu'elle avance, les nouvelles recettes apparaissent ici.
const { data: etat } = useNuxtData<{ enCours: boolean, faits: number }>('reserve')
watch(() => [etat.value?.enCours, etat.value?.faits], () => relireRecettes())

const ouverte = ref<string | null>(null)
const ingredients = ref<{ brut: string }[]>([])

async function basculer(id: string) {
  if (ouverte.value === id) {
    ouverte.value = null
    return
  }
  ingredients.value = await $fetch(`/api/recettes/${id}`)
  ouverte.value = id
}
</script>

<template>
  <main>
    <h1>Réserve de recettes <small>{{ recettes?.length ?? 0 }}</small></h1>

    <div class="filtres">
      <button class="filtre" :class="{ on: typeChoisi === null }" @click="typeChoisi = null">
        Toutes
      </button>
      <button
        v-for="t in TYPES" :key="t.cle" class="filtre" :class="{ on: typeChoisi === t.cle }"
        @click="typeChoisi = t.cle"
      >
        {{ t.nom }}
      </button>
    </div>

    <p v-if="!recettes?.length" class="vide">
      {{ etat?.enCours ? 'Les recettes arrivent au fur et à mesure…' : 'Aucune recette pour ce filtre.' }}
    </p>

    <div v-for="r in recettes" :key="r.id" class="ligne" :class="{ ouverte: ouverte === r.id }">
      <button class="resume" @click="basculer(r.id)">
        <span class="minutes">{{ r.minutes ?? '?' }}<small>min</small></span>
        <span class="texte">
          <span class="nom">{{ r.nom }}</span>
          <span class="sous">{{ r.sousTitre }}</span>
        </span>
        <span class="etiquettes">
          <span v-for="e in r.etiquettes.slice(0, 3)" :key="e" class="etiquette">{{ e }}</span>
        </span>
        <span class="gris droite">{{ r.nbIngredients }} ingrédients</span>
        <span class="gris droite">{{ r.derniereSemaine }}</span>
      </button>
      <div v-if="ouverte === r.id" class="detail">
        <div class="titre">Pour {{ r.portions }} personnes</div>
        <ul>
          <li v-for="i in ingredients" :key="i.brut">{{ i.brut }}</li>
        </ul>
        <a :href="r.url" target="_blank" rel="noopener">Voir la recette sur HelloFresh ↗</a>
      </div>
    </div>
  </main>
</template>

<style scoped>
.ligne { background: #17191c; border: 1px solid #25282c; border-radius: 10px; margin-bottom: 8px; }
.ligne.ouverte { border-color: #ff5a36; }
.resume { display: grid; grid-template-columns: 56px 1fr auto 110px 80px; align-items: center; gap: 14px; width: 100%; padding: 12px 16px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.minutes { font-weight: 800; font-size: 18px; color: #ff5a36; }
.minutes small { font-size: 11px; font-weight: 600; margin-left: 2px; color: #7d848c; }
.texte { min-width: 0; }
.nom { display: block; font-weight: 650; font-size: 15.5px; }
.sous { display: block; color: #7d848c; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.etiquettes { display: flex; gap: 6px; }
.etiquette { border: 1px solid #2a2e33; border-radius: 5px; padding: 2px 7px; font-size: 12px; color: #9aa1a8; white-space: nowrap; }
.droite { text-align: right; }
.detail { padding: 4px 16px 16px 86px; }
.titre { font-size: 11.5px; text-transform: uppercase; letter-spacing: 1.4px; color: #7d848c; margin-bottom: 6px; }
ul { margin: 0 0 12px; padding: 0; list-style: none; columns: 2; }
li { padding: 2px 0; }
a { color: #ff5a36; font-weight: 600; text-decoration: none; }
</style>
