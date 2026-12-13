/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-muted': 'rgb(var(--surface-muted) / <alpha-value>)',
        'surface-elevated': 'rgb(var(--surface-elevated) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        'border-subtle': 'rgb(var(--border-subtle) / <alpha-value>)',
        text: 'rgb(var(--text) / <alpha-value>)',
        'text-muted': 'rgb(var(--text-muted) / <alpha-value>)',
        'text-subtle': 'rgb(var(--text-subtle) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-hover': 'rgb(var(--accent-hover) / <alpha-value>)',
        'accent-subtle': 'rgb(var(--accent-subtle) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        'success-subtle': 'rgb(var(--success-subtle) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        'warning-subtle': 'rgb(var(--warning-subtle) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        'danger-subtle': 'rgb(var(--danger-subtle) / <alpha-value>)',
        info: 'rgb(var(--info) / <alpha-value>)',
        'info-subtle': 'rgb(var(--info-subtle) / <alpha-value>)',
        maroon: {
          frame: 'rgb(var(--maroon-frame) / <alpha-value>)',
          brand: 'rgb(var(--maroon-brand) / <alpha-value>)',
          night: 'rgb(var(--maroon-night) / <alpha-value>)',
          card: 'rgb(var(--maroon-card) / <alpha-value>)',
          cream: 'rgb(var(--maroon-cream) / <alpha-value>)',
          glow: 'rgb(var(--maroon-glow) / <alpha-value>)',
        },
      },
      boxShadow: {
        premium: 'var(--card-shadow)',
        'premium-hover': 'var(--card-shadow-hover)',
      },
    },
  },
  plugins: [],
};
