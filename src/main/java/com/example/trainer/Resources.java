package com.example.trainer;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** Classpath resource helpers (works the same from the IDE, exec:java and the shaded jar). */
public final class Resources {
    private Resources() {}

    /** @return the stream, or null when the resource does not exist. Path has no leading slash. */
    public static InputStream open(String path) {
        Path f = devFile(path);
        if (f != null) try { return Files.newInputStream(f); } catch (IOException e) { throw new UncheckedIOException(e); }
        return Resources.class.getResourceAsStream("/" + path);
    }

    public static boolean exists(String path) {
        return devFile(path) != null || Resources.class.getResource("/" + path) != null;
    }

    /** Dev only: run with -Dtrainer.resources=src/main/resources to read resources straight from the source tree (no rebuild on edit). */
    private static Path devFile(String path) {
        String dir = System.getProperty("trainer.resources");
        if (dir == null) return null;
        Path f = Path.of(dir).resolve(path).normalize();
        return f.startsWith(Path.of(dir).normalize()) && Files.isRegularFile(f) ? f : null;
    }

    public static byte[] bytes(String path) {
        try (InputStream in = open(path)) {
            if (in == null) throw new IllegalStateException("Missing classpath resource: " + path);
            return in.readAllBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static String text(String path) {
        return new String(bytes(path), StandardCharsets.UTF_8);
    }
}
