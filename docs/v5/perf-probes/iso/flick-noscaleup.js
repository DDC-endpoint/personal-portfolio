(() => { const add = () => { const s = document.createElement("style"); s.textContent = `
@keyframes crt-off {
  0% { transform: scale(1, 1); filter: contrast(1) brightness(1); opacity: 1; animation-timing-function: cubic-bezier(0.7, 0, 0.95, 0.4); }
  30% { transform: scale(1, 0.004); filter: contrast(0) brightness(3); }
  38% { transform: scale(1, 0.004); filter: contrast(0) brightness(3.6); opacity: 1; }
  38.01%, 100% { transform: scale(1, 0.004); filter: contrast(0) brightness(3.6); opacity: 0; }
}
@keyframes crt-on {
  0%, 46% { transform: scale(1, 0.004); filter: contrast(0) brightness(3.6); opacity: 0; }
  46.01% { transform: scale(1, 0.004); filter: contrast(0) brightness(3.6); opacity: 1; animation-timing-function: cubic-bezier(0.2, 0.8, 0.35, 1); }
  64% { filter: contrast(1) brightness(1.2); }
  78% { transform: scale(1, 1); animation-timing-function: ease-in-out; }
  90% { transform: scale(1, 0.99); animation-timing-function: ease-out; }
  100% { transform: scale(1, 1); filter: contrast(1) brightness(1); opacity: 1; }
}`; document.head.appendChild(s); }; if (document.head) add(); else document.addEventListener("DOMContentLoaded", add); })();
