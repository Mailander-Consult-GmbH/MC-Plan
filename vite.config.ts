import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  // Kennung dieses Builds: Commit (im Workflow `GITHUB_SHA`) und Bauzeit. Die
  // Anwendung kennt sie als `__FASSUNG__` und vergleicht sie mit der
  // veröffentlichten `fassung.json` – ein Fenster, das noch eine ältere
  // Fassung zeigt, meldet so „Neue Fassung verfügbar“ (src/shared/pwa.ts).
  const umgebung = loadEnv(mode, '.', '');
  const zeit = new Date().toISOString();
  const commit = umgebung.GITHUB_SHA ? umgebung.GITHUB_SHA.slice(0, 7) : null;
  const fassung = { id: `${commit ?? 'lokal'}-${zeit}`, commit, zeit };

  return {
    // Relative Pfade, damit der Build auch in einem Unterverzeichnis läuft
    // (z.B. GitHub Pages unter /<repository>/).
    base: './',
    define: { __FASSUNG__: JSON.stringify(fassung) },
    plugins: [
      react(),
      // Tailwind 4: Design-Tokens und Utilities, eingebunden in src/shared/global.css
      tailwindcss(),
      {
        name: 'kaplan-fassung',
        apply: 'build',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'fassung.json', source: JSON.stringify(fassung) });
        },
      },
      {
        // Programmdateien dieses Builds (assets/…) als `dateien.json`: Der Service Worker
        // (public/sw.js) legt sie gleich beim ersten Aufruf ab – ohne die Liste kämen sie erst
        // beim zweiten Aufruf in seinen Cache, und KaPlan startete erst danach ohne Netz.
        // Nach allen anderen Plugins, damit die Liste vollständig ist.
        name: 'kaplan-dateien',
        apply: 'build',
        generateBundle: {
          order: 'post',
          handler(_optionen, bundle) {
            const dateien = Object.keys(bundle)
              .filter((name) => name.startsWith('assets/'))
              .sort();
            this.emitFile({ type: 'asset', fileName: 'dateien.json', source: JSON.stringify({ fassung: fassung.id, dateien }) });
          },
        },
      },
    ],
    server: { port: 5173, host: true },
  };
});
