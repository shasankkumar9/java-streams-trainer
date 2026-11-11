package com.example.trainer.judge;

import com.example.trainer.questions.Question;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Every reference solution must be Accepted in submit mode, on every language level (judged in parallel). */
@Execution(ExecutionMode.CONCURRENT)
class ReferenceSolutionsTest {

    static Stream<Arguments> questionsAndLevels() {
        return TestSupport.LEVELS.all().stream().flatMap(level ->
                TestSupport.QUESTIONS.all().stream().map(q -> Arguments.of(String.format("Q%02d @ %s", q.id(), level.label()), q, level)));
    }

    @Test
    void thereAreFiftyQuestions() {
        assertEquals(50, TestSupport.QUESTIONS.all().size());
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("questionsAndLevels")
    void referenceSolutionIsAccepted(String label, Question q, JavaLevel level) throws Exception {
        JudgeResult r = TestSupport.JUDGE.judge(q, "submit", level, TestSupport.refBody(q));
        assertEquals("Accepted", r.verdict(), () -> label + " -> " + r);
        assertEquals(q.cases().size(), r.total());
        assertEquals(r.total(), r.passed());
    }
}
