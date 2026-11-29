/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // A cor do escritório (white label) entra pela variável --brand.
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          soft: 'rgb(var(--brand) / 0.1)',
        },
        impacto: {
          favoravel: '#0f9d58',
          baixo: '#2563eb',
          atencao: '#d97706',
          alto: '#dc2626',
        },
      },
    },
  },
  plugins: [],
};
