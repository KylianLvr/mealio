<script setup lang="ts">
// Le cadre commun : bandeau en verre clair, navigation, fenêtre ⚙ Paramètres,
// et l'actualisation hebdomadaire (recettes HelloFresh, puis prix).
useHead({
  title: 'Mealio',
  htmlAttrs: { lang: 'fr' },
  // Le thème est posé avant le premier affichage, pour ne pas voir un éclair de page claire.
  script: [{
    tagPosition: 'head',
    innerHTML: "(function(){try{var t=localStorage.getItem('mealio-theme')||'auto';var s=t==='sombre'||(t!=='clair'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=s?'sombre':'clair'}catch(e){}})()",
  }],
})

const { data: etat, refresh: relireEtat } = await useFetch('/api/reserve', { key: 'reserve' })

/** Augmente quand les réglages changent : les écrans s'en servent pour se recharger. */
const version = useState('mealio-version', () => 0)
const parametresOuverts = useState('mealio-parametres', () => false)

// La chaîne : « Ma sélection » apparaît dès le premier choix, « Courses » une fois la sélection validée.
const { data: choix, refresh: relireChoix } = await useFetch<{ valide: boolean, selection: unknown[] }>('/api/choix', { key: 'choix' })
watch(version, () => relireChoix())

async function actualiser(forcer: boolean) {
  etat.value = await $fetch('/api/reserve/actualiser', { method: 'POST', body: { forcer } })
  suivre()
}

let minuteur: ReturnType<typeof setTimeout> | undefined
let etaitEnCours = false

/** Tant que l'actualisation tourne, on relit son avancement toutes les deux secondes. */
function suivre() {
  clearTimeout(minuteur)
  if (!etat.value?.enCours) {
    if (etaitEnCours) version.value++
    etaitEnCours = false
    return
  }
  etaitEnCours = true
  minuteur = setTimeout(async () => {
    await relireEtat()
    suivre()
  }, 2000)
}

// À l'ouverture du site : le serveur n'actualise que ce qui n'a pas encore été fait cette semaine.
onMounted(() => actualiser(false))
// En thème « auto », le site suit le Mac quand il passe en sombre le soir.
onMounted(() => matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => appliquerTheme()))
onBeforeUnmount(() => clearTimeout(minuteur))
provide('actualiser', actualiser)
</script>

<template>
  <div>
    <header class="bandeau">
      <NuxtLink to="/" class="logo">mealio</NuxtLink>
      <nav>
        <NuxtLink to="/"><i>1</i> Recettes</NuxtLink>
        <Transition name="onglet">
          <NuxtLink v-if="choix?.selection.length" to="/selection"><i>2</i> Ma sélection <b class="compte">{{ choix.selection.length }}</b></NuxtLink>
        </Transition>
        <Transition name="onglet">
          <NuxtLink v-if="choix?.valide" to="/courses"><i>3</i> Courses</NuxtLink>
        </Transition>
      </nav>
      <span v-if="etat?.enCours" class="maj"><i class="point" /> Mise à jour {{ etat.total ? `${etat.faits}/${etat.total}` : '…' }}</span>
      <button class="engrenage" title="Paramètres" @click="parametresOuverts = true">
        ⚙
      </button>
    </header>
    <NuxtPage />
    <Parametres v-if="parametresOuverts" @fermer="parametresOuverts = false; version++" />
  </div>
</template>

