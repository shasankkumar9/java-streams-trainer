package com.example.trainer.judge;

import com.example.trainer.judge.JavaCompilerService.CompileResult;
import com.example.trainer.judge.Linter.LintResult;
import com.example.trainer.judge.ResultParser.Parsed;
import com.example.trainer.questions.Question;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * Compiles the learner's method body together with the reference solution and harness (one javac call, one --release),
 * runs it in a child JVM and turns the protocol output into a verdict.
 */
public final class JudgeService {
    public static final int TIME_LIMIT_MS = 12_000;

    private final JavaCompilerService compiler;
    private final ChildRunner runner = new ChildRunner();

    public JudgeService(ObjectMapper mapper) {
        this.compiler = new JavaCompilerService(new Java8Hints(mapper));
    }

    /** Source of the given model classes (Employee, Student, Order), shown in the "Given classes" tab. */
    public static String modelsSource() { return Harness.models(); }

    /** The full Solution.java: language-level comment + locked header + body + locked footer (line numbers match the editor). */
    public static String solutionSource(Question q, JavaLevel level, String body) {
        if (!body.endsWith("\n")) body += "\n";
        return "// " + level.label() + "\n" + q.header() + body + q.footer();
    }

    /** @param mode "run" = visible tests only, "submit" = all tests */
    public JudgeResult judge(Question q, String mode, JavaLevel level, String body) throws IOException, InterruptedException {
        long t0 = System.nanoTime();
        Path tmp = Files.createTempDirectory("jst");
        try {
            CompileResult cr = compiler.compile(tmp, Harness.writeSources(tmp, q, solutionSource(q, level, body)), level);
            long compileMs = ms(t0);
            if (!cr.ok()) return JudgeResult.compilationError(cr.errors(), ms(t0));

            ChildRunner.Run run = runner.run(tmp, mode, ResultParser.RES, TIME_LIMIT_MS);
            Parsed parsed = ResultParser.parseResults(run.lines());
            List<LintResult> lint = Linter.check(q, body);

            int total = parsed.total();
            boolean finished = run.finished();
            String verdict;
            if (total == 0) verdict = finished ? "Runtime Error" : "Time Limit Exceeded";
            else if (parsed.firstBad() != null) verdict = switch (parsed.firstBad()) {
                case "RUNTIME_ERROR" -> "Runtime Error";
                case "TLE" -> "Time Limit Exceeded";
                default -> "Wrong Answer";   // FAIL and anything unexpected
            };
            else if (!finished) verdict = "Time Limit Exceeded";
            else if (!Linter.allOk(lint)) verdict = "Constraint Not Met";
            else verdict = "Accepted";

            String note = total == 0
                    ? (finished ? "Program terminated before running any test (did your code call System.exit?)" : "Time limit exceeded")
                    : "";
            return new JudgeResult(verdict, mode, parsed.passed(), total, parsed.tests(), lint, note, compileMs, ms(t0), null);
        } finally {
            deleteTree(tmp);
        }
    }

    /** Compiles the starter code for {@code q} and returns the visible tests' input/expected pairs. Used by ExampleService. */
    List<Example> examples(Question q, JavaLevel level) throws IOException, InterruptedException {
        Path tmp = Files.createTempDirectory("jst-ex");
        try {
            String body = q.starter().replaceAll("\n$", "");
            CompileResult cr = compiler.compile(tmp, Harness.writeSources(tmp, q, solutionSource(q, level, body)), level);
            if (!cr.ok()) throw new IllegalStateException("Q" + q.id() + " does not compile at " + level.label() + ": " + cr.errors());
            ChildRunner.Run run = runner.run(tmp, "examples", ResultParser.EX, 60_000);
            List<Example> ex = ResultParser.parseExamples(run.lines());
            if (ex.isEmpty()) throw new IllegalStateException("Q" + q.id() + ": harness produced no examples");
            return ex;
        } finally {
            deleteTree(tmp);
        }
    }

    private static long ms(long t0) { return (System.nanoTime() - t0) / 1_000_000; }

    /** Always remove the temp dir; retry briefly because Windows may still hold handles of a just-killed JVM. */
    static void deleteTree(Path dir) {
        for (int attempt = 0; attempt < 5; attempt++) {
            try (Stream<Path> w = Files.walk(dir)) {
                w.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            } catch (IOException | RuntimeException ignored) {
                // fall through to the retry
            }
            if (Files.notExists(dir)) return;
            try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
        }
    }
}
