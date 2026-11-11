package com.example.trainer.judge;

import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Startup checks: fail fast, with a clear message, if this JDK cannot judge submissions.
 * Note: the app itself is compiled for Java 17, so a JVM older than 17 never reaches this code - the JVM itself reports
 * UnsupportedClassVersionError first. The version check below is a second line of defence (and documents the requirement).
 */
public final class Preflight {
    public static final int MIN_JDK = 17;

    private Preflight() {}

    /** @throws IllegalStateException with a user-facing message */
    public static void check(JavaLevels levels) {
        int feature = Runtime.version().feature();
        if (feature < MIN_JDK)
            throw new IllegalStateException("Java Streams Trainer needs a JDK " + MIN_JDK + " or newer (found " + feature + "). "
                    + "Install JDK 17+ and point JAVA_HOME at it.");
        JavaCompiler jc = ToolProvider.getSystemJavaCompiler();
        if (jc == null)
            throw new IllegalStateException("No Java compiler found - run with a JDK (not a JRE). java.home = " + System.getProperty("java.home"));
        for (JavaLevel level : levels.all()) {
            Path tmp = null;
            try {
                tmp = Files.createTempDirectory("jst-pre");
                Path src = Files.writeString(tmp.resolve("Probe.java"), "public class Probe {}\n");
                ByteArrayOutputStream err = new ByteArrayOutputStream();
                int rc = jc.run(null, null, new PrintStream(err, true, StandardCharsets.UTF_8),
                        "--release", String.valueOf(level.id()), "-d", tmp.toString(), src.toString());
                if (rc != 0)
                    throw new IllegalStateException("This JDK (" + Runtime.version() + ") cannot compile with 'javac --release " + level.id()
                            + "', so " + level.label() + " mode is unavailable. Use a JDK whose javac supports --release " + level.id()
                            + " (JDK 17 and 21 do), or remove that level from judge/levels.json. javac said: "
                            + err.toString(StandardCharsets.UTF_8).trim());
            } catch (IOException e) {
                throw new IllegalStateException("Cannot write to the temp directory: " + e.getMessage(), e);
            } finally {
                if (tmp != null) JudgeService.deleteTree(tmp);
            }
        }
    }
}
