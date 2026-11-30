"use client";
import { useEffect, useRef, useState } from "react";

// The footer wordmark: rises from behind a line mask when it scrolls into
// view. Start state is hidden only under js: and motion-safe:, so no-JS and
// reduced-motion visitors see it in place. The text is in the server HTML.
export default function FooterWordmark({ children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className="overflow-hidden pb-[0.08em]">
      <span
        data-shown={shown}
        className="block font-display tracking-tightest leading-[0.9] text-[15vw] md:text-[10.5vw] text-ink js:motion-safe:data-[shown=false]:translate-y-full transition-transform duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
        {children}
      </span>
    </div>
  );
}