<style>
/* Thème clair et frais : fond crème, vert feuille, orange pour les prix, un peu de verre dépoli. */
:root {
  --fond: #f6f4ee;
  --carte: #ffffff;
  --texte: #1d2a1f;
  --texte-doux: #5f6d60;
  --texte-pale: #93a093;
  --vert: #2f8f4e;
  --vert-fonce: #1f6b39;
  --vert-clair: #e5f2e1;
  --orange: #e2742b;
  --bord: rgba(29, 42, 31, .09);
  --ombre: 0 1px 2px rgba(29, 42, 31, .06), 0 8px 24px rgba(29, 42, 31, .07);
  --verre: rgba(255, 255, 255, .68);
  /* Noms gardés pour les écrans qui les utilisent encore. */
  --accent: var(--vert);
  --prix: var(--orange);
  --ok: var(--vert);
  --sombre: var(--vert-clair);
  --verre-fort: rgba(255, 255, 255, .9);
  /* Surfaces et couleurs qui changent en thème sombre. */
  --vert-survol: #1f6b39;
  --verre-bord: rgba(255, 255, 255, .8);
  --pastille: rgba(255, 255, 255, .93);
  --gris: #f1efe7;
  --bandeau: rgba(246, 244, 238, .78);
  --rouge: #c8412b;
  --rouge-vif: #d9573f;
  --rouge-clair: #fde8e3;
  --bleu: #2b7bb9;
  --tache-1: #cfe8c4; --tache-2: #ffe1c7; --tache-3: #d8ecd0; --tache-4: #fbe9d6;
  --taches: .75;
}
/* Thème sombre : vert forêt très foncé, mêmes accents, un peu plus lumineux pour rester lisibles. */
html[data-theme="sombre"] {
  color-scheme: dark;
  --fond: #121814;
  --carte: #1b2520;
  --texte: #e9f0e7;
  --texte-doux: #a5b4a6;
  --texte-pale: #74837a;
  --vert: #3f9e5e;
  --vert-fonce: #86d6a0;
  --vert-clair: #21372a;
  --orange: #f08c4e;
  --bord: rgba(233, 240, 231, .11);
  --ombre: 0 1px 2px rgba(0, 0, 0, .3), 0 8px 24px rgba(0, 0, 0, .28);
  --verre: rgba(27, 37, 32, .72);
  --verre-fort: rgba(22, 30, 25, .94);
  --vert-survol: #4bb06c;
  --verre-bord: rgba(255, 255, 255, .07);
  --pastille: rgba(18, 24, 20, .86);
  --gris: #27322b;
  --bandeau: rgba(18, 24, 20, .78);
  --rouge: #f08875;
  --rouge-vif: #e0624a;
  --rouge-clair: #43221c;
  --bleu: #74b8ea;
  --tache-1: #1d3a26; --tache-2: #3a2a1c; --tache-3: #183022; --tache-4: #33261b;
  --taches: .6;
}
input, textarea, select, button { color: inherit; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: var(--fond); color: var(--texte); font: 15px/1.45 -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif; }
/* Le fond : quelques taches de couleur très floues, vert tendre et pêche. */
body::before {
  content: ""; position: fixed; inset: -10%; z-index: -1; filter: blur(80px); opacity: var(--taches);
  background:
    radial-gradient(30% 35% at 8% 10%, var(--tache-1) 0%, transparent 70%),
    radial-gradient(28% 32% at 92% 6%, var(--tache-2) 0%, transparent 70%),
    radial-gradient(36% 40% at 85% 85%, var(--tache-3) 0%, transparent 70%),
    radial-gradient(30% 34% at 10% 90%, var(--tache-4) 0%, transparent 70%);
}
main { max-width: 1180px; margin: 0 auto; padding: 22px 28px 60px; }
h1 { font-size: 34px; font-weight: 800; letter-spacing: -1px; margin: 0; line-height: 1.1; }
.sous-titre { color: var(--texte-doux); margin: 6px 0 22px; }
.verre { background: var(--verre); border: 1px solid var(--verre-bord); border-radius: 18px; backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4); box-shadow: var(--ombre); }

