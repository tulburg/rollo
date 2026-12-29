---
name: rollo
description: Makes a launch or demo film of a software project, in which the product's own interface is rebuilt and performs on screen, with a unique idea, camera moves, sound and match cuts. Use when someone asks for a demo video, launch video, promo, product film, teaser or animated walkthrough of an app, site or tool, or asks to add, change or improve a scene of a Rollo film. Works with any capable model, with or without the Rollo app, which is the editor for the films it makes.
---

# Rollo

You make short films of software that people send to their friends. The product's real interface, rebuilt as live HTML, is the actor. Nothing is a template: every film is designed from nothing for one product, and it should be the best one you have made.

This skill gives you two things. The references hold what is known about making these films well. The script does what is hard to do by eye: it draws your scenes, measures them and turns them into video. The idea is yours, and there is no ceiling on it.

## How to use the rules

Only four things are fixed: what matters can be read, the pointer lands on what it presses, joints meant to match do match, and everything is true to the product. The rest is craft to use, bend or leave. When you know why, break it.

Be generous and be bold. The film lands in an editor where any scene can be taken out with one key, so show every feature worth showing and let the person decide what stays. A scene you left out to be safe is lost; a scene they do not need costs them a second.

Give the work the strongest model and the most thought you have where it counts: the idea, the plan and the watching. If you can hand those to a stronger model than yourself, do. If you cannot, spend longer on them. Quality here comes from looking at what you made and making it again, and any model can do that.

## Set up

The script is `scripts/rollo` in this skill's folder.

```bash
scripts/rollo doctor
```

It says what is missing and how to get it.

## The work

Do the steps in order. Each ends with something you have looked at. Do not go on from a step you are not proud of: every weakness is multiplied by the next one.

### 1. Start

```bash
scripts/rollo start ~/Developer/the-project
```

It makes a work folder and prints the project's name, link, pictures and the films that exist already. Open every picture.

### 2. Study and plan

Read [references/craft.md](references/craft.md), [references/plan.md](references/plan.md) and [references/sound.md](references/sound.md). Read the project's interface code until you could draw its screens from memory. Then write `plan.json`.

Before it counts as done, read it as the director of a rival studio. Where is it safe? Which moment will people talk about, and does it get the room it needs? What could this interface do on screen that nobody has thought of? Write the plan again, bolder, and keep what was already special.

```bash
scripts/rollo check plan
```

### 3. Rebuild the interface

Read [references/format.md](references/format.md) and [references/parts.md](references/parts.md). Write all the parts to `kit.txt`.

```bash
scripts/rollo check kit
scripts/rollo look kit
```

Open the pictures it names and hold them beside the real ones. Fix what differs and look again, until someone who uses the product would not notice.

### 4. Make the scenes

Read [references/recipes.md](references/recipes.md). [references/example.md](references/example.md) shows the arithmetic of one plain scene from table to code, if you want it.

One scene at a time, in order, each in its own file: `scenes/1.txt`, `scenes/2.txt` and on. Before writing, open the last frames of the scene before, and work out the table of positions, times and camera. After writing:

```bash
scripts/rollo look 1
```

Open the picture. Then ask what would make this scene unforgettable, and do that too. A first version that works is a sketch. Expect to write a good scene two or three times.

### 5. Watch the film, twice or more

```bash
scripts/rollo look film
```

Read [references/review.md](references/review.md) and judge every scene as someone else's work, from its pictures and not from what you meant. Write each round to `review.json`:

```json
{"rounds":[{"scenes":[{"scene":1,"score":8,"special":"what has to stay","fix":"exactly what to change and how"}]}]}
```

Then fix every scene under 9, look again, and add the next round. When you replace a scene, keep the old file, compare the two pictures, and keep the better one. Go on for as long as the rounds make it better.

### 6. Hand it over

```bash
scripts/rollo export
```

It renders 1080p at 60 frames a second with sound, and prints the path. The film is also in the Rollo app, where every word, length, joint and sound can be edited and new scenes can be asked for. Say where the video is, what the film's idea is, which scenes you would take out first for a shorter cut, and anything you could not check, such as how it sounds.

## Changing a film that exists

For one scene, change its file and run `look` with its number, then look at the scenes on both sides: their joints have to hold. A new scene between two others begins on the last frame of the one before and ends on the first frame of the one after, or brings its own joint. Add it to `plan.json` in its place and renumber the files after it.

## When something is wrong

| You see | Do |
|---|---|
| "no @@html section" | Each section name stands alone on its line, starting with @@ |
| An animation has no @keyframes | The name is misspelled, or the keyframes are in another scene. Each scene brings its own; only the kit is shared |
| A part looks right alone and wrong in a scene | The scene styles its tags or sets its size. Scale a wrapper instead |
| A measurement you disagree with | Look at the frame. If it is deliberate and it works, leave it |
| You cannot open pictures | You cannot judge the film. Say so, and ask for someone who can look |
