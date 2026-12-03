package com.example.trainer.judge;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;

/** Runs the compiled harness ({@code Main}) in a separate JVM with an overall time limit. */
final class ChildRunner {
    private static final int MAX_OUTPUT_CHARS = 2_000_000;

    /** {@code lines} holds only the protocol lines that start with {@code prefix}; {@code finished} is false on timeout. */
    record Run(List<String> lines, boolean finished) {}

    Run run(Path classDir, String mode, String prefix, long timeoutMs) throws IOException, InterruptedException {
        // The JVM that runs the server also runs the learner's code: no PATH lookup, no shell, no extra agents.
        String javaBin = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        ProcessBuilder pb = new ProcessBuilder(javaBin, "-Xmx256m", "-Xss2m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1",
                "-Xshare:auto", "-cp", classDir.toString(), "Main", mode)
                .directory(classDir.toFile())
                .redirectError(ProcessBuilder.Redirect.DISCARD);
        pb.environment().remove("JAVA_TOOL_OPTIONS");
        pb.environment().remove("JDK_JAVA_OPTIONS");
        pb.environment().remove("_JAVA_OPTIONS");
        if ("1".equals(System.getenv("TRAINER_PUBLIC"))) {   // strangers' code must not inherit the host's environment
            pb.environment().clear();
            pb.environment().put("LANG", "C.UTF-8");
        }
        Process p = pb.start();
        List<String> lines = Collections.synchronizedList(new ArrayList<>());
        Thread reader = new Thread(() -> {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String ln;
                int total = 0;
                while ((ln = br.readLine()) != null) {
                    total += ln.length();
                    if (ln.startsWith(prefix) && total < MAX_OUTPUT_CHARS) lines.add(ln);
                }
            } catch (IOException ignored) {
                // process was killed
            }
        });
        reader.setDaemon(true);
        reader.start();
        try {
            boolean finished = p.waitFor(timeoutMs, TimeUnit.MILLISECONDS);
            if (!finished) {
                p.destroyForcibly();
                p.waitFor(2, TimeUnit.SECONDS);   // release file handles so the temp dir can be deleted (Windows)
            }
            reader.join(1000);
            synchronized (lines) {
                return new Run(new ArrayList<>(lines), finished);
            }
        } finally {
            if (p.isAlive()) p.destroyForcibly();
        }
    }
}
