# Chalkline

**A live tutor that sees your screen, talks with you, and teaches on its own whiteboard.**

Share your screen and just talk. Chalkline follows what you're working on, answers out loud, explains ideas step by step on a live whiteboard, adapts problems to your level, and tracks how you're doing compared to where you should be for your grade.

- **Live site:** _(GitHub Pages link — see the repository "About" section)_
- **Documentation portfolio:** `portfolio.html` (print to PDF from the page)

## Features

| | |
|---|---|
| 🖥️ **Sees your screen** | Detects activity, reads on-screen text, recognizes topics and problems like `3x + 5 = 20`, and checks in when you seem stuck. |
| 🗣️ **Talks like a person** | Always-on listening with instant interruption (barge-in), echo and background-noise filtering, backchannel detection ("mm-hm" vs. "wait"), resumes where it left off, natural phrasing and pauses, live word-by-word captions, and an animated orb for listening / thinking / speaking. |
| ✍️ **Teaches on a whiteboard** | Animated handwriting, graphs, fractions, triangles, and code traces, plus pen, highlighter, eraser, undo, and save. |
| 📈 **Adapts to you** | Problems at three difficulty levels chosen from your mastery; hints revealed one step at a time. |
| 🎯 **Knows where you should be** | Bayesian Knowledge Tracing mastery per skill, compared with a grade-level benchmark curve; ahead / on track / behind. |
| 🔒 **Private** | No accounts or servers. Everything is processed and stored in your browser. |

**38 skills from kindergarten to college:** Math (addition → integrals), Science (states of matter → quantum photon energy), English (parts of speech → AP rhetoric), SAT/ACT prep, college essays (with a draft reviewer), and computer science.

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

Generates 22,800 problems across all 38 skills and every level and checks each against its own answer, plus tests for spoken numbers, multiple-choice answers, screen-text problems, topic detection, the essay reviewer, and voice echo filtering.

## Project structure

```
index.html          landing page
app.html            tutoring studio
portfolio.html      documentation portfolio
css/style.css       styles
js/app.js           user interface wiring
js/tutor.js         conversation engine
js/curriculum.js    skill library and topic detection
js/subjects/        math, science, english, test prep, essays, shared kit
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
