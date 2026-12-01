# Credits

Third-party work the site uses, and its licence.

## Fonts

### The signature: EMS Allure (from Allura)

`public/hero/signature.svg` and `lib/signature.js` (the designed "DDC"
signature on the About card) are drawn by `scripts/build-signature.mjs` from
the D and C glyphs of **EMS Allure**, a single-stroke font, reshaped by rule
(scaled, stretched, trimmed and joined) toward a written concept, with a
straight underline added. The signature is set in this typeface: it is not
anyone's real signature.

- **EMS Allure**: single-stroke conversion by Sheldon B. Michaels, SVG font
  conversion by Windell H. Oskay (Evil Mad Scientist), from the
  [svg-fonts](https://gitlab.com/oskay/svg-fonts) collection. Source, pinned:
  <https://gitlab.com/oskay/svg-fonts/-/raw/8c71f2d9e1a5292047bb88e5595a766241b82cc6/fonts/EMS/EMSAllure.svg>
- **Allura**, the typeface it derives from: Rob Leuschke,
  [TypeSETit](http://www.typesetit.com). <https://fonts.google.com/specimen/Allura>
  Its copyright line, as Google Fonts' `ofl/allura/OFL.txt` and `METADATA.pb`
  give it: "Copyright 2010 The Allura Project Authors
  (https://github.com/googlefonts/allura)". (EMS Allure's own file names its
  designers in its metadata and carries no separate copyright line.)
- **Licence**: both are under the
  [SIL Open Font License, Version 1.1](https://openfontlicense.org/open-font-license-official-text/)
  (the collection's copy, at the same commit as the font:
  <https://gitlab.com/oskay/svg-fonts/-/raw/8c71f2d9e1a5292047bb88e5595a766241b82cc6/fonts/EMS/OFL.txt>).
  The font file itself is not in this repository: the script fetches it from
  the pinned URL when it runs.

## Icons

### Social brand marks

`components/SocialIcons.jsx` (the footer social pills) uses the LinkedIn,
GitHub, Instagram and Discord marks from [Simple Icons](https://simpleicons.org),
released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
GitHub, Instagram and Discord are from simple-icons 16.39.0; LinkedIn is from
13.21.0, the last release that includes it. The paths are copied in; the package
is not a dependency. The brand marks themselves remain the trademarks of their
owners.
