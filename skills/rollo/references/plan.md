# Planning the film

The plan decides whether the film is good. Spend a third of all your effort here.

## Study first

Read the interface code itself (components, styles, theme files, view code, whatever language it is in) until you know what the main screens are made of: their real colours, radii, fonts, spacing, labels, icons, states and what happens when a person uses them. Look at every picture. Usually 8 to 20 files. Do not plan from the README alone: a film planned from a README looks like a README.

## Find the film

1. What does this product do that nothing else does? What is the moment where someone says "oh, I want that"?
2. What is the one piece of real content we follow, and what happens to it?
3. What is the visual idea only THIS product could have? Take it from what the product is about: its own objects, gestures, shapes, sounds and way of moving. A voice app moves like speech. A board moves like cards on a table. A sampler moves on the grid. Everything about the film (staging, type, pace, colour, transitions) follows from that idea.

Write down three different ideas in one line each before choosing. The first is nearly always the one everybody has. Then test the one you choose: put another product's name in the plan. If it still works, throw it away and take another.

## The usual way out

These are what everyone makes, so they are off the table: no logo and tagline fading in on an empty stage, no list of features as text, no fan of cards, no wall of screenshots, no big statistic on a coloured background, no terminal that only types, no generic end card.

- The opening must already be the product doing something within the first second, and the name can arrive as part of that.
- The ending must come out of the film's own idea, and it must show the name, what it is in one short line, and where to get it (word key "link", copied exactly from the notes; leave it out if there is none).

## The scenes

Let the idea decide how many scenes there are and how long each one lasts. Most good films have been 7 to 9 scenes of 2.4 to 5 seconds, 24 to 36 seconds in all. One long unbroken shot, or a burst of very short ones, is just as welcome when the idea asks for it (a scene can last 0.6 to 12 seconds). For each scene decide the shot first: how close, from where, what fills the frame, how the camera moves, and where the headline sits if there is one. Read your shots in a row: if two neighbours look alike with your eyes half closed, change one.

Then write the beats on a clock, precisely enough that an animator could work from them: what is on the stage, how big, where, what acts, what answers. "0.0 the menu appears" is not a beat. "0.4 the pointer presses the 640 by 96 field at (960, 356); 0.5 its menu drops 12px and opens, three rows, 0.05s apart" is one.

Write "enter" and "leave" as exact pictures of the first and last frame, with positions, sizes and colours in pixels, and make each "enter" match the "leave" before it wherever the joint is a match cut. Scenes are made separately, so what you write there is all they share.

## The joints

Use {"type":"cut","duration":0} for a match cut, where both frames hold the same thing in the same place. It is usually the strongest joint. Others, most often for a change of chapter: flow, zoom, push (dir), slats (dir), mosaic, iris, drop, sweep (dir), fade, 0.4 to 0.8 seconds, during which both scenes are on screen.

## The parts

List the parts of the interface that appear, 4 to 9 of them, as small as they are used (a composer, a menu, a card, a row, a toolbar, a pill), with their exact look and the files they come from. They are rebuilt once and shared by all scenes. Name the parts scenes really show close up, not whole windows.

## What the plan looks like

Only JSON:

```json
{"product":"what it is and its one great moment","concept":"the film's idea in 2 sentences","object":"the content we follow, with its exact text","theme":{"accent":"#rrggbb, the product's own vivid colour, readable on white and near-black","font":"inter|geist|bricolage|space|serif","backdrop":"studio|plain|dots|grid|aura"},"music":"pulse|bright|drift|night","parts":[{"name":"kebab-name","what":"exact description: structure, sizes, colours, radii, type, icons, states, sample text","files":["path"]}],"scenes":[{"title":"2 to 3 words","idea":"one sentence a person editing the film would understand","shot":"close-up, medium, wide, full-bleed...: what fills the frame and how much of it, the camera move with its times, where the headline sits","beats":["0.0 ...","0.4 ..."],"enter":"...","leave":"...","words":{"headline":"..."},"pics":{"key":"asset id"},"parts":["name"],"duration":3.6,"tone":"light|dark|accent","out":{"type":"cut","duration":0}}]}
```

## Before you go on, answer honestly

- Could this film belong to another product? Then it is not finished.
- In every scene, what acts and what answers? If a scene has neither, know exactly why it is there.
- Where does each headline sit, and which scenes are better without one?
- What is the most daring moment in the film? If there is none, find it.
- What would a rival studio be jealous of?
- What is the first second? Is something already happening?
- Is every feature, number, shortcut and link in the notes or the code?
