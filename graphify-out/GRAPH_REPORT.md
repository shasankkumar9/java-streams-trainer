# Graph Report - java-streams-trainer  (2026-11-11)

## Corpus Check
- 96 files · ~87,548 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .css 5, (none) 2, .properties 2)

## Summary
- 981 nodes · 2806 edges · 67 communities (35 shown, 32 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 96 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a22632db`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- codemirror.js
- org.junit.jupiter.api.Test
- Data
- registerEventHandlers
- elt
- coordsCharInner
- .lineNo
- JudgeService
- getLine
- completion.js
- app.js
- Api.java
- clike.js
- defineOptions
- Question
- cmp
- lst
- .judge
- regChange
- .Main
- .init
- Pos
- endOperation_W2
- getContextBefore
- addEditorMethods
- .focus
- intoCoordSystem
- closebrackets.js
- show-hint.js
- Java8Hints
- completion.test.js
- setSelection
- matchbrackets.js
- Architecture graph
- active-line.js
- copyObj
- walk
- com.example:java-streams-trainer

## God Nodes (most connected - your core abstractions)
1. `addEditorMethods()` - 69 edges
2. `Pos()` - 44 edges
3. `getLine()` - 40 edges
4. `Question` - 35 edges
5. `registerEventHandlers()` - 35 edges
6. `defineOptions()` - 29 edges
7. `cmp()` - 28 edges
8. `CodeMirror()` - 24 edges
9. `elt()` - 23 edges
10. `markText()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `JudgeService` --references--> `ChildRunner`  [EXTRACTED]
  src/main/java/com/example/trainer/judge/JudgeService.java → src/main/java/com/example/trainer/judge/ChildRunner.java
- `ExampleService` --references--> `Example`  [EXTRACTED]
  src/main/java/com/example/trainer/judge/ExampleService.java → src/main/java/com/example/trainer/judge/Example.java
- `JudgeService` --references--> `JavaCompilerService`  [EXTRACTED]
  src/main/java/com/example/trainer/judge/JudgeService.java → src/main/java/com/example/trainer/judge/JavaCompilerService.java
- `JudgeResult` --references--> `CompileError`  [EXTRACTED]
  src/main/java/com/example/trainer/judge/JudgeResult.java → src/main/java/com/example/trainer/judge/JavaCompilerService.java
- `QuestionRepository` --references--> `Question`  [EXTRACTED]
  src/main/java/com/example/trainer/questions/QuestionRepository.java → src/main/java/com/example/trainer/questions/Question.java

## Import Cycles
- None detected.

## Communities (67 total, 32 thin omitted)

### Community 0 - "codemirror.js"
Cohesion: 0.05
Nodes (50): addModifierNames(), alignHorizontally(), buildToken(), clearEmptySpans(), clearLineMeasurementCache(), clearLineMeasurementCacheFor(), collapsedSpanAround(), compareCollapsedMarkers() (+42 more)

### Community 1 - "org.junit.jupiter.api.Test"
Cohesion: 0.07
Nodes (15): About the suggestions (honest scope), Adding / changing questions, Features, How a submission is judged, Java Streams Trainer, Layout, Notes on the question set, Requirements (+7 more)

### Community 2 - "Data"
Cohesion: 0.06
Nodes (5): Data, Fmt, Employee, Order, Student

### Community 3 - "registerEventHandlers"
Cohesion: 0.10
Nodes (36): clearDragCursor(), clickInGutter(), contextMenuInGutter(), delayBlurEvent(), dispatchKey(), dispatchKeyInner(), doHandleBinding(), e_button() (+28 more)

### Community 4 - "elt"
Cohesion: 0.09
Nodes (38): buildCollapsedSpan(), buildLineContent(), buildLineElement(), buildTokenBadBidi(), classTest(), Display(), drawSelectionCursor(), elt() (+30 more)

### Community 5 - "coordsCharInner"
Cohesion: 0.09
Nodes (39): addMarkedSpan(), attachMarkedSpans(), boxIsAfter(), charCoords(), charWidth(), cmpCoords(), coordsBidiPart(), coordsBidiPartWrapped() (+31 more)

### Community 6 - ".lineNo"
Cohesion: 0.11
Nodes (33): addLineWidget(), addToScrollTop(), adjustScrollWhenAboveVisible(), buildViewArray(), changeLine(), clipLine(), collapsedSpanAtEnd(), collapsedSpanAtSide() (+25 more)

### Community 7 - "JudgeService"
Cohesion: 0.11
Nodes (10): ExampleService, JavaLevel, JavaLevels, JudgeService, Preflight, QuestionRepository, TypeReference<LinkedHashMap<String, String>>, Api (+2 more)

### Community 8 - "getLine"
Cohesion: 0.08
Nodes (30): applyTextInput(), cleanUpLine(), copyHistoryArray(), countColumn(), detachMarkedSpans(), equalCursorPos(), estimateHeight(), extractLineClasses() (+22 more)

### Community 9 - "completion.js"
Cohesion: 0.15
Nodes (30): anyMembers(), arraysStream(), chainBefore(), dedupeByName(), elemFromOuter(), findMember(), frameInfo(), install() (+22 more)

### Community 10 - "app.js"
Cohesion: 0.18
Nodes (29): afterRun(), applySettings(), bindUI(), clearErrLines(), code(), getBody(), gotoLine(), init() (+21 more)

### Community 12 - "clike.js"
Cohesion: 0.10
Nodes (17): contains(), Context(), cpp11StringHook(), cTypes(), def(), isTopScope(), maybeEOL(), objCTypes() (+9 more)

### Community 13 - "defineOptions"
Cohesion: 0.13
Nodes (22): calculateScrollPos(), clearCaches(), configureMouse(), defaultSpecialCharPlaceholder(), defineOptions(), option(), displayHeight(), displayWidth() (+14 more)

### Community 14 - "Question"
Cohesion: 0.14
Nodes (5): Example, Harness, LintRule, Question, Rule

### Community 15 - "cmp"
Cohesion: 0.21
Nodes (17): bidiSimplify(), clickRepeat(), cmp(), drawSelectionRange(), extendRange(), extendSelections(), leftButtonDown(), leftButtonSelect() (+9 more)

### Community 16 - "lst"
Cohesion: 0.14
Nodes (22): addChangeToHistory(), addSelectionToHistory(), attachLocalSpans(), clearSelectionEvents(), computeSelAfterChange(), copyPos(), detachSharedMarkers(), getBetween() (+14 more)

### Community 18 - ".judge"
Cohesion: 0.15
Nodes (8): ChildRunner, Run, JudgeResult, Linter, LintResult, Parsed, ResultParser, TestResult

### Community 19 - "regChange"
Cohesion: 0.11
Nodes (23): adjustView(), attachDoc(), bind(), countDirtyView(), directionChanged(), endOperation_R1(), endOperation_W1(), estimateLineHeights() (+15 more)

### Community 21 - ".init"
Cohesion: 0.17
Nodes (6): copyableRanges(), disableBrowserMagic(), handlePaste(), hiddenTextarea(), runInOp(), setLastCopied()

### Community 23 - "Pos"
Cohesion: 0.18
Nodes (18): adjustForChange(), badPos(), changeEnd(), clipPos(), clipPosArray(), clipToLen(), computeReplacedSel(), domToPos() (+10 more)

### Community 24 - "endOperation_W2"
Cohesion: 0.19
Nodes (13): addClass(), endOperation_finish(), endOperation_W2(), endOperations(), ensureFocus(), initScrollbars(), maybeScrollWindow(), onFocus() (+5 more)

### Community 25 - "getContextBefore"
Cohesion: 0.24
Nodes (13): callBlankLine(), copyState(), save(), getContextBefore(), getLineStyles(), highlightLine(), highlightWorker(), innerMode() (+5 more)

### Community 26 - "addEditorMethods"
Cohesion: 0.23
Nodes (13): addEditorMethods(), CodeMirror(), coordsChar(), deleteNearSelection(), docMethodOp(), endOperation(), ensureCursorVisible(), findPosV() (+5 more)

### Community 27 - ".focus"
Cohesion: 0.26
Nodes (8): activeElt(), eventMixin(), fromTextArea(), done(), off(), restoreSelection(), rootNode(), up()

### Community 28 - "intoCoordSystem"
Cohesion: 0.22
Nodes (13): doc(), estimateCoords(), fromCoordSystem(), heightAtLine(), intoCoordSystem(), paddingTop(), pageScrollX(), pageScrollY() (+5 more)

### Community 29 - "closebrackets.js"
Cohesion: 0.38
Nodes (11): charsAround(), contractSelection(), ensureBound(), getConfig(), getOption(), handleBackspace(), handleChar(), handleEnter() (+3 more)

### Community 30 - "show-hint.js"
Cohesion: 0.24
Nodes (8): applicableHelpers(), buildKeyMap(), fetchHints(), getHintElement(), getText(), resolveAutoHints(), run(), Widget()

### Community 31 - "Java8Hints"
Cohesion: 0.31
Nodes (7): Compiled, Entry, Java8Hints, TypeReference<List<Entry>>, CompileError, CompileResult, JavaCompilerService

### Community 33 - "completion.test.js"
Cohesion: 0.22
Nodes (6): C, fs, H, names(), path, t()

### Community 35 - "setSelection"
Cohesion: 0.43
Nodes (6): selectAll(), setSelection(), setSelectionNoUndo(), setSelectionReplaceHistory(), setSimpleSelection(), simpleSelection()

### Community 36 - "matchbrackets.js"
Cohesion: 0.52
Nodes (5): bracketRegex(), doMatchBrackets(), findMatchingBracket(), matchBrackets(), scanForBracket()

### Community 37 - "Architecture graph"
Cohesion: 0.40
Nodes (4): Architecture graph, Components, Submission flow, Suggestion modes (completion.js)

### Community 38 - "active-line.js"
Cohesion: 0.70
Nodes (4): clearActiveLines(), sameArray(), selectionChange(), updateActiveLines()

### Community 39 - "copyObj"
Cohesion: 0.40
Nodes (5): copyObj(), createObj(), extendMode(), markTextShared(), nothing()

### Community 40 - "walk"
Cohesion: 0.80
Nodes (5): domTextBetween(), addText(), close(), recognizeMarker(), walk()

## Knowledge Gaps
- **1 isolated node(s):** `com.example:java-streams-trainer`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 150 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CodeMirror()` connect `addEditorMethods` to `codemirror.js`, `registerEventHandlers`, `elt`, `matchbrackets.js`, `active-line.js`, `copyObj`, `clike.js`, `defineOptions`, `regChange`, `.init`, `endOperation_W2`, `.focus`, `closebrackets.js`, `show-hint.js`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `addEditorMethods()` (e.g. with `onKeyDown()` and `onKeyUp()`) actually correct?**
  _`addEditorMethods()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `com.example:java-streams-trainer` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `codemirror.js` be split into smaller, more focused modules?**
  _Cohesion score 0.048131080389144903 - nodes in this community are weakly interconnected._
- **Why does `Question` connect `Question` to `org.junit.jupiter.api.Test`, `JudgeService`, `Api.java`, `WebSecurityTest.java`, `.judge`, `.Main`, `JudgeService.java`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `registerEventHandlers()` (e.g. with `onDrop()` and `onKeyDown()`) actually correct?**
  _`registerEventHandlers()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `org.junit.jupiter.api.Test` be split into smaller, more focused modules?**
  _Cohesion score 0.07320024198427103 - nodes in this community are weakly interconnected._