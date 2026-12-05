# Chalkline Developer Guide

This guide explains how Chalkline works inside: how the pieces fit together, which algorithms they use and why, and which code was written for this project versus taken from outside.

## 1. The problem and the design goal

Most math teaching assumes the student can see the board: "look at the graph," "notice where it crosses." A blind or low-vision student gets the formula but not the picture, so graphs, shapes, and worksheets with diagrams stay out of reach.

Chalkline's goal is for every piece of math to be **hearable, explorable, and conversational** while still working for sighted classmates and teachers:

- A graph is a sound you can sweep, a cursor you can walk with arrow keys, and a set of key points you can jump between and ask about.
- A shape is a loop of vertices and sides you can walk around, measure, and change by voice.
- The tutor talks you through the math, asks questions, notices *why* an answer was wrong, and adapts to how you learn.
- The visual whiteboard stays, drawn from the same data, so a teacher or classmate sees what the student hears.

## 2. Architecture

```
          what the student says, types, or presses
                          │
                          ▼
   ┌──────────────────────────────────────────────┐
   │ Understanding  commands.js · tutor.js         │  words → typed command
   └──────────────────────────────────────────────┘
                          │
                          ▼
   ┌──────────────────────────────────────────────┐
   │ Math engine    expr.js · analysis.js ·        │  command → exact structured math
   │                objects.js · geometry.js       │  (the ONE shared representation)
   └──────────────────────────────────────────────┘
                          │  Scene (objects + cursor + view)
          ┌───────────────┼──────────────┬──────────────────┐
          ▼               ▼              ▼                  ▼
     Speech            Sound          Whiteboard         Side panel
     voice.js          sonify.js      sceneview.js       app.js
     tutor.js          haptics.js     whiteboard.js      (text lists for
     (words)           (pitch, pan,   (drawing for       screen readers)
                        cues, pulses)  sighted users)
          │
          ▼
   ┌──────────────────────────────────────────────┐
   │ Adaptive engine progress.js ·                 │  answer → mastery, misconceptions,
   │                 misconceptions.js · lessons/  │  preferences → next teaching plan
   └──────────────────────────────────────────────┘
```

The flow matches the project brief: **concept → structured representation → adaptive engine → multimodal instruction → student response → feedback**.

The key decision is the **single shared representation**. `Scene` (in `js/math/objects.js`) holds every graph and shape as plain data: the parsed expression tree, polynomial coefficients when there are any, the analyzed key points, and the current view window. The voice, sound, drawing, and text panel all read the same object and redraw when the Scene fires a `change` event. That keeps what the student hears in sync with what the teacher sees. They cannot drift apart, because there is only one copy of the math.

## 3. Modules

