package com.example.trainer;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/** Classpath resource helpers (works the same from the IDE, exec:java and the shaded jar). */
public final class Resources {
    private Resources() {}

    /** @return the stream, or null when the resource does not exist. Path has no leading slash. */
    public static InputStream open(String path) {
        return Resources.class.getResourceAsStream("/" + path);
    }

    public static boolean exists(String path) {
        return Resources.class.getResource("/" + path) != null;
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
