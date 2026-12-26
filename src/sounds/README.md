# Using recordings in Crumpled

Copy the clips here and run `npm run build`. The game recognises lower-case WAV, MP3 and Ogg extensions. The first part of the filename selects the layer. For multiple takes, use names like `crush-01.wav` and `crush-02.wav`. The mixer picks a take at random and falls back to synthesis until a recording decodes.

| Example | What to listen for |
| --- | --- |
| `crush.wav` | Short impact with crunching bodywork |
| `glass.wav` | Brittle window break with a scattering tail |
| `tear.wav` | A latch snapping or a panel ripping loose |
| `clatter.wav` | Small pieces of metal bouncing on tarmac |
| `landing.wav` | Suspension bottoming out |
| `pine.wav` | Timber splitting under load |
| `scrape.wav` | A seamless loop of metal dragging on asphalt |

Choose isolated takes with similar peak levels and trim any silence at the start. The production build includes and caches the audio files. Check distribution rights before adding recordings to a public repository or site.