| Module | Job | Notes |
|---|---|---|
| `js/math/expr.js` | Parse math text, including spoken math, into an expression tree. Compile it to a fast function and read it aloud. | Recursive-descent parser. No `eval`. |
| `js/math/analysis.js` | Find the key points of a function: roots, intercepts, turning points, asymptotes, holes, and where it is undefined. | Exact for polynomials, careful numeric search otherwise. |
| `js/math/objects.js` | Function objects, transformations (shift, stretch, flip, coefficient changes), descriptions at three detail levels, and the `Scene`. | Explains *what changed* after each edit. |
| `js/math/geometry.js` | Triangles, rectangles, squares, regular polygons, circles. Angles, area, perimeter, classification, walking order, and changes. | Explains effects, e.g. "area grows with the square of the scale factor". |
| `js/math/ask.js` | Answers open-ended math questions: equations of any kind, distance, midpoint, slope, line through two points, percents, GCF/LCM/primes, statistics, area/volume, derivatives and integrals. Falls back to explaining an idea. | Returns what to say, what to write, and what to offer next. Returns null for non-math. |
| `js/math/concepts.js` | Spoken explanations of about 70 math ideas, each with a formula and a link to a practice skill or a graph. | Written to be heard. |
| `js/math/fuzzy.js` | Typo-tolerant phrase matching (stemming and edit distance). | Used for ideas and skill detection. |
| `js/math/commands.js` | Turns a sentence into a typed command, e.g. `{type:'feature', which:'root', nth:'next'}`. | Pure function, heavily tested. |
| `js/graphsense.js` | The explorer: cursor movement, feature jumps, spoken coordinates, sweeps, comparisons, and runs commands against the Scene. | One place that both keys and voice go through. |
| `js/audio/sonify.js` | Turns graphs into sound: pitch for height, stereo for left/right, distinct cues for key points, earcons for feedback. | `planSweep` is pure (testable). `AudioEngine` plays the plan. |
| `js/haptics.js` | Optional vibration through pluggable drivers (phone vibration, gamepad rumble). | Only reports hardware it can actually find. |
| `js/sceneview.js` | Draws the Scene on the whiteboard: grid, curves, asymptotes, feature dots, cursor, shapes with labels. | For sighted helpers. Follows high-contrast and large-print settings. |
| `js/lessons/graphing.js` | The guided quadratic lesson, answer checkers, and the quadratic and shape practice topics. | Steps adapt to the learner's plan. |
| `js/misconceptions.js` | Catalog of common mistakes and detectors that spot them in answers. | Tips are written to be heard. |
| `js/progress.js` | Learning profile: skill mastery, concept mastery, misconceptions, preferred method, explanation level, accessibility requests. | Bayesian Knowledge Tracing. |
| `js/tutor.js` | The conversation: routes what the student says to commands, lessons, practice, or help, and decides what to say. | Handles stop, repeat, simpler, more detail, and pause. |
| `js/voice.js` | Speech recognition and synthesis with barge-in, echo filtering, and backchannel detection. | Wraps the browser's Web Speech API. |
| `js/worksheet.js`, `js/ocr.js` | Reads an uploaded worksheet into explorable items and flags diagrams it can't read. | Uses Tesseract.js for text recognition. |
| `js/app.js` | Wires the page together: keyboard shortcuts, accessibility settings, live regions, panels. | The only module that touches most of the DOM. |
| `js/curriculum.js`, `js/subjects/` | Practice library of 18 math skills, grouped into Numbers, Algebra, Geometry, Graphs, and Calculus. | Math only. |

## 4. Algorithms

### 4.1 Parsing math, including spoken math
`spokenToSymbols` first rewrites spoken phrases into symbols, for example "x squared minus 4" → `x^2 - 4`, "the square root of", "all squared", "f of x equals". A **recursive-descent parser** then builds a tree with standard precedence: `+ −` below `× ÷`, below unary minus, below `^`, with `^` grouping right to left so that `-x^2` is `-(x^2)`. Implicit multiplication is supported (`2x`, `3(x+1)`, `(x+1)(x-1)`). The tree is compiled to a closure, not passed to `eval`, so unsafe input can't run code. Errors raise `MathError` with a message written for a student.

### 4.2 Detecting polynomials exactly
Many explanations, such as vertex form and the quadratic formula, need exact coefficients. `polyCoeffs` evaluates the function at 5 points, solves the 5×5 Vandermonde system with Gauss-Jordan elimination to get coefficients up to degree 4, rounds tiny floating-point noise, and then **verifies** the result at 6 more points. If any check fails, the function is not treated as a polynomial. This avoids building a symbolic algebra system while still giving exact answers for the functions students meet most.

### 4.3 Finding key points
- **Quadratics** use exact formulas: vertex `h = −b/2a`, discriminant, and roots from the quadratic formula. Irrational roots are spoken as "1 plus or minus root 2".
- **Other functions** are sampled at 4001 points across the window:
  - **Roots**: a sign change is refined by bisection to 1e-12. A near-zero minimum of |f| becomes a "touch" root.
  - **Turning points**: a sign change of the slope (symmetric difference quotient) is refined by ternary search.
  - **Asymptotes and jumps**: a large jump between samples is checked by zooming in. If |f| keeps growing as the gap shrinks it is an asymptote; otherwise it is a jump. NaN-aware checks also find asymptotes at the edge of a domain, such as ln x at 0.
  - **Holes**: one undefined sample between two defined neighbors with matching limits.
  - **Undefined intervals**: runs of NaN, such as √x for x < 0.
- **The window** (`chooseView`) is picked so the whole interesting part is visible, for example both roots and the vertex of a parabola.

