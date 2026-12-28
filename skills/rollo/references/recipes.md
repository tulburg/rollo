# Working it out

Mechanics that are easy to get wrong, so that the difficulty goes into your idea and not into the arithmetic. They are tools, never a look: use what your idea needs, combine them, invent others. The numbers assume a stage of 1920 by 1080; for another shape use half of its own width and height as the middle.

## Lay it out before you write it

Write a table first: every element, its left, top, width and height on the stage, and the times it moves. Scenes go wrong in the arithmetic, not in the idea. Then do the camera, then the pointer.

## Camera

To put stage point (x, y) in the middle at zoom z: `translate(960px - x*z, 540px - y*z) scale(z)`, on a div.cam with `transform-origin:0 0`.

- The whole stage: z 1, point (960, 540) gives translate(0px, 0px) scale(1).
- Push in on a button at (1300, 420) at zoom 2: 960 - 2600 = -1640 and 540 - 840 = -300, so translate(-1640px, -300px) scale(2).
- How big will it be? Size times z. A 480px menu at zoom 2 is 960px, half the frame. That is about where it starts to be readable on a phone.
- What is still in the frame? 1920/z by 1080/z of the stage around the point. At zoom 2 around (1300, 420) that is x 820 to 1780 and y 150 to 690. If the headline or the edge of the background is crossed by that box, change something.

One keyframe rule holds the whole camera: `@keyframes cam{0%{transform:A}22%{transform:B}60%{transform:B}80%,100%{transform:C}}`. Ease each leg with animation-timing-function inside the keyframe: `cubic-bezier(.65,0,.2,1)` for a camera, never linear.

## Percentages from seconds

Percent = time / animation length * 100. In an animation as long as a 4s scene, 0.9s is 22.5%.

## Pointer and press

1. The pressed thing is at left 628, top 308, 664 by 96. Its middle is (960, 356). The tip of the pointer is its top left corner, so left:960px; top:356px puts the tip in the middle. A little right of the middle looks more natural.
2. The pointer lives inside div.cam, in stage pixels, so it stays on its target whatever the camera does.
3. It arrives 0.1s before the press. Press at 1.0s: `.ptr{animation:go .6s cubic-bezier(.3,.7,.2,1) .3s both, tap .22s ease-in-out 1s}` where go moves left and top, and tap is `50%{scale:.88}`.
4. The pressed thing answers at the same time: `animation:press .22s ease-in-out 1s` with `50%{scale:.95}`.
5. What it causes starts at 1.1s, never later than 1.3s.
6. The sound is {"t":1,"kind":"click","gain":.7}.

## Things that open, land and leave

- Menu: transform-origin at the edge it hangs from, from opacity 0, translate 0 -14px and scale .96 to rest in .32s; its rows follow with `animation-delay:calc(1.12s + var(--i)*.045s)`.
- Highlight under the pointer: one element behind the rows that moves from row to row. Do not fade four different ones.
- Something lands: translate from 0 -60px with cubic-bezier(.34,1.4,.64,1) in .5s, its shadow going from wide and pale to tight.
- Something leaves: .25s, cubic-bezier(.5,0,.9,.4), a shorter way than it came.
- One value becomes another: the old one goes up 40% of its height and fades in .18s, the new one comes from below in .32s, inside a box with overflow hidden. Numbers use data-count.
- Two states of one thing: both are in the HTML, on top of each other, and only opacity changes. Do not animate width or height of a box with text in it; animate clip-path or scale of the box behind the text.

## Match cut

Take the last frame of the scene before, with its numbers: the same element, the same place, size, colour and radius, the same background, the camera already where it was. In the first frame nothing else is there. From 0.05s on the scene goes its own way. The camera's last keyframe in one scene and its first in the next are often the same line of CSS.

## Layers

Order on the stage, back to front: data-bg, big type behind, div.cam with the interface and the pointer, headline. Give each a z-index. A headline over a busy interface is unreadable: move the interface away, or leave the headline out.

## Mistakes that keep coming back

| What you see | Why | What to do |
|---|---|---|
| An element is there from the first frame, then jumps | Its animation has a delay and no "both" | Add both |
| It arrives, then vanishes | A second animation with "both" holds its first keyframe | The later one gets "forwards" only |
| Camera and object fight | Two animations on transform | One wrapper for each, or translate, scale and rotate |
| The pointer presses beside the button | It was placed on the screen, not on the stage | Put it in div.cam and use the button's own pixels |
| The scene is a small card in a big empty frame | No camera | Push in until it fills half the frame |
| Everything enters, then nothing happens | The scene has no cause and effect | Something acts at 0.8s and something answers |
| Text wraps or grows the box while typing | The box has no fixed size | Set width and height, white-space:nowrap |
| A part looks wrong in one scene | The scene styles a tag, such as div or span | Style classes only |
| A headline touches the picture | Both were centred by eye | Work out where the picture ends, leave 60px |
| All scenes feel alike | The same entrance and the same zoom each time | Change how close, from where, and what moves first |

## Reaching further

Everything a browser can draw is available, at full quality and at any size. Most films use a tenth of it.

- **Depth.** `perspective:1800px` on a wrapper, `transform-style:preserve-3d` inside it, and parts at different translateZ. The camera can orbit an interface, look along it, or drop through its layers.
- **Shapes that become other shapes.** clip-path with `inset() round`, `polygon()` or `path()` animates between two shapes with the same number of points: a button becomes the window, a letter becomes the door.
- **Masks.** Type as a window onto the interface (mask-image or background-clip:text), light that sweeps and reveals, a gradient edge that wipes at the speed of a voice.
- **Numbers you drive.** --k1 to --k6 in keyframes feed calc(), sin(), cos(), clip-path, conic-gradient, hue and blur all at once, so one motion can move forty things that belong together. With data-repeat and --i that is a wave, a spectrum, a flock, a field.
- **Paths.** offset-path carries an object along a real curve, turning with it. stroke-dasharray with pathLength="1" draws a line exactly behind it.
- **Light.** mix-blend-mode, backdrop-filter and layered shadows that move with their object. SVG filters for goo, grain, displacement and glass.
- **Type as picture.** One word filling the frame, letters that part to let the product through, a line set along what it describes.
- **Time.** Slow a moment down, hold it, then let ten things land in half a second. Contrast in speed is felt more than speed.
