package com.example.trainer.web;

import com.example.trainer.Resources;
import com.example.trainer.judge.ExampleService;
import com.example.trainer.judge.JavaLevel;
import com.example.trainer.judge.JavaLevels;
import com.example.trainer.judge.JudgeService;
import com.example.trainer.questions.Question;
import com.example.trainer.questions.QuestionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletionException;

/** JSON endpoints under /api. */
final class Api {
    /** Cap on the size of a submitted method body. */
    static final int MAX_BODY_BYTES = 50_000;

    private final ObjectMapper mapper;
    private final QuestionRepository questions;
    private final JudgeService judge;
    private final ExampleService examples;
    private final JavaLevels levels;
    private final byte[] questionsJson;

    Api(ObjectMapper mapper, QuestionRepository questions, JudgeService judge, ExampleService examples, JavaLevels levels) {
        this.mapper = mapper;
        this.questions = questions;
        this.judge = judge;
        this.examples = examples;
        this.levels = levels;
        try {
            this.questionsJson = mapper.writeValueAsBytes(questionsPayload());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** What the UI needs about a question. Examples are fetched separately (they are computed lazily). */
    record QuestionView(int id, String title, String text, int pattern, String patternName, List<Integer> accept, boolean anchor,
                        String collector, String note, boolean requiresStreams, String refBody, String header, String footer,
                        String starter, int cases, int visible, List<String> constraints) {}

    private Map<String, Object> questionsPayload() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("patterns", questions.patterns());
        out.put("models", JudgeService.modelsSource());
        out.put("questions", questions.all().stream().map(q -> new QuestionView(q.id(), q.title(), q.statement(), q.pattern(),
                questions.patterns().get(String.valueOf(q.pattern())), q.accept(), q.anchor(), q.collector(), q.note(), !q.nostream(),
                q.refBody(), q.header(), q.footer(), q.starter(), q.cases().size(), q.visible(), q.constraints())).toList());
        return out;
    }

    /** Dispatches GET /api/* ; returns false when the path is not an API path. */
    boolean get(HttpExchange ex, String path) throws IOException {
        switch (path) {
            case "/api/config" -> {
                Map<String, Object> cfg = new LinkedHashMap<>();
                cfg.put("levels", levels.all());
                cfg.put("defaultLevel", levels.defaultLevel().id());
                TrainerServer.send(ex, 200, "application/json", mapper.writeValueAsBytes(cfg));
            }
            case "/api/questions" -> TrainerServer.send(ex, 200, "application/json", questionsJson);
            case "/api/completions" -> TrainerServer.send(ex, 200, "application/json", Resources.bytes("completion/completions.json"));
            case "/api/examples" -> examples(ex);
            default -> { return false; }
        }
        return true;
    }

    private void examples(HttpExchange ex) throws IOException {
        Question q = null;
        String query = ex.getRequestURI().getQuery();
        if (query != null && query.startsWith("id=")) {
            try { q = questions.get(Integer.parseInt(query.substring(3))); } catch (NumberFormatException ignored) { }
        }
        if (q == null) { TrainerServer.send(ex, 404, "application/json", "{\"error\":\"unknown question\"}"); return; }
        try {
            TrainerServer.send(ex, 200, "application/json", mapper.writeValueAsBytes(examples.get(q)));
        } catch (CompletionException e) {
            System.err.println("Examples failed for Q" + q.id() + ": " + e.getCause());
            TrainerServer.send(ex, 500, "application/json", "{\"error\":\"could not compute examples\"}");
        }
    }

    /** POST /api/run : body = the learner's method body; headers X-Question, X-Mode (run|submit), X-Java-Level. */
    void run(HttpExchange ex) throws IOException {
        if (!ex.getRequestMethod().equals("POST") || !"jst".equals(ex.getRequestHeaders().getFirst("X-Requested-With"))) {
            TrainerServer.send(ex, 400, "application/json", "{\"error\":\"bad request\"}");
            return;
        }
        JavaLevel level = levels.defaultLevel();
        String lv = ex.getRequestHeaders().getFirst("X-Java-Level");
        if (lv != null) {
            try { level = levels.find(Integer.parseInt(lv.trim())); } catch (NumberFormatException e) { level = null; }
            if (level == null) { TrainerServer.send(ex, 400, "application/json", "{\"error\":\"unsupported Java level\"}"); return; }
        }
        byte[] body;
        try (InputStream in = ex.getRequestBody()) { body = in.readNBytes(MAX_BODY_BYTES + 1); }
        if (body.length > MAX_BODY_BYTES) {
            TrainerServer.send(ex, 413, "application/json", "{\"error\":\"request body too large\"}");
            return;
        }
        int qid;
        try { qid = Integer.parseInt(ex.getRequestHeaders().getFirst("X-Question")); } catch (Exception e) { qid = -1; }
        String mode = "submit".equals(ex.getRequestHeaders().getFirst("X-Mode")) ? "submit" : "run";
        Object result;
        Question q = questions.get(qid);
        if (q == null) {
            result = Map.of("verdict", "Internal Error", "message", "Unknown question");
        } else {
            try {
                result = judge.judge(q, mode, level, new String(body, StandardCharsets.UTF_8));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                result = Map.of("verdict", "Internal Error", "message", "Interrupted");
            } catch (Throwable t) {
                t.printStackTrace();
                result = Map.of("verdict", "Internal Error", "message", String.valueOf(t));
            }
        }
        TrainerServer.send(ex, 200, "application/json", mapper.writeValueAsBytes(result));
    }
}
