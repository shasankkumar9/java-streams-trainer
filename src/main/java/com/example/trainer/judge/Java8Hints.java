package com.example.trainer.judge;

import com.example.trainer.Resources;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.regex.Pattern;

/**
 * "This API needs Java N+" hints for compile errors, from a small lookup table (judge/java8-hints.json).
 * It matches javac's "cannot find symbol" text, so it is a heuristic: unlisted newer APIs simply get no hint.
 */
final class Java8Hints {
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Entry(String match, int since, String alt) {}

    private record Compiled(Pattern pattern, Entry entry) {}

    private final List<Compiled> table;

    Java8Hints(ObjectMapper mapper) {
        try (InputStream in = Resources.open("judge/java8-hints.json")) {
            List<Entry> entries = mapper.readValue(in, new TypeReference<List<Entry>>() {});
            table = entries.stream().map(e -> new Compiled(Pattern.compile(e.match()), e)).toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** @return a one-line hint, or null if the error is not a known newer-API case or the level is new enough. */
    String find(JavaLevel level, String message) {
        for (Compiled c : table) {
            if (level.id() < c.entry().since() && c.pattern().matcher(message).find())
                return "Hint: this API needs Java " + c.entry().since() + "+ (you are on " + level.label() + ") - " + c.entry().alt() + ".";
        }
        return null;
    }
}