### 4.4 Sonification (GraphSense)
- **Pitch** = `fmin · (fmax/fmin)^t`, where `t` is the height's position in the window. This is a **logarithmic** mapping because people hear pitch in ratios, so equal steps in y sound like equal steps in pitch. The halfway height plays at the geometric mean frequency.
- **Stereo**: x maps to a pan from −width to +width. It can be narrowed or turned off.
- **Key points** each have a distinct cue: a root is a short bright click, the y-intercept a two-note chime, a minimum a dip (high, low, high), a maximum a bump (low, high, low), and an asymptote, jump, or hole a low muffled buzz. The edge of the window has its own thud. Points outside the window are muffled with a low-pass filter, so the student knows the curve went off the top or bottom rather than flattening out.
- `planSweep` builds the whole sweep as data (time, x, frequency, pan, cues) **without** touching audio hardware, so it is unit-tested. `AudioEngine` schedules the plan on the Web Audio clock and tracks every scheduled node so **Stop** silences everything at once.
- **Comparing two functions** plays them with different timbres and reports where they cross, which is found by analyzing f − g with the same root finder.

### 4.5 Keyboard exploration
Arrow keys move the cursor by a step that is a fraction of the window (adjustable). The cursor **stops on any key point it would step over**, so a root between two steps is never skipped. `]` and `[` (or PageDown and PageUp) jump to the next and previous key point, Home and End go to the edges, up and down switch between graphs, `+` and `−` change the sweep speed, C compares graphs, and Space plays the sweep. Every move speaks the coordinates and whether the graph is rising or falling, and plays the point's pitch. For shapes, the arrows walk vertex → side → vertex.

### 4.6 Adaptive engine
- **Bayesian Knowledge Tracing** (BKT) updates the probability that a skill or concept is mastered after each answer, using slip, guess, and learn parameters. Separate concepts (shape, vertex, roots, y-intercept, slope) are tracked inside the quadratic lesson, so the summary can say which idea is solid and which needs practice.
- **Misconception detection** compares a wrong answer with the right one and with other numbers in the same problem. For example, giving the y-intercept when asked for a root is recorded as "mixing up roots and the y-intercept". The tutor responds to *that idea*, and recurring misconceptions are shown in the profile.
- **Explanation level** is learned from how often the student asks for "simpler" or "more detail" (it can also be set by hand).
- **Preferred method**: whether the student does better after exploring the graph themselves or after hearing an explanation first. This decides whether the next lesson starts with exploration or explanation.
- `teachingPlan()` combines these into `{ level, explanation, method }`, which the lesson builder and the practice generator use.

### 4.7 Answering any math question
Students shouldn't need magic words. `answerMath` first turns spoken numbers into digits ("four comma six" → "4, 6"). It then tries each solver in turn: coordinate geometry, percents, number facts, statistics, measurement, calculus, equation solving, and plain calculation. Equations are solved by moving everything to one side, `f(x) = L(x) − R(x)`, then:
- linear equations get exact algebra steps
- quadratics use the discriminant, then factoring or the quadratic formula
- anything else uses a sign-change scan with bisection, reporting the solutions nearest zero if they repeat

If no solver applies, `findConcept` matches the words against about 70 idea names. Words are lightly stemmed and compared by edit distance, with exact words scoring double, so "distnace formula" still matches but "function" never becomes "fraction". Text with no math in it returns null, and the tutor steers back to math.

### 4.8 Worksheet reading
1. Tesseract.js reads the image in the browser.
2. `repairMath` fixes common recognition slips: `x2` → `x^2` (shown to the student as a note), and dashes → minus.
3. `extractMath` looks for equations to graph, problems the practice library can solve, and shapes with measurements.
4. `diagramCheck` measures how much dark ink lies **outside** every recognized word box. A large share means a picture or diagram. Lines like "use the diagram below" are also flagged. In both cases the student is told plainly that a diagram is there and can't be read. **Chalkline never guesses at a diagram.**

### 4.9 Haptics
`Haptics` holds a list of drivers with a common interface (`available()`, `pulse(pattern)`). The built-in drivers are the Vibration API (only on touch devices, where it actually vibrates) and Gamepad rumble. The settings panel reports what was found. If nothing is connected it says so instead of pretending. A future refreshable braille display or force-feedback driver can be added without changing the rest of the app.

## 5. Accessibility design decisions

- **Voice first, keyboard complete.** Everything that can be said can also be typed, and every control is reachable by Tab. Single-key shortcuts (G graph explorer, P play or stop the sound, M mic, T type, H hint, R repeat, S share screen, A accessibility, ? list of keys) can be switched to Alt+Shift+key for screen-reader users whose readers use single keys.
- **Screen-reader mode** sends the tutor's speech to ARIA live regions instead of its own voice, so it never talks over the student's screen reader.
- **No visual references** in anything spoken: tests check that descriptions never say "see", "look", or "shown", and that feedback tips contain no symbols a voice would misread.
- **High contrast, text size up to 160%, large-print board, reduced motion**, and a strong focus outline everywhere.
- **The explorer surface** uses `role="application"` with a description, so arrow keys go to the graph and not to the screen reader's browse mode.
- **Settings persist** in localStorage and apply before the first word is spoken.

