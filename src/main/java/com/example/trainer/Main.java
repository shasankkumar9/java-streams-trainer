package com.example.trainer;

import com.example.trainer.judge.*;
import com.example.trainer.questions.QuestionRepository;
import com.example.trainer.web.TrainerServer;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Java Streams Trainer, created by Shasank Kumar.
 * Run from the IDE (this class), with {@code ./mvnw compile exec:java}, or {@code java -jar target/java-streams-trainer-1.0.0.jar}.
 * Port: {@code PORT} env var or {@code --port N} (default 8080).
 */
public final class Main {
    private Main() {}

    public static void main(String[] args) throws Exception {
        int port;
        try {
            port = parsePort(args);
        } catch (IllegalArgumentException e) {
            System.err.println("ERROR: " + e.getMessage());
            System.exit(2);
            return;
        }

        ObjectMapper mapper = new ObjectMapper();
        JavaLevels levels = new JavaLevels(mapper, Runtime.version().feature());
        try {
            Preflight.check(levels);
        } catch (IllegalStateException e) {
            System.err.println("ERROR: " + e.getMessage());
            System.exit(1);
            return;
        }

        QuestionRepository questions = new QuestionRepository(mapper);
        JudgeService judge = new JudgeService(mapper);
        ExampleService examples = new ExampleService(judge, levels.lowest());
        boolean publicMode = "1".equals(System.getenv("TRAINER_PUBLIC"));
        TrainerServer server = new TrainerServer(port, mapper, questions, judge, examples, levels, publicMode);
        server.start();
        System.out.println("Java Streams Trainer running at http://localhost:" + server.port() + "  (Ctrl+C to stop)");
        System.out.println("JDK " + Runtime.version() + " - language levels: " + levels.all().stream().map(JavaLevel::label).toList());

        // warm up javac and pre-compute the problem-pane examples so the first click is fast
        Thread warm = new Thread(() -> {
            try {
                judge.judge(questions.get(1), "run", levels.defaultLevel(), questions.get(1).starter());
            } catch (Throwable ignored) {
                // warm-up only
            }
            if (!publicMode) examples.precompute(questions.all());   // serverless instances compute examples on demand
        }, "warmup");
        warm.setDaemon(true);
        warm.start();
    }

    static int parsePort(String[] args) {
        String p = System.getenv("PORT");
        for (int i = 0; i < args.length; i++) {
            if (args[i].equals("--port")) {
                if (i + 1 >= args.length) throw new IllegalArgumentException("--port needs a value");
                p = args[++i];
            }
        }
        if (p == null || p.isBlank()) return 8080;
        try {
            int port = Integer.parseInt(p.trim());
            if (port < 0 || port > 65535) throw new NumberFormatException();
            return port;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid port: " + p);
        }
    }
}
