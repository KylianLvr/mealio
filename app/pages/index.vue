<script setup lang="ts">
// L'écran principal : le menu de la semaine en grandes cartes photo, le total
// face au budget, et deux actions. Tous les réglages sont dans ⚙ Paramètres.
interface Recette {
  id: string, nom: string, sousTitre: string | null, image: string | null, url: string, minutes: number | null,
  etiquettes: string[], cout: { total: number, manquants: number }
}
interface Vue {
  reglages: { budget: number, personnes: number, repas: number, magasin: string }
  verrouillees: string[]
  menu: Recette[]
  achats: { total: number }
}

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
const MAGASINS: Record<string, string> = { colruyt: 'Colruyt', aldi: 'Aldi' }

const { data: vue, refresh } = await useFetch<Vue>('/api/semaine')
watch(useState('mealio-version'), () => refresh())

const occupe = ref(false)
async function agir(chemin: string, body?: object) {
  occupe.value = true
  try {
    vue.value = await $fetch<Vue>(chemin, { method: 'POST', body })
  } finally {
    occupe.value = false
  }
}
const verrouillee = (id: string) => vue.value?.verrouillees.includes(id) ?? false

const total = computed(() => vue.value?.achats.total ?? 0)
const budget = computed(() => vue.value?.reglages.budget ?? 0)
const remplissage = computed(() => Math.min(100, (total.value / Math.max(1, budget.value)) * 100))
const depasse = computed(() => total.value > budget.value)
const parametres = useState('mealio-parametres', () => false)
const ouverte = ref<string | null>(null)
</script>

<template>
  <main>
    <div class="entete">
      <div>
        <h1>Ton menu de la semaine</h1>
        <p class="sous-titre">
          {{ vue?.reglages.repas }} repas · {{ vue?.reglages.personnes }} personne{{ (vue?.reglages.personnes ?? 0) > 1 ? 's' : '' }}
          · {{ MAGASINS[vue?.reglages.magasin ?? ''] }}
          <button class="lien modifier" @click="parametres = true">Modifier</button>
        </p>
      </div>
      <div v-if="vue?.menu.length" class="budget verre">
        <div class="montants">
          <b :class="{ rouge: depasse }">{{ euros(total) }}</b>
          <span>sur {{ euros(budget) }}</span>
        </div>
        <div class="jauge"><i :class="{ rouge: depasse }" :style="{ width: `${remplissage}%` }" /></div>
      </div>
    </div>

    <div v-if="!vue?.menu.length" class="accueil verre">
      <p>Le site choisit tes repas de la semaine dans les recettes HelloFresh, sous ton budget.</p>
      <button class="btn" :disabled="occupe" @click="agir('/api/semaine/composer')">Composer mon menu</button>
    </div>

    <template v-else>
      <div class="actions">
        <button class="btn clair" :disabled="occupe" @click="agir('/api/semaine/composer')">↻ Autre menu</button>
        <NuxtLink to="/courses" class="btn">Ma liste de courses →</NuxtLink>
      </div>

      <div class="grille">
        <article v-for="(r, i) in vue.menu" :key="r.id" class="carte" :class="{ verrou: verrouillee(r.id) }">
          <div class="photo cliquable" @click="ouverte = r.id">
            <img v-if="photo(r.image)" :src="photo(r.image)!" :alt="r.nom" loading="lazy">
            <span class="pastille jour">{{ JOURS[i % 7] }}</span>
            <button
              class="pastille cadenas" :title="verrouillee(r.id) ? 'Gardée : clique pour libérer' : 'Garder cette recette'"
              :disabled="occupe" @click.stop="agir('/api/semaine/verrouiller', { id: r.id, verrou: !verrouillee(r.id) })"
            >
              {{ verrouillee(r.id) ? '♥' : '♡' }}
            </button>
          </div>
          <div class="corps">
            <h3 class="nom cliquable" @click="ouverte = r.id">{{ r.nom }}</h3>
            <span class="sous">{{ r.sousTitre }}</span>
            <div class="infos">
              <span>⏱ {{ r.minutes ?? '?' }} min</span>
              <span class="prix">≈ {{ euros(r.cout.total) }}</span>
              <span v-if="r.etiquettes[0]" class="etiquette">{{ r.etiquettes[0] }}</span>
            </div>
            <button class="lien changer" :disabled="occupe || verrouillee(r.id)" @click="agir('/api/semaine/remplacer', { id: r.id })">
              Changer de recette
            </button>
          </div>
        </article>
      </div>
    </template>

    <FicheRecette v-if="ouverte" :id="ouverte" :personnes="vue?.reglages.personnes ?? 2" @fermer="ouverte = null" />
  </main>
</template>

<style scoped>
.entete { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; margin-bottom: 18px; }
.sous-titre { margin-bottom: 0; }
.modifier { margin-left: 8px; font-size: 14px; }
.budget { padding: 14px 20px; min-width: 280px; }
.montants { display: flex; align-items: baseline; gap: 8px; }
.montants b { font-size: 28px; font-weight: 900; letter-spacing: -1px; color: var(--vert-fonce); }
.montants span { color: var(--texte-doux); }
.jauge { height: 7px; background: var(--vert-clair); border-radius: 99px; overflow: hidden; margin-top: 8px; }
.jauge i { display: block; height: 100%; background: var(--vert); border-radius: 99px; transition: width .3s; }
.montants b.rouge { color: #c8412b; }
.jauge i.rouge { background: #d9573f; }
.actions { display: flex; gap: 10px; margin-bottom: 22px; }
.actions a.btn { text-decoration: none; }
.accueil { padding: 40px; text-align: center; }
.accueil p { color: var(--texte-doux); margin: 0 0 18px; font-size: 16px; }
.jour { top: 12px; left: 12px; }
.cadenas { top: 10px; right: 10px; border: 0; cursor: pointer; font-size: 17px; width: 36px; height: 36px; padding: 0; color: var(--orange); }
.cadenas:disabled { cursor: default; }
.carte.verrou { box-shadow: 0 0 0 2.5px var(--vert), var(--ombre); }
.cliquable { cursor: pointer; }
h3.cliquable:hover { color: var(--vert-fonce); }
.changer { align-self: flex-start; margin-top: auto; font-size: 13.5px; color: var(--texte-doux); }
</style>
