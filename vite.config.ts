import { defineConfig } from 'vite';
// Relativ base fungerer både på GitHub Pages og eget domene.
export default defineConfig({ base: process.env.BASE ?? './' });
