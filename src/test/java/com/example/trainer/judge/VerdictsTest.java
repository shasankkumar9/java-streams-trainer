package com.example.trainer.judge;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Deliberately wrong submissions must be rejected with the right verdict (ported from tools/verify.py). */
@Execution(ExecutionMode.CONCURRENT)
class VerdictsTest {

    static Stream<Arguments> submissions() {
        return Stream.of(
            Arguments.of("starter code (return null)", 1, "        return null;", "Wrong Answer"),
            Arguments.of("empty map", 1, "        return new HashMap<>();", "Wrong Answer"),
            Arguments.of("compile error", 1, "        return employees.stream().colect(Collectors.toList());", "Compilation Error"),
            Arguments.of("NPE -> runtime error", 1, "        String s = null; s.length(); return null;", "Runtime Error"),
            Arguments.of("infinite loop", 1, "        while (true) { } ", "Time Limit Exceeded"),
            Arguments.of("loop instead of streams", 14, "        Map<Integer,String> m = new HashMap<>(); for (Employee e : employees) m.put(e.getId(), Objects.requireNonNull(e.getName())); return m;", "Constraint Not Met"),
            Arguments.of("println noise is fine", 29, "        System.out.println(\"hello\"); return words.stream().mapToInt(String::length).sum();", "Accepted"),
            Arguments.of("Q17 merge fn (must not silently merge)", 17, "        return employees.stream().collect(Collectors.toMap(Employee::getId, Function.identity(), (a, b) -> a));", "Wrong Answer"),
            Arguments.of("Q2 toMap tolerates a null dept (groupingBy must throw)", 2, "        return employees.stream().collect(Collectors.toMap(Employee::getDept, e -> 1L, Long::sum));", "Wrong Answer"),
            Arguments.of("Q5 toMap tolerates a null dept (groupingBy must throw)", 5, "        return employees.stream().collect(Collectors.toMap(Employee::getDept, Employee::getSalary, Double::sum));", "Wrong Answer"),
            Arguments.of("Q31 uses joining (forbidden)", 31, "        return employees.stream().map(Employee::getName).collect(Collectors.joining());", "Constraint Not Met"),
            Arguments.of("Q11 with Q39 semantics", 11, "        Set<Character> seen = new HashSet<>(); return s.chars().mapToObj(c -> (char) c).filter(c -> !seen.add(c)).findFirst().orElse(null);", "Wrong Answer"),
            Arguments.of("Q13 plain groupingBy (HashMap order)", 13, "        return nums.stream().collect(Collectors.groupingBy(n -> n % 2 == 0 ? \"even\" : \"odd\"));", "Wrong Answer"),
            Arguments.of("Q32 int overflow", 32, "        return nums.stream().reduce(1, (a, b) -> a * b);", "Wrong Answer"),
            Arguments.of("Q46 charAt(0) on empty string", 46, "        return words.stream().filter(w -> \"aeiouAEIOU\".indexOf(w.charAt(0)) >= 0).count();", "Runtime Error"),
            Arguments.of("Q45 count>0 is wrong on empty/ties", 45, "        return employees.stream().filter(e -> e.getSalary() > 30000).count() > 0;", "Wrong Answer"),
            Arguments.of("Q45 right output but not allMatch", 45, "        return employees.stream().noneMatch(e -> e.getSalary() <= 30000);", "Constraint Not Met"),
            Arguments.of("Q49 boxed but correct output", 49, "        return new double[]{ Arrays.stream(arr).boxed().mapToInt(i -> i).sum(), Arrays.stream(arr).boxed().mapToInt(i -> i).average().orElse(0) };", "Constraint Not Met"),
            Arguments.of("Q41 stream-free loop is fine", 41, "        int best = 0; for (int i = 0; i < s.length(); i++) { Set<Character> w = new HashSet<>(); int j = i; while (j < s.length() && w.add(s.charAt(j))) j++; best = Math.max(best, j - i); } return best;", "Accepted")
        );
    }

    @ParameterizedTest(name = "{0} -> {3}")
    @MethodSource("submissions")
    void verdict(String name, int qid, String body, String expected) {
        JudgeResult r = TestSupport.judge(qid, "submit", 17, body);
        assertEquals(expected, r.verdict(), () -> name + " -> " + r);
    }

    @Test
    void compileErrorLineMatchesTheEditor() {
        JudgeResult r = TestSupport.judge(1, "run", 17, "        return employees.stream().colect(Collectors.toList());");
        String lockedHeader = "// Java 17\n" + TestSupport.QUESTIONS.get(1).header();
        int headerLines = (int) lockedHeader.chars().filter(c -> c == '\n').count();
        assertEquals("Compilation Error", r.verdict());
        assertEquals(headerLines + 1, r.errors().get(0).line());   // first body line, 1-based, as the editor numbers it
    }

    @Test
    void runModeExecutesOnlyTheVisibleTests() {
        String body = TestSupport.refBody(TestSupport.QUESTIONS.get(1));
        JudgeResult run = TestSupport.judge(1, "run", 17, body);
        JudgeResult submit = TestSupport.judge(1, "submit", 17, body);
        assertEquals(TestSupport.QUESTIONS.get(1).visible(), run.total());
        assertEquals(2, run.total());
        assertTrue(run.tests().stream().noneMatch(t -> t.hidden()));
        assertEquals(TestSupport.QUESTIONS.get(1).cases().size(), submit.total());
        assertTrue(submit.tests().stream().anyMatch(t -> t.hidden()));
    }

    @Test
    void hiddenTestFailureIsCaughtOnSubmitButNotOnRun() {
        // Q46: charAt(0) only blows up on the empty string, which is a hidden case
        String body = "        return words.stream().filter(w -> \"aeiouAEIOU\".indexOf(w.charAt(0)) >= 0).count();";
        assertEquals("Accepted", TestSupport.judge(46, "run", 17, body).verdict());
        JudgeResult submit = TestSupport.judge(46, "submit", 17, body);
        assertEquals("Runtime Error", submit.verdict());
        assertTrue(submit.tests().stream().anyMatch(t -> t.hidden() && t.status().equals("RUNTIME_ERROR")));
    }
}
