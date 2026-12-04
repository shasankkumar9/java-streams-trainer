# Java Streams Trainer

*Created by Shasank Kumar.*

A local, LeetCode/HackerRank-style practice app for the **50 Java Streams questions** (17 patterns). You type only the method body,
press **Run** or **Submit**, and your code is compiled and judged against visible and hidden test cases.

Plain Maven project (no Spring), JDK `HttpServer`, Jackson for JSON, JUnit 5 for tests.

## Requirements

**JDK 17 or newer** (a JDK, not a JRE). The app targets Java 17, and the learner's code is compiled and run by the *same* JDK that
starts the server, so Java 8 mode (`javac --release 8`) also needs a JDK whose javac supports `--release 8` (17 and 21 do).
On startup the app checks this and exits with a clear message if the compiler or a `--release` level is unavailable.
(A JVM older than 17 cannot even load the app: it fails with the JVM's own `UnsupportedClassVersionError`.)

## Run it

```bash
./mvnw compile exec:java                     # http://localhost:8080   (Windows: mvnw.cmd compile exec:java)
PORT=9000 ./mvnw compile exec:java           # another port (or: -Dexec.args="--port 9000")

./mvnw package                               # builds a runnable fat jar
java -jar target/java-streams-trainer-1.0.0.jar [--port 9000]

./mvnw test                                  # full self-test (about a minute)
```

In IntelliJ IDEA: **File > Open** the `pom.xml` (Open as Project), set the Project SDK to JDK 17 or 21, then create an **Application**
run configuration with main class `com.example.trainer.Main` and run it.

## Features

| Piece | What it does |
|---|---|
| Editor | CodeMirror 5 and SweetAlert2 (popups and toasts) are vendored in `static/vendor`, no CDN. Imports / class / signature are **locked grey lines**; you edit only the body. |
| **Run** (`Ctrl/⌘+'`) | Compiles and runs the visible sample tests. |
| **Submit** (`Ctrl/⌘+Enter`) | Runs **all** tests incl. hidden edge cases. Only *Accepted* counts as solved. |
| Verdicts | Accepted · Wrong Answer · Compilation Error (jumps to the line) · Runtime Error · Time Limit Exceeded (2 s/test, 12 s overall) · Constraint Not Met |
| **Java 8 / Java 17** | Toolbar dropdown (default 17, remembered). Compiles with `javac --release N`, so syntax **and** API match: `var`, `Stream.toList()`, `List.of`, `Optional.isEmpty`, `String.isBlank` fail on 8. The first locked editor line shows `// Java N`, and a badge in the toolbar shows the active level. Switching keeps your code; re-run manually. In Java 8 mode a compile error that mentions a newer API gets a one-line "needs Java 9+" hint. Solved status is tracked **per level**; the sidebar shows `8+17` for questions solved on both. |
| **Code suggestions** | Settings > *Code suggestions*, **off by default** (that matches real interview conditions: no autocomplete). When on: `.` or `Ctrl+Space` opens a popup with signatures and one-line descriptions; some entries are snippets with tab stops (`Tab` jumps to the next blank). Members newer than the selected Java level are hidden. |
| Pattern picker, answer key, timer, drafts | As before; progress and drafts live in `localStorage`. |

### About the suggestions (honest scope)

It is a **dictionary-based heuristic, not type-aware completion** - there is no compiler behind it. It guesses the receiver from the text before the
dot (a class like `Collectors`, a parameter or local with a declared type, or the result of an earlier `.stream()`/`.map()`/`.mapToInt()` in the same
chain) and looks the members up in `src/main/resources/completion/completions.json`. After a step whose result type it cannot infer (for example
`.map(...)`) it falls back to a broad list with the question's model getters first. It can guess wrong, and it knows nothing about your own classes.
The logic lives in `static/completion.js` (pure core + a thin CodeMirror layer) and has an optional headless test: `node src/test/js/completion.test.js`.
A real `/api/complete` endpoint based on the javac Tree API was **not** built (it was an optional stretch).

## How a submission is judged

1. `Solution.java` = `// Java N` line + locked header + **your body** + locked footer (line numbers match the editor).
2. `Ref.java` (the reference solution) and `Main.java` (the harness) are **generated at judge time** from the question's JSON and a template.
3. Everything - Solution, Ref, Main, `Models`, `Data`, `Fmt` - is compiled in **one** in-process `javac --release N` call. One call has exactly one
   `--release`, and `--release 8` cannot read newer class files, so all harness/helper sources are written in **Java 8 source** (no `var`, records,
   pattern `instanceof`, `List.of`, ...). Reference solutions must be Java 8-compatible too; the tests enforce it.
4. The harness runs in a **separate JVM** (`<java.home>/bin/java`, 256 MB heap, no `JAVA_TOOL_OPTIONS`, 12 s overall, 2 s per test) and each test
   compares a canonical rendering of the reference and your result on fresh data (map/set order ignored unless the question is about order).
5. Constraints (e.g. "must use `reduce`") are regex checks on your source with comments stripped.

## Deploy to Vercel

The app deploys as a container ([Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container), beta)
built from `Dockerfile.vercel`.

1. Import the Git repository in Vercel, or run `vercel deploy` from the project root.
2. In **Project Settings > Environment Variables** add `PORT` = `8080`.
3. Redeploy.

**Read this first:** a deployment lets anyone with the URL run arbitrary Java in your container. The image runs as a non-root
user and learner code gets an empty environment, but this is **not a sandbox**: code can use the network, burn your usage
quota and interfere with other requests on the same instance. Keep secrets out of the project, set a spend limit, and
turn on Vercel Deployment Protection unless you really want it public. Progress stays in each visitor's browser.

## Security

This app **executes the code you type**. Run locally, it binds to `127.0.0.1` only, rejects any `Host` header that is not `localhost:<port>` / `127.0.0.1:<port>`,
requires the `X-Requested-With` header on `/api/run`, caps the request body (50 000 bytes, else 413) and always deletes its temp directories.
There is no sandbox beyond a separate JVM plus timeouts - it is meant for your own practice code. `TRAINER_PUBLIC=1` (set only by
`Dockerfile.vercel`) turns off the localhost binding and `Host` check; see *Deploy to Vercel* above.

## Layout

```
pom.xml, mvnw, mvnw.cmd, .mvn/
src/main/java/com/example/trainer/
  Main.java                     entry point (PORT env or --port), preflight, start
  Resources.java                classpath helpers
  web/        TrainerServer (HttpServer, Host/size/header checks, static files), Api (/api/*)
  judge/      JudgeService, JavaCompilerService, ChildRunner, ResultParser, Linter, JavaLevels, Java8Hints, ExampleService, Preflight
  questions/  Question (record), QuestionRepository
src/main/resources/
  static/                       UI (index.html, app.js, completion.js, style.css, vendor/ CodeMirror + show-hint)
  questions/qNN.json, patterns.json
  judge/                        Main.java.tmpl, Models.java, Data.java, Fmt.java (Java 8 source), levels.json, java8-hints.json
  completion/completions.json   suggestion dictionary
src/test/java/...               JUnit 5 suite;  src/test/js/ optional Node test
```

## Adding / changing questions

Each question is one JSON file `src/main/resources/questions/qNN.json` (ids must be consecutive from 1):
`statement`, `returnType`/`name`/`params`, `refBody` (the reference method body), `cases` (Java argument expressions; the first `visible` are samples),
`ordered`, `pattern`/`accept`, `anchor`, `collector` (answer key), `note`, `nostream`, `require`/`forbid` (regex constraints).
Restart the server - there is no build step. The "examples" shown in the problem pane are computed lazily from the reference solution
(then cached) and pre-computed in the background after startup. Run `./mvnw test` to prove the new reference solution is Accepted on both Java levels.
To add a language level (e.g. 21), add it to `judge/levels.json`; levels newer than the running JDK are hidden automatically.

## Notes on the question set

* The PDF's answer key only maps Q1-10 to "Patterns 1-3" as a group, so inside that range any of patterns 1-3 is accepted as a correct guess.
* **Q11 vs Q39**: Q11 uses the groupingBy/LinkedHashMap meaning (`"abcba"` → `'a'`); Q39 uses the *scan* meaning (`"abcba"` → `'b'`, first character seen a second time).
* Q39-41 are "recognition" drills: loops are allowed there.
