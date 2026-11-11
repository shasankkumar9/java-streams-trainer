package com.example.trainer.judge;

import com.example.trainer.questions.Question;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Checks question constraints (e.g. "must use reduce") against the learner's source, comments stripped. */
final class Linter {
    record LintResult(boolean ok, String message) {}

    private Linter() {}

    static List<LintResult> check(Question q, String body) {
        String clean = body.replaceAll("(?s)/\\*.*?\\*/", " ").replaceAll("//[^\n]*", " ");
        List<LintResult> out = new ArrayList<>();
        for (Question.LintRule r : q.lintRules()) {
            boolean found = Pattern.compile(r.regex()).matcher(clean).find();
            out.add(new LintResult(r.require() ? found : !found, r.message()));
        }
        return out;
    }

    static boolean allOk(List<LintResult> results) {
        return results.stream().allMatch(LintResult::ok);
    }
}
