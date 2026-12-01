// Simple monochrome brand marks for the footer social pills. Drawn for this
// site as plain shapes (no third-party icon set); each fills or strokes with
// currentColor, so it follows the pill's text colour in both themes.
const base = { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", focusable: "false", fill: "currentColor", className: "shrink-0" };

const MARKS = {
  LinkedIn: (
    <svg {...base}>
      <path d="M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Zm-.4 7.2v9.6h3V9.2h-3Zm1.5-4.6a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5ZM10 9.2v9.6h3v-5.1c0-1.4.7-2.1 1.7-2.1s1.5.7 1.5 2.1v5.1h3v-5.7c0-2.5-1.3-3.7-3.2-3.7-1.4 0-2.3.7-3 1.6V9.2h-3Z" fillRule="evenodd" />
    </svg>
  ),
  GitHub: (
    <svg {...base}>
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  ),
  Instagram: (
    <svg {...base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  ),
  Discord: (
    <svg {...base}>
      <path d="M8 4.5c-1.6.3-3 .8-4.3 1.5C1.6 9.4.9 12.9 1.1 16.3c1.6 1.2 3.2 1.9 4.9 2.3l1-1.7c-.6-.2-1.1-.5-1.7-.8l.4-.3c3.3 1.5 6.8 1.5 10.1 0l.4.3c-.5.3-1.1.6-1.7.8l1 1.7c1.7-.4 3.3-1.1 4.9-2.3.3-3.9-.6-7.3-2.6-10.3-1.300-.7-2.700-1.200-4.300-1.500l-.5 1c-1.100-.2-2.100-.2-3.200 0L8 4.500Zm.2 6.200c.9 0 1.600.8 1.600 1.800s-.7 1.800-1.600 1.800-1.600-.8-1.600-1.800.7-1.800 1.600-1.800Zm7.600 0c.9 0 1.600.8 1.600 1.800s-.7 1.800-1.600 1.800-1.600-.8-1.600-1.800.7-1.800 1.600-1.800Z" fillRule="evenodd" />
    </svg>
  ),
};

export default function SocialIcon({ name }) {
  return MARKS[name] ?? null;
}
