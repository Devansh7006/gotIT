/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        olive: {
          900: '#1b2410',
          800: '#283618',
          700: '#3D4D29',
          600: '#4e6234',
          500: '#606C38',
          400: '#879853',
        },
        cream: {
          50: '#FDFCF7',
          100: '#F7F4EE',
          200: '#EAE3D2',
          300: '#D8CCA8',
        },
        earth: {
          brass: '#DDA15E',
          leather: '#BC6C25',
          manila: '#5c4033',
        }
      },
      fontFamily: {
        'serif-heading': ['"Bitho Luxury"', 'serif', 'Georgia'],
        'display-italic': ['"Instrument Serif"', '"Playfair Display"', 'serif'],
        'mono': ['"Space Mono"', 'monospace'],
        'sans': ['"Plus Jakarta Sans"', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
