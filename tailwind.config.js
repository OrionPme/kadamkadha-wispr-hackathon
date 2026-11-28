/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx}'
  ],
  theme: {
    extend: {
      colors: {
        wa: {
          teal: '#075E54',
          emerald: '#00A884',
          darkHeader: '#1F2C34',
          darkBg: '#0B141A',
          darkCard: '#111B21',
          darkBubbleOut: '#005C4B',
          darkBubbleIn: '#202C33',
          lightBg: '#EFEAE2',
          lightBubbleOut: '#D9FDD3',
          lightBubbleIn: '#FFFFFF'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Malayalam', 'system-ui', '-apple-system', 'sans-serif']
      }
    }
  },
  plugins: []
};
