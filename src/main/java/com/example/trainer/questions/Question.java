package com.example.trainer.questions;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.ArrayList;
import java.util.List;

/**
 * One practice question, loaded from questions/qNN.json.
 * {@code cases} are Java argument expressions (e.g. {@code Data.emps1()}); the harness is generated from them at judge time.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record Question(int id, String title, String statement, String returnType, String name, String params,
                       String refBody, List<String> cases, int visible, boolean ordered, int pattern, List<Integer> accept,
                       boolean anchor, String collector, String note, boolean nostream,
                       List<Rule> require, List<Rule> forbid) {

    /** A regex over the learner's code (comments stripped); {@code message} is shown as the constraint. */
    public record Rule(String regex, String message) {}

    /** A lint rule: {@code require} = the regex must be found, otherwise it must NOT be found. */
    public record LintRule(boolean require, String regex, String message) {}

    public static final String IMPORTS = "import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\n";

    static final Rule DEFAULT_STREAM = new Rule(
            "\\.stream\\(|Stream\\.|\\.chars\\(\\)|IntStream|Arrays\\.stream|Collectors\\.|\\.codePoints\\(\\)",
            "Solve it with the Streams API (no plain loops)");

    public String signature() {
        return "public static " + returnType + " " + name + "(" + params + ") {";
    }

    /** Locked lines above the editable body. Line numbers of Solution.java must match the editor. */
    public String header() {
        return IMPORTS + "\npublic class Solution {\n\n    // Q" + id + ". " + title + "\n    " + signature() + "\n";
    }

    public String footer() {
        return "    }\n}\n";
    }

    public String starter() {
        return "        // TODO: write your solution here\n        return " + defaultValue() + ";\n";
    }

    private String defaultValue() {
        return switch (returnType) {
            case "boolean" -> "false";
            case "int", "long", "double" -> "0";
            default -> "null";
        };
    }

    /** Parameter names in order, e.g. "List<String> names, List<Integer> ages" -> [names, ages]. */
    public List<String> paramNames() {
        List<String> out = new ArrayList<>();
        int depth = 0;
        StringBuilder cur = new StringBuilder();
        for (char ch : params.toCharArray()) {
            if (ch == '<') depth++;
            if (ch == '>') depth--;
            if (ch == ',' && depth == 0) { out.add(lastToken(cur)); cur.setLength(0); }
            else cur.append(ch);
        }
        if (!cur.toString().isBlank()) out.add(lastToken(cur));
        return out;
    }

    private static String lastToken(CharSequence s) {
        String t = s.toString().trim();
        return t.substring(t.lastIndexOf(' ') + 1);
    }

    public List<LintRule> lintRules() {
        List<LintRule> out = new ArrayList<>();
        if (!nostream) out.add(new LintRule(true, DEFAULT_STREAM.regex(), DEFAULT_STREAM.message()));
        for (Rule r : require) out.add(new LintRule(true, r.regex(), r.message()));
        for (Rule r : forbid) out.add(new LintRule(false, r.regex(), r.message()));
        return out;
    }

    /** Human-readable constraints shown in the problem pane. */
    public List<String> constraints() {
        List<String> out = new ArrayList<>();
        if (!nostream) out.add(DEFAULT_STREAM.message());
        for (Rule r : require) out.add(r.message());
        for (Rule r : forbid) out.add("Not allowed: " + r.message());
        return out;
    }
}
