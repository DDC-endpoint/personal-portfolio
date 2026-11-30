// Single source of truth for site-wide constants reused across components.
// Update these here rather than hunting through individual sections.

export const YEAR = 2026;

// The site's origin: canonical URLs, JSON-LD ids, absolute links.
export const SITE = "https://damiandc.com";

export const EMAIL = "hello@damiandc.com";

// WhatsApp click-to-chat ("WhatsApp API" link). Number must be full
// international format, digits only — country code + number, no "+", spaces,
// or leading 0. Sri Lanka country code is 94 (e.g. 077 123 4567 -> 94771234567).
export const WHATSAPP = "94777120272";
export const WHATSAPP_MESSAGE = "Hi Damian, I'm interested in a website —";
export const WHATSAPP_LINK = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

export const AVAILABILITY = `Available · ${YEAR}`;

// The site's four pages: the nav (desktop and the mobile menu) and the
// footer (Phase 6, Damian). Sections are reached by scrolling, so there are
// no in-page anchors here.
export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/portfolio", label: "Work" },
  { href: "/services", label: "Services" },
  { href: "/privacy", label: "Privacy" },
];

// V5 nav: the two primary links shown beside the logo, and the call to action.
export const NAV_PRIMARY = [
  { href: "/portfolio", label: "Work" },
  { href: "/services", label: "Services" },
];
export const TALK = { href: "/#contact", label: "Let's talk" };

// V5 hero status line and HUD readout (the level is the year of study).
export const STATUS = { label: "Online", activity: "Building websites" };
export const HUD = {
  player: "P1",
  level: 2,
  levelNote: "Year 2, BSc (Hons) Computer Science",
  xp: 0.7, // fraction of the bar filled, 0 to 1
};

export const VERSION = "v:05";

// Social channels — also the Person's `sameAs` in lib/structuredData.js (minus Discord).
export const SOCIALS = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/damian-de-cruz/", handle: "@damian-de-cruz" },
  { label: "GitHub", href: "https://github.com/DDC-endpoint", handle: "@DDC-endpoint" },
  { label: "Instagram", href: "https://www.instagram.com/damian._.dc", handle: "@damian._.dc" },
  { label: "Discord", href: "https://discord.com/users/1123626535786659910", handle: "enderguardian_22" },
];
