package com.example.trainer.judge;

import com.fasterxml.jackson.annotation.JsonInclude;

import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.StandardLocation;
import javax.tools.ToolProvider;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** In-process javac via javax.tools, targeting one language level with {@code --release}. */
final class JavaCompilerService {
    private static final int MAX_ERRORS = 8;

    /** {@code line} is -1 for errors outside Solution.java (harness problems); {@code hint} may be null. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record CompileError(int line, int col, String message, String hint) {}

    record CompileResult(boolean ok, List<CompileError> errors) {}

    private final Java8Hints hints;

    JavaCompilerService(Java8Hints hints) {
        this.hints = hints;
    }

    /** Compiles {@code sources} into {@code outDir} for {@code level}. All sources are compiled in ONE call, so one --release. */
    CompileResult compile(Path outDir, List<Path> sources, JavaLevel level) throws IOException {
        JavaCompiler jc = ToolProvider.getSystemJavaCompiler();
        DiagnosticCollector<JavaFileObject> diags = new DiagnosticCollector<>();
        boolean ok;
        try (StandardJavaFileManager fm = jc.getStandardFileManager(diags, Locale.ENGLISH, StandardCharsets.UTF_8)) {
            fm.setLocation(StandardLocation.CLASS_OUTPUT, List.of(outDir.toFile()));
            var units = fm.getJavaFileObjectsFromPaths(sources);
            List<String> options = List.of("--release", String.valueOf(level.id()), "-proc:none", "-nowarn", "-Xlint:none");
            ok = jc.getTask(null, fm, diags, options, null, units).call();
        }
        if (ok) return new CompileResult(true, List.of());

        List<CompileError> errors = new ArrayList<>();
        for (Diagnostic<? extends JavaFileObject> d : diags.getDiagnostics()) {
            if (d.getKind() != Diagnostic.Kind.ERROR || errors.size() >= MAX_ERRORS) continue;
            String file = d.getSource() == null ? "" : Path.of(d.getSource().getName()).getFileName().toString();
            boolean mine = file.equals("Solution.java");
            String full = d.getMessage(Locale.ENGLISH);
            String msg = full.lines().findFirst().orElse("");
            for (String extra : full.lines().skip(1).toList()) {   // symbol:/location:/required:/found: details
                String t = extra.trim();
                if (t.startsWith("symbol:") || t.startsWith("location:") || t.startsWith("required:") || t.startsWith("found:") || t.startsWith("reason:"))
                    msg += "  ·  " + t;
            }
            String hint = mine ? hints.find(level, msg) : null;
            errors.add(new CompileError(mine ? (int) d.getLineNumber() : -1, (int) d.getColumnNumber(),
                    mine ? msg : "[internal " + file + "] " + msg, hint));
        }
        if (errors.isEmpty()) errors.add(new CompileError(-1, -1, "Compilation failed (no diagnostics)", null));
        return new CompileResult(false, errors);
    }
}
