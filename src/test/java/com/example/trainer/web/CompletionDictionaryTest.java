package com.example.trainer.web;

import com.example.trainer.Resources;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Structure checks for the editor's suggestion dictionary (completion/completions.json). */
class CompletionDictionaryTest {

    private static JsonNode load() throws Exception {
        try (InputStream in = Resources.open("completion/completions.json")) {
            return new ObjectMapper().readTree(in);
        }
    }

    @Test
    void everyMemberHasNameSignatureDescriptionAndAValidSince() throws Exception {
        JsonNode types = load().get("types");
        assertTrue(types.size() >= 20);
        types.fields().forEachRemaining(t -> t.getValue().get("members").forEach(m -> {
            String where = t.getKey() + "." + m.path("name").asText();
            assertFalse(m.path("name").asText().isBlank(), where);
            assertFalse(m.path("sig").asText().isBlank(), where);
            assertFalse(m.path("desc").asText().isBlank(), where);
            int since = m.path("since").asInt(8);
            assertTrue(since >= 8 && since <= 21, where + " since=" + since);
            // snippets must have balanced ${n:...} stops that use only numbered placeholders
            String snippet = m.path("snippet").asText("");
            assertEquals(snippet.chars().filter(c -> c == '{').count(), snippet.chars().filter(c -> c == '}').count(), where + " snippet braces");
        }));
    }

    @Test
    void coversTheRequiredTypes() throws Exception {
        Set<String> names = new HashSet<>();
        load().get("types").fieldNames().forEachRemaining(names::add);
        for (String t : new String[]{"Stream", "IntStream", "LongStream", "DoubleStream", "Collectors", "Comparator", "Map.Entry",
                "Optional", "List", "Set", "Map", "String", "Arrays", "Function", "Math", "Employee", "Student", "Order"})
            assertTrue(names.contains(t), "missing type " + t);
    }

    @Test
    void membersAddedAfterJava8CarryASinceField() throws Exception {
        JsonNode types = load().get("types");
        assertEquals(16, since(types, "Stream", "toList"));
        assertEquals(9, since(types, "Stream", "takeWhile"));
        assertEquals(9, since(types, "Stream", "dropWhile"));
        assertEquals(11, since(types, "String", "isBlank"));
        assertEquals(9, since(types, "List", "of"));
        assertEquals(9, since(types, "Map", "of"));
        assertEquals(11, since(types, "Optional", "isEmpty"));
        assertEquals(12, since(types, "Collectors", "teeing"));
    }

    private static int since(JsonNode types, String type, String member) {
        for (JsonNode m : types.get(type).get("members"))
            if (m.get("name").asText().equals(member)) return m.path("since").asInt(8);
        throw new AssertionError(type + "." + member + " not in the dictionary");
    }
}
