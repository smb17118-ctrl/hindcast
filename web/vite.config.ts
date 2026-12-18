import {defineConfig} from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig(({command})=>({
  base:'/hindcast/',
  plugins: [react(), ...(command==='serve'?[{name:'local-refresh',transformIndexHtml:(s:string)=>s.replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/,'')}]:[])],
  build:{target:'es2022',cssCodeSplit:true},
  test:{include:['tests/*.test.ts']},
}))
