# Assets and dependencies

## Original and generated material

The Campus+ name treatment, orange graduation-cap and bowl mark in `public/campus.svg`, route illustration, layout and CSS are original prototype work. The product makes no claim to Swiggy branding. There is no official brand badge on fictional results. All photography-style imagery is synthetic. Portraits represent fictional identities. Images are illustrative across comparable meals and do not describe exact portions or preparation.

The built-in imagegen tool created four original source compositions. Local Sharp processing exported individual WebP tiles, scaled and compressed them. Source files were not downloaded from Swiggy or hotlinked. The menu fallback is the local hero image. The standalone document embeds the same files.

| Files | Purpose |
|---|---|
| `public/images/hero.webp` | Transparent biryani hero and menu fallback |
| `public/images/dish0.webp` through `dish15.webp` | Sixteen meal images |
| `public/images/service0.webp` through `service4.webp` | Five service icons |
| `public/images/person0.webp` through `person15.webp` | Eight chef and eight student portraits |

## Direct external packages

The complete versioned manifest is [package.json](package.json). Resolved cached package versions and upstream integrity metadata are recorded in [package-lock.json](package-lock.json). Optional packages missing from the cache may be resolved at install time.

- React, React DOM, React Is, React Router DOM, Zustand and TanStack React Query handle UI and data.
- Tailwind CSS, its Vite plugin, Framer Motion, Lucide React and Recharts handle styles, motion, interface icons and charts.
- Zod, React Hook Form when installed and qrcode handle validation, the budget form and QR generation.
- TypeScript, types for Node, React, React DOM and qrcode, Vite and its React plugin handle builds.
- ESLint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, Vitest, Playwright Core and the optional React Testing Library, DOM Testing Library and jsdom packages support checks.
- The optional Fontsource Plus Jakarta Sans variable package provides locally bundled type. System sans-serif is the offline fallback. Check the package’s included font terms before external distribution.
- Sharp and Prettier were local authoring tools only. Review all applicable generator, dependency and artwork terms before any authorized distribution.

## Image generation prompts

### Composition 1

High-end Indian food photography hero, wide landscape 3:2 image with transparent background. Top down straight overhead shot of an extremely appetizing authentic Hyderabadi chicken biryani in a single round rustic dark iron shallow handi filled with individual white and saffron orange yellow long rice grains, crispy brown fried onions, two prominent charred red-orange spiced chicken drumsticks, fresh mint and cilantro leaves, thin purple onion rings, sliced lime, beautifully styled. The bowl dominates the center, fills frame vertically but entirely visible. Small separate round dark bowl of white raita with cucumber on bottom left beside bowl, 3 loose mint leaves, red chilli pepper and scattered spices around edges. Tiny lime wedge top right. Strong directional natural light, tactile crisp textures, beautiful color contrast and soft realistic grounding shadows. All isolated cutouts. No text, no table, no people.

### Composition 2

One high-resolution food photography atlas, EXACT 4 columns and 4 rows of equally sized landscape rectangular photos. Full bleed NO gutters, NO borders, no captions, no type, no collage overlaps. Overall landscape 3:2. Every tile a different professional closeup food photograph, styled for premium Indian delivery app. Mouthwatering editorial, dynamic angles, rich natural contrast, sharp textures, garnished with herbs. Each dish centered filling its tile. Row 1 left to right: chicken biryani in black handi with red onions, mint and raita on dark wood; Bengali chicken potato curry in a rustic copper bowl red gravy cilantro with white rice on warm table; sizzling golden brown crispy masala dosa with chutneys and sambhar on banana leaf; saucy paneer butter masala in bowl with naan on charcoal background. Row 2: beautiful north Indian steel thali with rice chapati dal and veggies; gourmet crispy burger with lettuce; pizza Margherita basil sliced; creamy dal chawal rice bowl. Row 3: Indian fish curry with mustard; aloo posto diced potato curry; red rajma rice bowl; Kerala vegetarian meal with rice and side dishes served on banana leaf. Row 4: stacked stuffed parathas and curd; momos steamed with red chutney; Indian vegetable hakka noodles with red peppers; kathi rolls wraps paneer and vegetables. Maintain strict regular grid 4 by 4.

### Composition 3

One high quality sprite sheet for a mobile food app, wide landscape image. Across a single horizontal row, FIVE SEPARATE isolated chunky dimensional 3D app icons, evenly spaced on fully transparent background. Exactly 5 icons equal size in 5 equal columns on one line. Each centered with ample space. Premium tactile clay toy style, rounded and clean shapes, subtle highlights, very soft grounding shadow. Left to right: 1) bright tangerine orange delivery motor scooter with small cream insulated box, in side profile. 2) tilted golden yellow meal pass credit card with an embossed white fork and spoon in center. 3) tilted caramel brown and yellow auction gavel with small matching base. 4) stacked Indian mint green and stainless steel tiffin lunchbox with handle. 5) a glossy warm coral-orange chat bubble with white four-point sparkle star. No letters, no numbers, absolutely no text. No square background tiles. Keep all five objects fully in frame. Wide aspect ratio.

### Composition 4

Single square 4 by 4 perfectly regular grid contact sheet of 16 fictional Indian people, equally sized square headshots. Full bleed, no gutters between portraits, no borders, no text. Everyone is smiling naturally, centered, front facing, face fills center of each square with room around head, diverse complexions. Photoreal editorial photography soft daylight warm softly blurred backgrounds. Top two rows are 8 fictional adult Indian home chefs in their home kitchens, first row 4 different women aged 42-55 wearing colorful saris, second row woman, man, woman, man all middle aged. Bottom two rows eight different young Indian adult college students (age 21-23) on campus in casual clothing, first of these a handsome smiling male student with dark wavy hair and orange t-shirt, alternate male and female. Strict four columns by four rows.
