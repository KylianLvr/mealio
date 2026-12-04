<script setup lang="ts">
// Toutes les recettes de la réserve, en cartes photo. Un clic ouvre la fiche
// complète, pour le nombre de personnes réglé dans ⚙.
type TypeRecette = 'rapide' | 'classique' | 'longue'
interface Recette {
  id: string, nom: string, sousTitre: string | null, image: string | null, url: string, minutes: number | null,
  type: TypeRecette, etiquettes: string[], portions: number | null, cout: { total: number }
}

const FILTRES: { cle: TypeRecette | null, nom: string }[] = [
  { cle: null, nom: 'Toutes' },
  { cle: 'rapide', nom: 'Rapides' },
  { cle: 'classique', nom: 'Classiques' },
  { cle: 'longue', nom: 'Longues' },
]

const { data: semaine, refresh: relireSemaine } = await useFetch<{ reglages: { personnes: number } }>('/api/semaine', { key: 'recettes-semaine' })
const personnes = computed(() => semaine.value?.reglages.personnes ?? 2)
const { data: recettes, refresh } = await useFetch<Recette[]>('/api/recettes', { query: { personnes } })
watch(useState('mealio-version'), async () => { await relireSemaine(); await refresh() })

const filtre = ref<TypeRecette | null>(null)
const visibles = computed(() => (recettes.value ?? []).filter((r) => !filtre.value || r.type === filtre.value))

// « /recettes?fiche=<id> » ouvre directement une fiche (pratique pour garder un lien).
const route = useRoute()
const ouverte = ref<string | null>(typeof route.query.fiche === 'string' ? route.query.fiche : null)
</script>

<template>
  <main>
    <h1>Recettes</h1>
    <p class="sous-titre">{{ recettes?.length ?? 0 }} recettes HelloFresh, prix pour {{ personnes }} personne{{ personnes > 1 ? 's' : '' }}.</p>

    <div class="filtres">
      <button v-for="f in FILTRES" :key="f.nom" class="filtre" :class="{ on: filtre === f.cle }" @click="filtre = f.cle">
        {{ f.nom }}
      </button>
    </div>

    <div class="grille">
      <article v-for="r in visibles" :key="r.id" class="carte cliquable" @click="ouverte = r.id">
        <div class="photo">
          <img v-if="photo(r.image)" :src="photo(r.image)!" :alt="r.nom" loading="lazy">
        </div>
        <div class="corps">
          <h3 class="nom">{{ r.nom }}</h3>
          <span class="sous">{{ r.sousTitre }}</span>
          <div class="infos">
            <span>⏱ {{ r.minutes ?? '?' }} min</span>
            <span class="prix">≈ {{ euros(r.cout.total) }}</span>
            <span v-if="r.etiquettes[0]" class="etiquette">{{ r.etiquettes[0] }}</span>
          </div>
        </div>
      </article>
    </div>
    <p v-if="!visibles.length" class="vide">Aucune recette pour l'instant.</p>

    <FicheRecette v-if="ouverte" :id="ouverte" :personnes="personnes" @fermer="ouverte = null" />
  </main>
</template>

<style scoped>
.cliquable { cursor: pointer; }
</style>
