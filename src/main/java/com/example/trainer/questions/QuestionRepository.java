package com.example.trainer.questions;

import com.example.trainer.Resources;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Loads questions/q01.json, q02.json, ... (consecutive ids) and questions/patterns.json from the classpath. */
public final class QuestionRepository {
    private final List<Question> all;
    private final Map<Integer, Question> byId = new LinkedHashMap<>();
    private final Map<String, String> patterns;

    public QuestionRepository(ObjectMapper mapper) {
        try {
            List<Question> list = new ArrayList<>();
            for (int id = 1; Resources.exists(path(id)); id++) {
                try (InputStream in = Resources.open(path(id))) {
                    Question q = mapper.readValue(in, Question.class);
                    if (q.id() != id) throw new IllegalStateException(path(id) + " has id " + q.id());
                    list.add(q);
                    byId.put(id, q);
                }
            }
            if (list.isEmpty()) throw new IllegalStateException("No questions found on the classpath");
            all = Collections.unmodifiableList(list);
            try (InputStream in = Resources.open("questions/patterns.json")) {
                patterns = Collections.unmodifiableMap(mapper.readValue(in, new TypeReference<LinkedHashMap<String, String>>() {}));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String path(int id) {
        return String.format("questions/q%02d.json", id);
    }

    public List<Question> all() { return all; }

    /** @return the question, or null if the id is unknown. */
    public Question get(int id) { return byId.get(id); }

    /** Pattern number (as a string key) to pattern name. */
    public Map<String, String> patterns() { return patterns; }
}
