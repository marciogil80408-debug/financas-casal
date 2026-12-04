import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Rolldown 1.x (Vite 8): separa bibliotecas grandes em chunks próprios.
        // O grupo "charts" só é baixado quando um gráfico aparece (src/features/graficos).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'firebase-app', test: /node_modules[\\/](@firebase[\\/](app|component|logger|util)|firebase[\\/]app)[\\/]/ },
            { name: 'firebase-auth', test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)[\\/]/ },
            // Transporte de rede do Firestore em chunk próprio: com cache persistente + transações (Fase 2)
            // o SDK passou de 500 kB num chunk só. Os dois continuam carregando juntos, no início.
            { name: 'firebase-webchannel', test: /node_modules[\\/]@firebase[\\/]webchannel-wrapper[\\/]/ },
            { name: 'firebase-firestore', test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/ },
            { name: 'charts', test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|decimal\.js-light|internmap)[\\/]/ },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    // Fase 3 (C4): o teste de carga (*.carga.test.js) mede tempo com performance.now(); roda sozinho,
    // depois dos demais (groupOrder 1), para a medida não sofrer com a suíte inteira em paralelo.
    projects: [
      { extends: true, test: { name: 'unidade', include: ['src/**/*.test.js'], exclude: ['src/**/*.carga.test.js'] } },
      { extends: true, test: { name: 'carga', include: ['src/**/*.carga.test.js'], sequence: { groupOrder: 1 } } },
      // Fase 4 (Etapa B): partes puras do job do radar (scripts/radar/lib); nunca o node_modules do job.
      { extends: true, test: { name: 'job', include: ['scripts/**/*.test.mjs'], exclude: ['**/node_modules/**'] } },
    ],
  },
})
