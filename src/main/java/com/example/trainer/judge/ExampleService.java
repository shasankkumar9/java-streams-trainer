package com.example.trainer.judge;

import com.example.trainer.questions.Question;

import java.util.Collection;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The "examples" in the problem pane (visible inputs + expected output from the reference solution).
 * Computed lazily by running the harness once per question, cached for the life of the server, and pre-computed
 * in the background after startup so the first click is usually instant.
 */
public final class ExampleService {
    private final JudgeService judge;
    private final JavaLevel level;
    private final ConcurrentHashMap<Integer, CompletableFuture<List<Example>>> cache = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "examples");
        t.setDaemon(true);
        return t;
    });

    /** @param level the level the examples are generated at; the oldest one proves the reference solutions are Java 8-compatible */
    public ExampleService(JudgeService judge, JavaLevel level) {
        this.judge = judge;
        this.level = level;
    }

    /** Blocks until the examples of {@code q} are ready. */
    public List<Example> get(Question q) {
        CompletableFuture<List<Example>> f = future(q);
        try {
            return f.join();
        } catch (CompletionException e) {
            cache.remove(q.id(), f);   // allow a retry
            throw e;
        }
    }

    /** Starts computing every question's examples in the background (does not block). */
    public void precompute(Collection<Question> questions) {
        questions.forEach(this::future);
    }

    public void shutdown() { pool.shutdownNow(); }

    private CompletableFuture<List<Example>> future(Question q) {
        return cache.computeIfAbsent(q.id(), id -> CompletableFuture.supplyAsync(() -> {
            try {
                return judge.examples(q, level);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new CompletionException(e);
            } catch (Exception e) {
                throw new CompletionException(e);
            }
        }, pool));
    }
}
