/** @type {import('tailwindcss').Config} */
// Apple-inspired design tokens. Fonts: Apple's San Francisco via the system font stack
// (renders natively on macOS/iOS), Inter as the closest open-licence fallback elsewhere.
const sf = ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Helvetica Neue"', '"Inter Variable"', 'Inter', 'Helvetica', 'Arial', 'sans-serif']
const sfDisplay = ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Helvetica Neue"', '"Inter Variable"', 'Inter', 'Helvetica', 'Arial', 'sans-serif']

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: sf,
        display: sfDisplay,
        mono: ['"SF Mono"', 'ui-monospace', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        fg: '#1d1d1f',
        fg2: '#6e6e73',
        fg3: '#86868b',
        canvas: '#f5f5f7',
        fill: '#ebebf0',
        line: '#d2d2d7',
        brand: { 50: '#eef5fe', 300: '#68b2ff', 400: '#2997ff', 500: '#0077ed', 600: '#0071e3', 700: '#0066cc' },
        risk: { low: '#34C759', moderate: '#FFB800', high: '#FF9500', very_high: '#FF3B30' },
      },
      fontSize: {
        'body': ['17px', { lineHeight: '1.47', letterSpacing: '-0.022em' }],
        'hero': ['clamp(48px, 7vw, 96px)', { lineHeight: '1.04', letterSpacing: '-0.035em' }],
        'headline': ['clamp(36px, 4.6vw, 56px)', { lineHeight: '1.07', letterSpacing: '-0.028em' }],
        'eyebrow': ['clamp(19px, 1.8vw, 24px)', { lineHeight: '1.17', letterSpacing: '0.009em' }],
      },
      borderRadius: { tile: '28px', card: '18px' },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,.03)',
        glow: '2px 4px 12px rgba(0,0,0,.08)',
        pop: '0 20px 60px -20px rgba(0,0,0,.25)',
      },
      transitionTimingFunction: { apple: 'cubic-bezier(.28,.11,.32,1)' },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        scan: { '0%': { top: '0%' }, '100%': { top: '100%' } },
      },
      animation: { shimmer: 'shimmer 1.6s infinite', scan: 'scan 2.4s ease-in-out infinite alternate' },
    },
  },
  plugins: [],
}
