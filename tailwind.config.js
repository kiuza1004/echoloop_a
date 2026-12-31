/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#070a12',
          900: '#0d1320',
          800: '#141d2f',
          700: '#1d2940'
        }
      },
      fontFamily: {
        sans: [
          'Pretendard Variable',
          'Pretendard',
          '-apple-system',
          'BlinkMacSystemFont',
          'Apple SD Gothic Neo',
          'Noto Sans KR',
          'Noto Sans JP',
          'Segoe UI',
          'sans-serif'
        ]
      }
    }
  },
  plugins: []
};
