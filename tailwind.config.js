/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: {
          bg: '#0f1117',
          panel: 'rgba(23, 27, 38, 0.75)',
          border: 'rgba(255, 255, 255, 0.08)',
          card: 'rgba(30, 35, 48, 0.85)',
          accent: '#6366f1',
          accentHover: '#4f46e5',
        }
      },
      backdropBlur: {
        xs: '2px',
      },
      animation: {
        'pulse-glow': 'pulseGlow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'shimmer': 'shimmer 2.5s linear infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '1', boxShadow: '0 0 25px rgba(99, 102, 241, 0.4)' },
          '50%': { opacity: '0.6', boxShadow: '0 0 10px rgba(99, 102, 241, 0.1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        }
      }
    },
  },
  plugins: [],
}
