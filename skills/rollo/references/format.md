# How a scene is written

A scene is HTML and CSS on a stage. CSS @keyframes make all the motion. There are no scripts, no transitions, no hover rules, no web addresses and no outside files: they are removed.

- Time: every animation is placed on the scene's own clock with animation-delay in seconds, and is moved frame by frame, so it is exact. Example: "animation: in .6s cubic-bezier(.16,1,.3,1) .4s both".
- Entering and leaving on one element: "animation: in .6s ... .4s both, away .35s ... 2.9s forwards". The later one uses "forwards" only. Two animations must not drive the same property at the same time: transform is ONE property. When something must move, scale and rotate on separate clocks, nest wrappers, one per motion, or use the separate properties translate, scale and rotate.
- A camera: wrap everything in one div.cam {position:absolute; inset:0; transform-origin:0 0} and animate its transform. To put stage point (x, y) in the middle at zoom z, use transform: translate(calc(960px - x*z), calc(540px - y*z)) scale(z), with the numbers worked out (the middle is half the stage's own size). Zoom stays crisp: everything is drawn live. Headlines that should not move with the camera go outside it.
- An element that waits before it appears needs "both", or it is visible from the start.
- The stage is position:relative-like: put things with position:absolute in stage pixels. The origin is the top left.
- Backgrounds that fill the whole frame go on an element with the attribute data-bg (position:absolute; inset:0). Without one, the film's own soft backdrop shows through, in the scene's tone.
- Words: every piece of text a person might want to edit is written {{key}} in the HTML, with its value in the words list. *Stars* around words in a value give them class "hot" (accent colour). Tiny interface text such as menu labels may be written directly.
- Pictures: <img data-pic="key"> with the asset id in the pics list. Give it width, height and object-fit yourself. The app icon is a picture too.
- Shared parts: <part name="composer" class="..." style="..."></part> drops in a part from the film's kit. Its inner elements can be styled and animated from this scene's CSS through its classes: ".composer .send{animation:press ...}". A part takes its size from its content; scale it with the scale or zoom property on a wrapper.
- data-repeat="12" on an element makes 12 of it, each with --i (0,1,2...), --n, and three fixed random numbers --r1 --r2 --r3 (0 to 1). Use them in calc(): "animation-delay:calc(.2s + var(--i)*.05s)".
- data-split="words" or "letters" on an element puts each piece in a span.u with --i, for staggered type: ".head .u{animation:up .7s cubic-bezier(.16,1,.3,1) calc(.1s + var(--i)*.06s) both}".
- data-type="1.2 0.9" makes the element's text type itself, starting at 1.2s and taking 0.9s, with a caret. Real typing is 14 to 24 characters a second. data-caret="none" leaves the caret out. The element grows as it types, so give its box a fixed size.
- data-count="16 148 1.1 0.8" counts a number from 16 to 148, starting at 1.1s, over 0.8s. A fifth number sets decimals.
- <i data-cursor></i> is the pointer, 54px, its tip at its top left corner. Move it with keyframes on left and top or translate, ease in and out, and arrive 0.1s before it presses. A press is the cursor and the pressed thing both scaling to about .94 and back within .22s. Set --cursor to colour it. Its position must land INSIDE the thing it presses: work out the pixels.
- Variables: --t (seconds since the scene began) and --p (0 to 1) for slow continuous drift, as in "rotate:calc(sin(var(--t)*1rad)*1deg)". --k1 to --k6 are numbers you can animate in keyframes and use in calc(), clip-path, gradients and so on.
- Colours: --accent --on-accent --ink --sub --bg --bg2 --card --card-ink --card-sub --line follow the film's colour and the scene's tone. Use them for the stage and headlines. The product's own interface keeps its own real colours. Fonts: --font (the film's display face, with --weight and --track), --mono. System faces are also there: system-ui, ui-rounded, ui-serif, ui-monospace.
- SVG is welcome for icons, lines that draw themselves (stroke-dasharray with pathLength="1"), masks and shapes. So are clip-path, mask, offset-path, 3D transforms (perspective on the parent), backdrop-filter and mix-blend-mode. Icons are clean 24px line icons, drawn correctly.
- Headlines usually start at 76 to 120px and may be far larger when the type is the picture. Nothing that matters is under 26px on the stage. Keep headlines at least 90px from every edge, unless type runs off the frame as part of the design. Interface text that must be read is at least 40px on screen at that moment, counting every scale and zoom; text that is only texture may be smaller.
- The editor draws with Safari's engine and the video with Chrome's. Gradients (in background-image and mask-image) and the d of an SVG path cannot be animated the same way in both: drive a gradient with --k1 to --k6, and change shapes with clip-path:path().
- Check your arithmetic: where every element sits at the first frame, at the key moment and at the last frame. Nothing may overlap or get cut off by accident. Everything the plan promises must actually be visible.

## The file

A scene is these five sections, each starting on its own line with @@, in this order, and nothing else:

```
@@html
(the HTML)
@@css
(the CSS)
@@words
(JSON object: key to text)
@@pics
(JSON object: key to asset id, or {})
@@cues
(JSON list of sounds on the clock: {"t":1.2,"kind":"click|pop|tick|whoosh|rise|thud|chime|slide","gain":0.1 to 1}. A press is click, a thing landing is pop or thud, typing is a few soft ticks, a big move is whoosh. As many as the scene needs, often 3 to 12, exactly when the thing happens.)
```