.btn { background: var(--vert); color: #fff; font: inherit; font-weight: 700; font-size: 14.5px; border: 0; border-radius: 999px; padding: 11px 20px; cursor: pointer; transition: background .15s, transform .15s; }
.btn:hover:not(:disabled) { background: var(--vert-survol); transform: translateY(-1px); }
.btn:disabled { opacity: .45; cursor: default; }
.btn.clair { background: var(--carte); color: var(--vert-fonce); box-shadow: inset 0 0 0 1.5px var(--vert); }
.btn.clair:hover:not(:disabled) { background: var(--vert-clair); }

.filtres { display: inline-flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
.filtre { padding: 8px 16px; border-radius: 999px; border: 0; background: var(--carte); color: var(--texte-doux); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: inset 0 0 0 1px var(--bord); }
.filtre.on { background: var(--vert); color: #fff; box-shadow: none; }

/* Grille de cartes photo, façon site de box repas. */
.grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 22px; }
.carte { background: var(--carte); border-radius: 16px; overflow: hidden; box-shadow: var(--ombre); display: flex; flex-direction: column; transition: transform .2s, box-shadow .2s; }
.carte:hover { transform: translateY(-3px); box-shadow: 0 2px 4px rgba(29, 42, 31, .06), 0 16px 36px rgba(29, 42, 31, .12); }
.carte .photo { position: relative; aspect-ratio: 4 / 3; background: var(--vert-clair); }
.carte .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.carte .pastille { position: absolute; background: var(--pastille); backdrop-filter: blur(6px); border-radius: 999px; padding: 5px 11px; font-size: 13px; font-weight: 700; }
.carte .corps { padding: 14px 18px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.carte .nom { font-size: 18px; font-weight: 800; letter-spacing: -.3px; line-height: 1.22; margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.carte .sous { color: var(--texte-doux); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.carte .infos { display: flex; align-items: center; gap: 14px; font-size: 14px; color: var(--texte-doux); margin-top: 4px; }
.carte .infos .prix { color: var(--orange); font-weight: 800; }
.etiquette { display: inline-block; background: var(--gris); color: var(--texte); border-radius: 6px; padding: 4px 10px; font-size: 13px; }

.vide { color: var(--texte-doux); padding: 30px 4px; }
.gris { color: var(--texte-doux); font-size: 13px; }
.lien { background: none; border: 0; color: var(--vert-fonce); font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; padding: 4px 0; }
.lien:hover { text-decoration: underline; text-underline-offset: 3px; }
.lien:disabled { opacity: .4; cursor: default; text-decoration: none; }

/* Tuiles de chiffres (écran Produits). */
.tuiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
.tuile { padding: 14px 18px; background: var(--carte); border-radius: 14px; box-shadow: var(--ombre); }
.tuile.sombre { background: var(--vert); color: #fff; }
.tuile.sombre .libelle, .tuile.sombre .note { color: rgba(255, 255, 255, .8); }
.tuile .libelle { font-size: 12.5px; color: var(--texte-doux); }
.tuile .valeur { font-size: 24px; font-weight: 800; margin: 2px 0; }
.tuile .note { font-size: 12px; color: var(--texte-pale); }
</style>

<style scoped>
.bandeau { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 26px; padding: 12px 28px; background: var(--bandeau); backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4); border-bottom: 1px solid var(--bord); }
.logo { font-weight: 900; font-size: 24px; letter-spacing: -1px; color: var(--vert); text-decoration: none; }
nav { display: flex; gap: 4px; flex: 1; }
nav a { color: var(--texte-doux); text-decoration: none; padding: 8px 16px; border-radius: 999px; font-weight: 700; font-size: 15px; }
nav a:hover { color: var(--texte); }
nav a.router-link-exact-active { color: var(--vert-fonce); background: var(--vert-clair); }
nav a { display: inline-flex; align-items: center; gap: 7px; }
nav i { font-style: normal; width: 20px; height: 20px; border-radius: 50%; background: var(--bord); display: inline-grid; place-items: center; font-size: 11.5px; }
nav a.router-link-exact-active i { background: var(--vert); color: #fff; }
.compte { background: var(--orange); color: #fff; border-radius: 999px; padding: 0 7px; font-size: 12px; line-height: 19px; }
.onglet-enter-active { transition: opacity .3s, transform .3s; }
.onglet-enter-from { opacity: 0; transform: translateX(-8px); }
.maj { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--texte-doux); }
.point { width: 8px; height: 8px; border-radius: 50%; background: var(--vert); animation: pulse 1.2s infinite; }
@keyframes pulse { 50% { opacity: .25; } }
.engrenage { width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--carte); box-shadow: var(--ombre); font-size: 20px; cursor: pointer; color: var(--texte-doux); transition: transform .3s; }
.engrenage:hover { transform: rotate(45deg); color: var(--vert); }
</style>
