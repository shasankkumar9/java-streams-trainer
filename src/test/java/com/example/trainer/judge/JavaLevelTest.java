package com.example.trainer.judge;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** --release 8 must reject newer syntax AND newer APIs; --release 17 accepts them. */
@Execution(ExecutionMode.CONCURRENT)
class JavaLevelTest {

    private static final String VAR_BODY = "        var total = words.stream().mapToInt(String::length).sum();\n        return total;";
    private static final String TO_LIST_BODY = "        return lists.stream().flatMap(List::stream).distinct().sorted().toList();";

    @Test
    void varIsACompilationErrorOnJava8ButAcceptedOnJava17() {
        JudgeResult on8 = TestSupport.judge(29, "submit", 8, VAR_BODY);
        assertEquals("Compilation Error", on8.verdict(), on8.toString());
        assertTrue(on8.errors().get(0).hint().contains("Java 10"), on8.toString());
        assertEquals("Accepted", TestSupport.judge(29, "submit", 17, VAR_BODY).verdict());
    }

    @Test
    void streamToListIsACompilationErrorOnJava8ButAcceptedOnJava17() {
        JudgeResult on8 = TestSupport.judge(21, "submit", 8, TO_LIST_BODY);
        assertEquals("Compilation Error", on8.verdict(), on8.toString());
        assertTrue(on8.errors().get(0).hint().contains("Java 16"), on8.toString());
        assertEquals("Accepted", TestSupport.judge(21, "submit", 17, TO_LIST_BODY).verdict());
    }

    static Stream<Arguments> newerApis() {
        String sum = "words.stream().mapToInt(String::length).sum()";
        return Stream.of(
            Arguments.of("List.of", "        return List.of(1, 2).size() * 0 + " + sum + ";", "Java 9"),
            Arguments.of("Map.of", "        return Map.of(1, 2).size() * 0 + " + sum + ";", "Java 9"),
            Arguments.of("String.isBlank", "        return words.stream().filter(w -> !w.isBlank()).mapToInt(String::length).sum();", "Java 11"),
            Arguments.of("Optional.isEmpty", "        if (words.stream().findFirst().isEmpty()) return 0;\n        return " + sum + ";", "Java 11"),
            Arguments.of("takeWhile", "        return words.stream().takeWhile(w -> true).mapToInt(String::length).sum();", "Java 9"),
            Arguments.of("Collectors.teeing", "        Object o = words.stream().collect(Collectors.teeing(Collectors.counting(), Collectors.counting(), (a, b) -> a));\n        return " + sum + ";", "Java 12"));
    }

    @ParameterizedTest(name = "{0} needs {2}+")
    @MethodSource("newerApis")
    void newerApisFailOnJava8WithAHintAndWorkOnJava17(String api, String body, String expectedHint) {
        JudgeResult on8 = TestSupport.judge(29, "run", 8, body);
        assertEquals("Compilation Error", on8.verdict(), api + " -> " + on8);
        assertNotNull(on8.errors().get(0).hint(), api + " -> " + on8);
        assertTrue(on8.errors().get(0).hint().contains(expectedHint), api + " -> " + on8.errors().get(0).hint());
        assertEquals("Accepted", TestSupport.judge(29, "run", 17, body).verdict(), api + " on 17");
    }

    @Test
    void ordinaryErrorsGetNoHint() {
        JudgeResult r = TestSupport.judge(29, "run", 8, "        return words.stream().mapToInt(String::lenght).sum();");
        assertEquals("Compilation Error", r.verdict());
        assertNull(r.errors().get(0).hint());
    }

    @Test
    void solutionHeaderShowsTheActiveLevel() {
        String src = JudgeService.solutionSource(TestSupport.QUESTIONS.get(1), TestSupport.level(8), "        return null;");
        assertTrue(src.startsWith("// Java 8\nimport java.util.*;"), src);
    }

    @Test
    void levelListIsDataDriven() {
        assertEquals(17, TestSupport.LEVELS.defaultLevel().id());
        assertEquals(8, TestSupport.LEVELS.lowest().id());
        assertNull(TestSupport.LEVELS.find(5));
    }
}
