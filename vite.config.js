import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'

const proxy = Object.fromEntries(['/auth/','/github/','/cache/','/workspace/','/ai/','/health'].map(
  path => [path, {target:'http://127.0.0.1:8000', changeOrigin:false}]
))

export default defineConfig({
  base:'./', plugins:[react()],
  server:{host:'127.0.0.1', proxy}, preview:{host:'127.0.0.1', proxy}
})
