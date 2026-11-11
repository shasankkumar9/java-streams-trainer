package com.example.trainer.judge;

import com.example.trainer.questions.Question;
import com.example.trainer.questions.QuestionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;

/** Shared, lazily created services for the judge tests. */
public final class TestSupport {
    public static final ObjectMapper MAPPER = new ObjectMapper();
    public static final JavaLevels LEVELS = new JavaLevels(MAPPER, Runtime.version().feature());
    public static final QuestionRepository QUESTIONS = new QuestionRepository(MAPPER);
    public static final JudgeService JUDGE = new JudgeService(MAPPER);

    private TestSupport() {}

    public static JavaLevel level(int id) {
        JavaLevel l = LEVELS.find(id);
        if (l == null) throw new IllegalStateException("Level " + id + " not available on this JDK");
        return l;
    }

    /** The reference body indented like a learner would type it (8 spaces). */
    public static String refBody(Question q) {
        StringBuilder sb = new StringBuilder();
        for (String line : q.refBody().split("\n", -1)) {
            if (sb.length() > 0) sb.append('\n');
            sb.append(line.isBlank() ? line : "        " + line);
        }
        return sb.toString();
    }

    public static JudgeResult judge(int qid, String mode, int level, String body) {
        try {
            return JUDGE.judge(QUESTIONS.get(qid), mode, level(level), body);
        } catch (IOException | InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }
}
