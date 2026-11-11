package com.example.trainer.judge;

import com.example.trainer.Resources;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Comparator;
import java.util.List;

/**
 * The selectable language levels, data-driven from judge/levels.json (add Java 11 / 21 there).
 * Levels newer than the JDK running the server are dropped, because javac cannot target them.
 */
public final class JavaLevels {
    private final List<JavaLevel> levels;
    private final JavaLevel defaultLevel;

    public JavaLevels(ObjectMapper mapper, int jdkFeature) {
        try (InputStream in = Resources.open("judge/levels.json")) {
            var tree = mapper.readTree(in);
            List<JavaLevel> all = mapper.readerForListOf(JavaLevel.class).readValue(tree.get("levels"));
            this.levels = all.stream().filter(l -> l.id() <= jdkFeature).sorted(Comparator.comparingInt(JavaLevel::id)).toList();
            int def = tree.get("default").asInt();
            this.defaultLevel = levels.stream().filter(l -> l.id() == def).findFirst()
                    .orElse(levels.isEmpty() ? null : levels.get(levels.size() - 1));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        if (levels.isEmpty()) throw new IllegalStateException("No supported Java levels for JDK " + jdkFeature);
    }

    public List<JavaLevel> all() { return levels; }

    public JavaLevel defaultLevel() { return defaultLevel; }

    /** The oldest level: the strictest, used for generating examples. */
    public JavaLevel lowest() { return levels.get(0); }

    /** @return the level, or null when the id is not offered. */
    public JavaLevel find(int id) {
        return levels.stream().filter(l -> l.id() == id).findFirst().orElse(null);
    }
}
