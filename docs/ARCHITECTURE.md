# Architecture graph

Renders on GitHub / IntelliJ (Mermaid).

## Components

```mermaid
flowchart LR
  subgraph Browser["Browser (static/)"]
    UI["index.html + style.css"]
    APP["app.js<br/>settings, drafts, sidebar, run/submit"]
    CM["CodeMirror 5 (vendor/)"]
    COMP["completion.js<br/>suggestions: off | Ctrl+Space | as-you-type"]
    LS[("localStorage jst.v1<br/>settings, progress, drafts")]
    UI --> APP --> CM
    APP --> COMP --> CM
    APP <--> LS
  end

  subgraph Server["JVM server (com.example.trainer)"]
    MAIN["Main<br/>Preflight checks, wiring"]
    TS["web.TrainerServer<br/>JDK HttpServer + static files"]
    API["web.Api<br/>/api/config /questions /completions /examples /run"]
    QR["questions.QuestionRepository<br/>Question, Rule, LintRule"]
    JS["judge.JudgeService"]
    LINT["Linter<br/>regex constraints"]
    HAR["Harness<br/>generates Ref.java + Main.java"]
    JC["JavaCompilerService<br/>in-process javac --release N"]
    H8["Java8Hints"]
    CR["ChildRunner<br/>separate JVM, 256MB, 2s/test, 12s total"]
    RP["ResultParser"]
    EX["ExampleService"]
    LV["JavaLevels"]
    MAIN --> TS --> API
    API --> QR
    API --> JS
    API --> EX
    API --> LV
    JS --> LINT --> JS
    JS --> HAR --> JC
    JC --> H8
    JC --> CR --> RP --> JS
  end

  subgraph Res["resources/"]
    Q[("questions/q01..q50.json + patterns.json")]
    CJ[("completion/completions.json")]
    JD[("judge/: Models, Data, Fmt, Main.java.tmpl,<br/>levels.json, java8-hints.json")]
  end

  APP -- "GET /api/*" --> API
  APP -- "POST /api/run" --> API
  COMP -- "GET /api/completions" --> API
  QR --> Q
  API --> CJ
  HAR --> JD
  JC --> JD
```

## Submission flow

```mermaid
sequenceDiagram
  participant U as User
  participant A as app.js
  participant S as Api / JudgeService
  participant J as javac (in-process)
  participant C as Child JVM
  U->>A: Run (Ctrl+') / Submit (Ctrl+Enter)
  A->>S: POST /api/run {id, body, level, mode}
  S->>S: Linter (regex rules on stripped source)
  S->>J: Solution + Ref + Main + Models/Data/Fmt, --release N
  alt compile error
    J-->>A: line/col + Java 8 hint
  else ok
    S->>C: run harness (visible tests, or all on Submit)
    C-->>S: per-test lines
    S-->>A: Accepted / Wrong Answer / Runtime Error / TLE / Constraint Not Met
  end
```

## Suggestion modes (completion.js)

```mermaid
flowchart TD
  K["keystroke / Ctrl+Space"] --> M{"settings.suggestions"}
  M -- off --> X["nothing"]
  M -- manual --> CS{"Ctrl+Space?"}
  CS -- yes --> P["popup"]
  CS -- no --> X
  M -- auto --> T{"'.' or word char<br/>inside method body?"}
  T -- yes --> P
  T -- no --> X
  P --> D["suggestAt(): resolve receiver chain via completions.json"]
```
