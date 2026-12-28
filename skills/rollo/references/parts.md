# Rebuilding the interface

Rebuild each part as HTML and CSS and get it exactly right: structure, proportions, colours, borders, radii, shadows, type, icons and labels. Someone who uses the product every day must recognise it at once. Read the files that define each part and its theme. Where the code is not web code, translate it faithfully. Take values from the code, never from memory of what such a thing usually looks like.

- Build each part at the size it will be filmed: 2.5 times its size in the app, everything in proportion (radius, border, padding and icons too), so its text is 26 to 40px.
- Give every piece that could move on its own (a button, a row, an icon, a label, a value, a highlight behind a row) its own element with a clear class name, and write one comment line at the top of each part listing those classes.
- For states (selected row, pressed button, checked box, second value) include the element for the state, hidden with opacity:0, so a scene can bring it in.
- Use {{keys}} for the content that changes from scene to scene.
- Every class is prefixed with its part's name, so parts never disturb each other.
- No animation here except loops that are always on, such as a blinking caret or a spinner.
- Content is specific and real: names, times and sentences a person using this product would have.

## The file

```
@@css
(one stylesheet for all parts)
@@part name-of-part
(its HTML)
...one @@part for each part...
@@words
(JSON: default text for any {{key}} used in the parts)
@@pics
(JSON: asset id for any data-pic used in the parts, or {})
```

## Judging it

Look at the drawn parts beside the real pictures with a hard eye: wrong proportions, wrong colours, misaligned icons, broken layout, text spilling out, missing details, anything that looks like a rough copy instead of the real thing. Name three differences before you allow yourself to say there are none. Every part has to look finished and beautiful at this size, because every scene is made of them.
