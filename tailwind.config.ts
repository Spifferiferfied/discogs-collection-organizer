import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        discogs: {
          yellow: '#FFED00',
          dark: '#1a1a1a',
          gray: '#2a2a2a',
          light: '#3a3a3a',
        },
      },
    },
  },
  plugins: [],
};

export default config;
