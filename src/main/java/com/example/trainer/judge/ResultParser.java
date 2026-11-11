package com.example.trainer.judge;

import java.util.ArrayList;
import java.util.List;

/** Parses the tab-separated protocol lines printed by the generated harness ({@code @@RES} and {@code @@EX}). */
final class ResultParser {
    static final String RES = "@@RES\t";
    static final String EX = "@@EX\t";

    record TestResult(int idx, boolean hidden, String status, long ms, String input, String expected, String actual,
                      String message, String stdout) {}

    /** {@code firstBad} is the first status that is neither PASS nor SKIPPED, or null. */
    record Parsed(List<TestResult> tests, int passed, String firstBad) {
        int total() { return tests.size(); }
    }

    private ResultParser() {}

    static Parsed parseResults(List<String> lines) {
        List<TestResult> tests = new ArrayList<>();
        String firstBad = null;
        int passed = 0;
        for (String ln : lines) {
            String[] f = ln.split("\t", -1);
            if (f.length < 10) continue;
            String status = f[3];
            if (status.equals("PASS")) passed++;
            else if (firstBad == null && !status.equals("SKIPPED")) firstBad = status;
            tests.add(new TestResult(Integer.parseInt(f[1]), Boolean.parseBoolean(f[2]), status, Long.parseLong(f[4]),
                    unesc(f[5]), unesc(f[6]), unesc(f[7]), unesc(f[8]), unesc(f[9])));
        }
        return new Parsed(tests, passed, firstBad);
    }

    static List<Example> parseExamples(List<String> lines) {
        List<Example> out = new ArrayList<>();
        for (String ln : lines) {
            String[] p = ln.split("\t", -1);
            if (p.length < 3) continue;
            out.add(new Example(unesc(p[2]), p.length > 3 ? unesc(p[3]) : ""));
        }
        return out;
    }

    /** Inverse of the harness' esc(): \n, \t and \\ . */
    static String unesc(String s) {
        if (s.indexOf('\\') < 0) return s;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char n = s.charAt(++i);
                sb.append(n == 'n' ? '\n' : n == 't' ? '\t' : n);
            } else sb.append(c);
        }
        return sb.toString();
    }
}
