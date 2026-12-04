<script setup lang="ts">
// Le cadre commun à tous les écrans : fond, grand panneau en verre, navigation
// et actualisation hebdomadaire (recettes HelloFresh, puis prix Aldi).
useHead({ title: 'Mealio', htmlAttrs: { lang: 'fr' } })

const { data: etat, refresh: relireEtat } = await useFetch('/api/reserve', { key: 'reserve' })

async function actualiser(forcer: boolean) {
  etat.value = await $fetch('/api/reserve/actualiser', { method: 'POST', body: { forcer } })
  suivre()
}

let minuteur: ReturnType<typeof setTimeout> | undefined

/** Tant que l'actualisation tourne, on relit son avancement toutes les deux secondes. */
function suivre() {
  clearTimeout(minuteur)
  if (!etat.value?.enCours) return
  minuteur = setTimeout(async () => {
    await relireEtat()
    suivre()
  }, 2000)
}

// À l'ouverture du site : le serveur n'actualise que ce qui n'a pas encore été fait cette semaine.
onMounted(() => actualiser(false))
onBeforeUnmount(() => clearTimeout(minuteur))

const dernierPassage = computed(() => {
  const date = etat.value?.derniereActualisation
  return date ? new Date(date).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }) : null
})
</script>

<template>
  <div class="panneau">
    <header class="bandeau">
      <div class="logo">Mealio</div>
      <nav>
        <NuxtLink to="/">Semaine</NuxtLink>
        <NuxtLink to="/recettes">Recettes</NuxtLink>
        <NuxtLink to="/ingredients">Ingrédients</NuxtLink>
      </nav>
      <div class="etat">
        <template v-if="etat?.enCours">
          {{ { prix: 'Lecture des prix Aldi…', delhaize: 'Lecture des prix Delhaize…' }[etat.etape as string] ?? 'Lecture du menu HelloFresh…' }}
          <b v-if="etat.total">{{ etat.faits }} / {{ etat.total }} {{ { prix: 'rayons', delhaize: 'recherches' }[etat.etape as string] ?? 'recettes' }}</b>
        </template>
        <template v-else-if="etat?.erreur">
          <span class="erreur">Actualisation impossible : {{ etat.erreur }}</span>
        </template>
        <template v-else-if="dernierPassage">
          Menu {{ etat?.semaine }} · actualisé {{ dernierPassage }}
        </template>
      </div>
      <button class="btn" :disabled="etat?.enCours" @click="actualiser(true)">
        Actualiser
      </button>
    </header>
    <NuxtPage />
  </div>
</template>

<style>
/* Style « glassy dashboard » aux couleurs sombres : des panneaux en verre dépoli
   posés sur un fond noir traversé de lueurs orange et ambre. */
:root {
  --texte: rgba(255, 255, 255, .94);
  --texte-doux: rgba(255, 255, 255, .6);
  --texte-pale: rgba(255, 255, 255, .38);
  --verre: rgba(255, 255, 255, .055);
  --verre-fort: rgba(255, 255, 255, .12);
  --bord: rgba(255, 255, 255, .1);
  --sombre: rgba(8, 9, 10, .72);
  --accent: #ff5a36;
  --prix: #ffb03a;
  --ok: #9be7b0;
}
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: #0c0d0f; color: var(--texte); font: 14.5px/1.45 -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif; }
/* Le fond : de grandes lueurs très floues, qui ne bougent pas quand on défile. */
body::before {
  content: ""; position: fixed; inset: -12%; z-index: -1; filter: blur(70px);
  background:
    radial-gradient(30% 38% at 10% 12%, rgba(255, 90, 54, .55) 0%, transparent 70%),
    radial-gradient(26% 34% at 90% 8%, rgba(255, 176, 58, .38) 0%, transparent 70%),
    radial-gradient(34% 42% at 62% 55%, rgba(122, 44, 28, .5) 0%, transparent 72%),
    radial-gradient(36% 46% at 16% 96%, rgba(255, 138, 60, .28) 0%, transparent 70%),
    radial-gradient(40% 50% at 92% 92%, rgba(60, 64, 72, .6) 0%, transparent 70%),
    #0c0d0f;
}
main { padding: 6px 28px 40px; }
h1 { font-size: 26px; font-weight: 650; letter-spacing: -.5px; margin: 0; }
.sous-titre { color: var(--texte-doux); margin: 2px 0 18px; max-width: 780px; }

/* Une carte en verre : fond translucide, flou de ce qui est derrière, bord clair très fin. */
.verre { background: var(--verre); border: 1px solid var(--bord); border-radius: 18px; backdrop-filter: blur(22px) saturate(1.3); -webkit-backdrop-filter: blur(22px) saturate(1.3); }

/* Les tuiles de chiffres en haut de chaque écran ; la première est plus sombre, avec son chiffre en orange. */
.tuiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
.tuile { padding: 14px 18px; }
.tuile.sombre { background: var(--sombre); }
.tuile.sombre .valeur { color: var(--accent); }
.tuile .libelle { font-size: 12.5px; color: var(--texte-doux); }
.tuile .valeur { font-size: 24px; font-weight: 700; letter-spacing: -.5px; margin: 2px 0; }
.tuile .note { font-size: 12px; color: var(--texte-pale); }

.btn { background: var(--accent); color: #111; font: inherit; font-weight: 800; font-size: 13.5px; border: 0; border-radius: 999px; padding: 9px 18px; cursor: pointer; transition: transform .15s, opacity .15s; }
.btn:hover:not(:disabled) { transform: translateY(-1px); }
.btn:disabled { opacity: .4; cursor: default; }

.filtres { display: inline-flex; gap: 4px; padding: 4px; margin-bottom: 16px; border-radius: 999px; background: var(--verre); border: 1px solid var(--bord); }
.filtre { padding: 6px 14px; border-radius: 999px; border: 0; background: transparent; color: var(--texte-doux); font: inherit; font-size: 13.5px; cursor: pointer; }
.filtre.on { background: var(--accent); color: #111; font-weight: 700; }

.vide { color: var(--texte-doux); padding: 30px 4px; }
.gris { color: var(--texte-doux); font-size: 13px; }
</style>

<style scoped>
.panneau { margin: 18px; min-height: calc(100vh - 36px); border-radius: 30px; background: rgba(23, 25, 28, .5); border: 1px solid var(--bord); backdrop-filter: blur(36px) saturate(1.3); -webkit-backdrop-filter: blur(36px) saturate(1.3); box-shadow: 0 30px 80px rgba(0, 0, 0, .45); }
.bandeau { display: flex; align-items: center; gap: 22px; padding: 18px 28px; }
.logo { font-weight: 800; font-size: 17px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
nav { display: flex; gap: 2px; padding: 4px; border-radius: 999px; background: var(--verre); border: 1px solid var(--bord); }
nav a { color: var(--texte-doux); text-decoration: none; padding: 7px 16px; border-radius: 999px; font-weight: 600; font-size: 13.5px; }
nav a.router-link-exact-active { color: var(--texte); background: var(--verre-fort); box-shadow: inset 0 0 0 1px var(--bord); }
.etat { flex: 1; color: var(--texte-doux); text-align: right; font-size: 13.5px; }
.etat b { color: var(--prix); margin-left: 8px; }
.erreur { color: #ff8a70; }
</style>
