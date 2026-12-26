# Page pictures follow the hour and the weather

- Date: 2026-12-26
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-25-the-picture-of-a-page-comes-with-that-page and ADR 2026-12-23-festival-what-falls-where)

## Context
Only Home had a dawn and a dusk, and only the scene over All articles had snow or petals in the air. The owner missed both in the pictures beside the other titles. There are thirteen of them in every theme, drawn one by one, and there will be about three hundred.

## Decision
- A picture is still drawn without a sky and without weather. `ownPage.ts` puts both on it, the same way for all: `inLowSun` a low sky behind it and a cool shade on what stands before that, but for what a lamp shines on, `withWhatFalls` the snow, the petals or the leaves. They pass before what stands still and behind what moves, so that no flake lies on a face or in a flame.
- What gives light in a picture asks `lamplight` whether it burns: always in the dark look, only at dusk and dawn in the light one. No picture looks at the hour in any other way.
- `Costume.falls` says what comes down in a theme, or why nothing does. It is a field of its own, because the scene over All articles keeps its own light amount.
- A picture can keep it out: `nothingFalls` is `true` where nothing comes down, or a path round what is under a roof. A room says `isInside`: nothing falls in it, and its low sky is only in its window, which `farAway(...).dusk` paints. `hasNoSky` is for places under the ground and behind the screens, and they have neither.
- What falls lies in the picture's own coordinates. So it thins out at the ends with the ground, takes the colour of the evening, is as large as the picture is, and is back where it began when the picture's minute is over. It begins at the top of a large card, and elsewhere no higher than the title's own row. Snow has depth: what is far away is small, slow and pale.
- At noon in the light look and at midnight in the dark one the low sky is not drawn at all, and the pictures are what they were.
- The page follows the clock like Home, and the same switch, "Dawn and dusk", turns it off. It works as long as Home's scene or the pictures of the other pages are on.

## Why
Drawing a dawn and the snow into every picture was rejected: it is the same work three hundred times, each a little different, and a lamp forgotten in one of them would burn at noon. `withFalling`, which the scenes use, was not taken for the pictures: it lays its flakes over the finished drawing, so they would end in a hard edge beside the words, stay white in the evening and lie on every face.
