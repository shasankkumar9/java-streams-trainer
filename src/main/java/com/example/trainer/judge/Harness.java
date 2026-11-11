package com.example.trainer.judge;

import com.example.trainer.Resources;
import com.example.trainer.questions.Question;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Builds the Java sources that are compiled together with every submission.
 * They are all Java 8 SOURCE (no records, var, List.of, ...), because javac --release 8 cannot read newer class files
 * and one javac call has exactly one --release.
 */
final class Harness {
    private static final String MODELS = Resources.text("judge/Models.java");
    private static final String DATA = Resources.text("judge/Data.java");
    private static final String FMT = Resources.text("judge/Fmt.java");
    private static final String MAIN_TMPL = Resources.text("judge/Main.java.tmpl");

    private Harness() {}

    /** Models.java as shown in the "Given classes" tab. */
    static String models() { return MODELS; }

    /**
     * Writes Solution/Ref/Main/Models/Data/Fmt into {@code dir}.
     * @return the source paths, for the compiler
     */
    static List<Path> writeSources(Path dir, Question q, String solutionSource) throws IOException {
        List<Path> srcs = new ArrayList<>();
        srcs.add(write(dir, "Solution.java", solutionSource));
        srcs.add(write(dir, "Ref.java", refSource(q)));
        srcs.add(write(dir, "Main.java", mainSource(q)));
        srcs.add(write(dir, "Models.java", MODELS));
        srcs.add(write(dir, "Data.java", DATA));
        srcs.add(write(dir, "Fmt.java", FMT));
        return srcs;
    }

    private static Path write(Path dir, String name, String content) throws IOException {
        return Files.writeString(dir.resolve(name), content);
    }

    static String refSource(Question q) {
        return Question.IMPORTS + "\nclass Ref {\n    static " + q.returnType() + " " + q.name() + "(" + q.params() + ") {\n"
                + indent(q.refBody(), 8) + "\n    }\n}\n";
    }

    static String mainSource(Question q) {
        String names = esc(String.join(", ", q.paramNames()));
        StringBuilder cases = new StringBuilder();
        List<String> args = q.cases();
        for (int i = 0; i < args.size(); i++) {
            String a = args.get(i);
            if (i > 0) cases.append('\n');
            cases.append("        c(").append(i).append(", ").append(i >= q.visible()).append(", ").append(q.ordered())
                 .append(", () -> Ref.").append(q.name()).append('(').append(a).append(')')
                 .append(", () -> Solution.").append(q.name()).append('(').append(a).append(')')
                 .append(", () -> Fmt.args(\"").append(names).append("\", ").append(a).append("));");
        }
        return MAIN_TMPL.replace("@@ID@@", String.valueOf(q.id())).replace("@@CASES@@", cases);
    }

    private static String esc(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String indent(String body, int n) {
        String pad = " ".repeat(n);
        StringBuilder sb = new StringBuilder();
        String[] lines = body.split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
            if (i > 0) sb.append('\n');
            sb.append(lines[i].isBlank() ? lines[i] : pad + lines[i]);
        }
        return sb.toString();
    }
}
