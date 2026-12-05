# Chalkline

**Math you can hear, explore, and talk through: built for blind and low-vision students.**

Math class leans on pictures: graphs, number lines, triangles, worksheets full of diagrams. Chalkline turns each of them into something a student can **hear, walk through with the keyboard, and talk about** with a conversational tutor. A visual whiteboard stays in sync for sighted teachers and classmates.

- **Live site:** https://isarashid229-ctrl.github.io/chalkline-orbit-58/
- **Developer guide:** [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md): architecture, algorithms, custom vs. third-party code
- **Documentation portfolio:** `portfolio.html` (print to PDF from the page)

## Features

| | |
|---|---|
| 🗣️ **Conversational tutor** | Ask any math question in your own words (typos and mishearings are fine): it solves equations, finds distances, areas, percents, derivatives, and explains about 70 math ideas. Interrupt at any time. Say "repeat", "simpler", "more detail", "pause", or "stop". It explains the graph or shape you're on without ever saying "look at". |
| 🎧 **GraphSense** | Hear any graph: pitch is height and stereo is left to right, with distinct sounds for roots, the y-intercept, turning points, asymptotes, and holes. Adjustable speed, pitch range, and stereo width. Compare two functions by ear. |
| ⌨️ **Keyboard explorer** | Arrow keys walk the curve and speak coordinates. `]` and `[` jump between key points. The cursor never skips past a root. Ask "where am I?" or "what's the slope here?" |
| 🔺 **Accessible geometry** | "Draw a right triangle with legs 3 and 4." Walk around the vertices and sides, hear angles and lengths, change a side or scale it, and hear what happened to the area and perimeter. |
| 🎯 **Adapts to you** | Tracks mastery of each idea, spots misconceptions (like mixing up roots and the y-intercept), and learns whether you like more or less detail and exploring first or explanation first. |
| 📄 **Worksheet upload** | Upload a photo or text file. Equations, problems, and shapes become explorable. Diagrams it can't read are flagged plainly, never guessed. |
| ♿ **Accessibility first** | Screen-reader mode with live regions, full keyboard control, high contrast, text up to 160%, large-print board, reduced motion, configurable shortcuts, and optional haptics through real hardware. |

**Demo lesson:** say or click **"Parabola lesson"**. The tutor graphs y = x² − 2x − 3, plays it, then asks you about its shape, vertex, roots, y-intercept, and slope. It gives feedback about *why* an answer was wrong and ends with a personal summary.

Chalkline is math only. It has 18 practice skills grouped into Numbers, Algebra, Geometry, Graphs, and Calculus, plus screen sharing and a live whiteboard.

## Run it locally

```bash
python3 -m http.server 5500
```

Then open <http://localhost:5500>. Use **Chrome or Edge on desktop** for full voice support. There is no build step.

## Keyboard

| Key | Action |
|---|---|
| G | Go to the graph explorer |
| Arrows | Move along the graph or around the shape |
| ] / [ | Next / previous key point |
| Space | Play the graph as sound (Shift+Space plays all graphs) |
| Esc | Stop sound |
| P · M · T · H · R | Play · mic · type · hint · repeat |
| A | Accessibility settings |
| ? | All shortcuts |

Single-key shortcuts can be switched to Alt+Shift+key in the accessibility settings for screen-reader users.

## Tests

```bash
npm test
```

There are 61 automated tests:

- **Math engine:** parser, spoken math, polynomial detection, and quadratic analysis.
- **Analysis:** asymptotes, holes, and domains.
- **Transformations and geometry.**
- **Command understanding.**
- **Sound:** pitch and pan mapping, and sweep cues.
- **Lesson checkers and misconception detection.**
- **Worksheet extraction.**
- **Any math question:** equations, coordinate geometry, percents, statistics, calculus, typo-tolerant idea matching, and off-topic detection.
- **Practice library:** 10,800 generated problems across 18 skills.

## Project structure

```
app.html               studio (tutor, whiteboard, explorer, settings)
js/math/               parser, analysis, scene, geometry, commands, question answering (ask.js), idea explanations (concepts.js), typo-tolerant matching (fuzzy.js)
js/audio/sonify.js     graph sonification and sound cues
js/graphsense.js       keyboard/voice explorer
js/sceneview.js        draws the shared scene on the whiteboard
js/lessons/            guided quadratic lesson and graph/shape practice
js/misconceptions.js   common-mistake detection
js/progress.js         learning profile (mastery, misconceptions, preferences)
js/tutor.js            conversation engine
js/voice.js            speech in and out
js/worksheet.js        worksheet reading
js/haptics.js          optional vibration drivers
tests/                 automated tests
```

## Credits

All math, sound, geometry, and tutoring code was written for this project. Third-party pieces:

- [Tesseract.js](https://github.com/naptha/tesseract.js): text recognition, Apache 2.0
- [Caveat](https://fonts.google.com/specimen/Caveat) and [Inter](https://fonts.google.com/specimen/Inter) fonts: SIL Open Font License

## License

MIT. See [LICENSE](LICENSE).
