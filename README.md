# Chalkline

**A live tutor that sees your screen, talks with you, and teaches on its own whiteboard.**

Share your screen and just talk. Chalkline follows what you're working on, answers out loud, explains ideas step by step on a live whiteboard, adapts problems to your level, and tracks how you're doing compared to where you should be for your grade.

- **Live site:** _(GitHub Pages link — see the repository "About" section)_
- **Documentation portfolio:** `portfolio.html` (print to PDF from the page)

## Features

| | |
|---|---|
| 🖥️ **Sees your screen** | Detects activity, reads on-screen text, recognizes topics and problems like `3x + 5 = 20`, and checks in when you seem stuck. |
| 🗣️ **Talks with you** | Continuous speech recognition, spoken replies with captions, interruptions, "slow down", "repeat that". |
| ✍️ **Teaches on a whiteboard** | Animated handwriting, graphs, fractions, triangles, and code traces, plus pen, highlighter, eraser, undo, and save. |
| 📈 **Adapts to you** | Problems at three difficulty levels chosen from your mastery; hints revealed one step at a time. |
| 🎯 **Knows where you should be** | Bayesian Knowledge Tracing mastery per skill, compared with a grade-level benchmark curve; ahead / on track / behind. |
| 🔒 **Private** | No accounts or servers. Everything is processed and stored in your browser. |

**Skills:** Adding Fractions · Binary Numbers · Solving Linear Equations · Loops in Code · Slope · Pythagorean Theorem · Factoring Quadratics

## Run it locally (Visual Studio Code)

1. Open this folder in VS Code (**File → Open Folder…**).
2. Install the recommended **Live Server** extension when prompted.
3. Right-click `index.html` → **Open with Live Server**.

Or from a terminal:

```bash
python3 -m http.server 5500
```

then open <http://localhost:5500>. Use **Chrome or Edge on desktop** for full voice support.

## Tests

```bash
node tests/curriculum.test.mjs
```

Generates 4,200 problems across every skill and level and checks each against its own answer, plus tests for spoken-number parsing, screen-text problem detection, and topic detection.

## Project structure

```
index.html          landing page
app.html            tutoring studio
portfolio.html      documentation portfolio
css/style.css       styles
js/app.js           user interface wiring
js/tutor.js         conversation engine
js/curriculum.js    skills, problem generators, lessons
js/progress.js      mastery and pace tracking
js/whiteboard.js    drawing engine
js/voice.js         speech in and out
js/screen.js        screen watching and reading
tests/              automated tests
```

## Credits

- [Tesseract.js](https://github.com/naptha/tesseract.js) — Apache 2.0
- [Caveat](https://fonts.google.com/specimen/Caveat) and [Inter](https://fonts.google.com/specimen/Inter) fonts — SIL Open Font License

## License

MIT — see [LICENSE](LICENSE).
