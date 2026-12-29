# Rollo

Launch films for your projects. Name a project, and Claude designs, animates and checks the whole film from the project's real interface. Then perfect every second of it in the editor.

<a href="https://cdn.jsdelivr.net/gh/tulburg/rollo@main/docs/rollo.mp4"><img src="docs/rollo.webp" width="100%" alt="Moments from the Rollo launch film: code turns into a live interface, and scenes are stretched, reordered and cut together"></a>

**[Watch the whole film with sound](https://cdn.jsdelivr.net/gh/tulburg/rollo@main/docs/rollo.mp4)** (87 seconds). It was made with Rollo, and the app in it, Dusk, is invented.

Rollo is two things that share the same rules:

- **The Rollo skill** ([skills/rollo](skills/rollo/SKILL.md)) teaches an agent how to make a film: find the one idea only this product could have, rebuild its interface as live parts, animate them, watch the result and improve it. It has no templates.
- **The Rollo app** is the editor. It makes films with the same skill, and lets you change every scene, cut, word and sound.

## Install

Rollo runs on a Mac with Apple silicon and macOS 14 or newer. It needs:

- [Google Chrome](https://www.google.com/chrome), which draws the frames
- [ffmpeg](https://ffmpeg.org), which makes the video: `brew install ffmpeg`
- [Claude Code](https://claude.com/claude-code), signed in, which designs the films

Download the app from [Releases](https://github.com/tulburg/rollo/releases), unzip it and move it to Applications. It is not notarized by Apple, so macOS stops it the first time. Open System Settings, Privacy & Security, and choose Open Anyway.

## Use the skill on its own

Clone this repository (this also needs [Bun](https://bun.sh)) and link the skill into Claude Code:

```bash
git clone https://github.com/tulburg/rollo && mkdir -p ~/.claude/skills && ln -s "$PWD/rollo/skills/rollo" ~/.claude/skills/rollo
```

Then say "make a launch film of ~/Developer/my-app". The film also shows up in the app, ready to edit.

The rules can be read by any model, and they are a floor, not a ceiling. A stronger model still has better ideas and a better eye, so use the strongest one you have for the plan and the review.

## Make a film in the app

Pick a project from `~/Developer`. Claude:

1. studies the interface code and plans a film around one idea, then a second pass makes that plan bolder. The plan is generous, usually 50 to 100 seconds, and every scene can be taken out without leaving a hole;
2. rebuilds the real parts of the interface (fields, menus, cards, rows) as live elements, and checks them against the product;
3. designs and animates every scene;
4. watches the rendered film, scores each scene and redoes the weak ones, twice. A new version replaces the old one only when it is better.

It takes about an hour. Each finished stage is kept. If you reach your Claude limit, the film pauses, and Continue picks it up later. Set `ROLLO_MODEL` to use another model.

## Perfect it

- **New scene**: press + between any two scenes, or at either end, and say what should happen. Claude gets your message, the Rollo skill, and the scenes around it.
- **Stage** plays the film with sound. Point at any words in the picture and click to change them right there. Return keeps the change, Escape undoes it.
- **Timeline** holds the scenes. Between two of them, the button at the top changes the transition, the + at the bottom adds a scene, and the border itself drags to make a scene longer or shorter. Drag a card to move it. The strip below shows the whole film; drag its frame to get around.
- **Music** runs under the scenes as directions: Quiet, Groove, Hook, Break, Build, Drop and End. Rollo writes the first set from your film. Press the lane to add one, drag to move or stretch it, and say in your own words what should happen there. A Hit, a Stop or a Swell marks one moment. Each one moves with its scene.
- **Make the music** shows when the film uses a music model, and turns the directions into a real song (see [Music](#music)). Until then, and whenever the cut changes, Rollo's own band plays them at once.
- **Flow** lays every cut out as a strip of frames, so you can see how the film moves.
- **Ask Claude** in the sidebar, about the selected scene or, with nothing selected, the whole film. Drop in pictures or notes to go with your message. "Watch it and improve it" is a fine message too.
- **Film settings**, beside Export, holds the shape, size, music model, color and type.

The editor plays live and may skip a frame on a busy Mac. The exported video never does. To see a frame exactly as the video draws it, press X.

| Key | Does |
|---|---|
| Space | Play or pause |
| ← → | One frame, or ten with ⇧ |
| ↑ ↓ | Previous or next cut |
| / | Loop the nearest cut |
| L | Loop the selection |
| A | Add a scene |
| X | This frame as in the video |
| ⌘D, ⌫ | Duplicate, delete |
| ⌘Z, ⇧⌘Z | Undo, redo |
| ⌘K | Ask Claude |
| ⌘E | Export |

### Music

Rollo has a band of its own: seven styles that follow your directions and your cuts as you edit, and twenty effects that play in the key of the song. The music keeps a steady level, and each effect is set just above it, so you always hear both.

The band plays every film unless you choose another music model. In **Film settings**, pick [ACE Music](https://acemusic.ai) V1 Flash for a finished song, made on your Mac. It makes three takes, cuts each one to the film, and only keeps those whose drop and last hit are within 0.05 seconds of your cuts. If the model is not on your Mac yet, you can download it there. Rollo asks first, and gets it from its makers (12 GB, on a Mac with an Apple chip). It is not part of Rollo and has [its own license](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE), free under $500k yearly revenue. Without it, everything else works.

Films export to `~/Movies/Rollo` as MP4 (1080p or 4K, 60 frames a second, with motion blur), GIF or WebP. A WebP plays by itself in a README and is sharper than a GIF. The graphics and media chips do the work, eight pieces at a time, so 35 seconds of film take about 18 seconds on an M2 Max. Your films are kept in `~/Library/Application Support/Rollo`.

## Privacy

Everything is drawn and stored on your Mac. Claude Code reads the project you choose, and sends what it reads to Claude. If a project names a public website, Rollo also takes pictures of that site.

## Develop

```bash
bun install && bun run dev
```

```bash
bun run test
```

```bash
bun run app:build
```

| Folder | Holds |
|---|---|
| `skills/rollo` | The rules, and the `rollo` command agents use |
| `engine` | Draws every frame as a pure function of time (`own.tsx` plays a scene) |
| `server` | Reads projects, talks to Claude (`studio.ts`), renders and exports |
| `app` | The editor |
| `src-tauri` | The desktop window |

## License

MIT
