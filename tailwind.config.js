/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Schibsted Grotesk Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        xs: ['0.8125rem', '1.15rem'],
        sm: ['0.9375rem', '1.35rem'],
      },
      colors: {
        // Petrol: header, buttons, customer screens
        brand: {
          50:  '#eef6f5',
          100: '#d5e8e6',
          200: '#a9cfcc',
          500: '#0d5c5f',
          600: '#0a4a4d',
          700: '#083c3f',
          900: '#052a2c',
        },
        // Yellow paper ticket: only for "it is someone's turn" and the customer's ticket
        ticket: {
          200: '#ffeaa0',
          400: '#ffd43b',
          500: '#f2c01d',
        },
        // Neutral with a hint of petrol. 400 and darker are readable as text on white
        gray: {
          50:  '#f3f6f4',
          100: '#e7ecea',
          200: '#d5dddb',
          300: '#b4c1be',
          400: '#61716f',
          500: '#52615f',
          600: '#42514f',
          700: '#2f3d3b',
          800: '#1d2a29',
          900: '#0f1c1b',
        },
      },
    },
  },
  plugins: [],
}
