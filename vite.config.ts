import {defineConfig} from 'vite';
export default defineConfig({define:{__KBS_BUILD_API_ORIGIN__:JSON.stringify(process.env.KBS_NATIVE_API_ORIGIN||'')}});