## 6. Custom code vs. third-party

**Written for this project:** every file under `js/`, `css/`, `tests/`, and the HTML pages. This includes the parser, the polynomial detector, the analysis algorithms, the sonification and sweep planner, the geometry engine, the command understanding, the adaptive engine, misconception detection, the lessons, the whiteboard, and the conversation engine. No external math or charting libraries are used.

**Third-party code and services:**

| Component | Used for | License / source |
|---|---|---|
| [Tesseract.js](https://github.com/naptha/tesseract.js) v5 (loaded from the jsDelivr CDN only when a worksheet image is uploaded) | Text recognition on worksheet photos and shared screens | Apache 2.0 |
| [Inter](https://fonts.google.com/specimen/Inter) and [Caveat](https://fonts.google.com/specimen/Caveat) via Google Fonts | Interface and handwriting fonts | SIL Open Font License |

**Browser APIs** (built into the browser, not libraries): Web Speech API (speech recognition and synthesis), Web Audio API (sound), Vibration API and Gamepad API (haptics), Screen Capture API (screen sharing), Canvas 2D (drawing), localStorage (saving progress).

## 7. Running and testing

```bash
python3 -m http.server 5500     # then open http://localhost:5500/app.html
npm test                        # runs both test files
```

There is no build step: the site is plain ES modules. Chrome or Edge on desktop gives the best speech recognition.

- `tests/curriculum.test.mjs`: 9 tests that generate 10,800 practice problems across 18 skills and check each against its own answer, plus spoken-number, topic-detection (math only, typos), and voice-echo checks.
- `tests/graphsense.test.mjs`: 52 tests covering:
  - answering any math question (equations, distance, percents, statistics, calculus), typo-tolerant idea matching, and off-topic detection
  - the parser and spoken math
  - polynomial detection and quadratic analysis
  - asymptotes (1/x, tan, ln), holes, and undefined intervals
  - transformations and their explanations
  - geometry facts (3-4-5 triangle, scaling quadruples area)
  - command understanding
  - pitch and pan mapping, and sweep cues
  - lesson answer checkers and misconception detection
  - worksheet extraction and diagram flagging

### Manual test checklist (keyboard and voice)
1. Press **G**, type `y = x^2 - 2x - 3` and press Enter. You should hear the description.
2. Use the arrow keys. Coordinates are spoken, and the cursor stops on the root at −1. **]** jumps root → y-intercept → vertex → root. **Space** plays the sweep, and **Esc** stops it.
3. Say or type "also graph y = 2x", then "compare them". You should hear the crossing points.
4. "Shift it up 2", "make it wider", "flip it". Each change is explained.
5. "Draw a right triangle with legs 3 and 4", then walk around it with the arrows, then "scale it by 2". The area should grow 4×.
6. "Start the parabola lesson". Answer each question, try a wrong y-intercept, and check that the feedback names the mix-up and the summary is personal.
7. Press **A** and turn on screen-reader mode, high contrast, and 160% text. Check that focus is always visible and the tutor doesn't speak.

## 8. Error handling

- Math input that can't be read raises `MathError` with a plain message ("I don't know what 'banana' means here…"). Nothing is graphed.
- Impossible shapes, such as a triangle with sides 1, 2, and 10, are refused with the reason (the triangle inequality).
- Missing speech recognition falls back to typing, and missing audio or vibration is reported in settings.
- OCR failures, PDFs, and unreadable pages give a clear message, and diagrams are flagged instead of guessed.
- Every command goes through `GraphSense.run`, which catches errors and speaks them, so a bad command can't break the session.

## 9. Extending

- **New command:** add a pattern in `commands.js`, a `case` in `GraphSense.run`, and a test.
- **New shape:** add a builder in `geometry.makeShape`. Vertices, edges, angles, area, and walking order are derived automatically.
- **New misconception:** add it to `MISCONCEPTIONS` with a spoken tip and a detector, then call it from a checker.
- **New haptic device:** write a driver with `available()` and `pulse(pattern)` and `register` it.
