![Crumpled. Every dent tells a story.](public/assets/img/og-image.jpg)

# Crumpled

> **Every dent tells a story.**

[![Play Crumpled](play-the-game.svg)](https://crumpled.games.trovster.com)

A single-car crash sandbox on Blackridge Pass. Hold the accelerator to launch from the left ramp, land on the road and run into the striped barrier. A short right turn at speed lines the car up with the pit. The right lane drops away for 18 metres before the road resumes above a 5-metre wall. Hold the turn through a gap in the guardrail to roll down the cliff, or steer left into the pines.

## How to play

| Action | Keyboard or mouse | Touch |
| --- | --- | --- |
| Drive | W or ↑ | Hold Gas |
| Brake, then reverse | S or ↓ | Hold Brake |
| Steer | A and D or ← and → | Hold either arrow |
| Stop without reversing | Shift | Release Brake at a stop |
| Cycle speed (1× → ½× → ¼× → 1×) | Space | Tap the stopwatch |
| Switch view | C | Camera |
| Look around | Drag | Drag |
| Zoom | Mouse wheel | |
| Start a fresh run | R | Reset arrow |
| Pause | P or Esc | Pause |
| Sound | M | Speaker |
| Fullscreen where supported | F | Fullscreen |

Once the wreck settles, drag to inspect it. **Replay** starts shortly before the first impact. The camera and slow motion controls still work. The impact speed is the highest vehicle speed recorded immediately before a damaging contact. The drop is measured below the starting road.

## Running locally

Use Node 24 or newer. Run `npm ci` and `npm run dev`. Add `?touch=1` to try touch controls on desktop. WebGL 2 and WebAssembly are required.

- `npm test` checks the jump, pit, trees, cliff, brakes, damage, visible geometry, reset, replay, haptics and offline cache.
- `npm run build` type-checks and builds the static site in `dist/`. Use `npm run preview` for a local production preview.
- `npm run startup` generates the iOS launch images with Python and Pillow. The Pages workflow runs it before building. [Artwork notes](docs/artwork.md) cover the other images.

The production worker caches the local assets on HTTPS or localhost. A plain HTTP custom domain can play the game online. Deployments are configured by the Pages workflow on pushes to main. Set VITE_SITE_URL for absolute sharing metadata during a manual build.

## How a crash works

Rapier advances at 120 Hz. Four rays sample the surface beneath the wheels and apply spring, damper and tyre impulses at their contact points. Short keyboard and touch inputs get steering assistance on intact, level road. Steering stays manual during sustained turns, slides and departures.

The chassis uses separate body and cabin colliders. Contacts leave permanent offsets in a shared grid of 14,175 points. The rendered bodywork, trim and glass sample this grid, while the front, rear and roof collision envelopes shrink with major impacts. A tree concentrates the load in a narrow strip. The barrier buckles the entire front. Panels fold over ten simulation ticks. Window cracks spread from the stressed area and fragments break out of the panes. Wheels lose grip as the suspension bends. All four wheels, both doors, the bonnet, boot lid, both bumpers and both mirrors can detach as independent rigid bodies. Small debris, sparks and smoke are visual effects. The game replays the fixed-step inputs with a fresh world.

The car in this build is an original procedural interpretation of a 1972 Datsun 240K GT. The linked Sketchfab mesh is not bundled. The chassis and crush zones approximate vehicle damage for play. [The project plan](docs/plan.md) includes the intended model source and integration details.

## Crash sounds

Web Audio layers short, synthesised metal impacts, glass, tearing and loose debris according to the hit and which parts failed. Sliding bodywork drives a separate scrape loop. The game includes no third-party recordings.

To use recordings, put WAV, MP3 or Ogg files in [src/sounds](src/sounds/README.md) and rebuild. Start with `crush.wav` for the main metal impact. Each layer supports multiple takes.
