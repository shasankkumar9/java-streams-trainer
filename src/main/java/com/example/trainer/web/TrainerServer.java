package com.example.trainer.web;

import com.example.trainer.Resources;
import com.example.trainer.judge.ExampleService;
import com.example.trainer.judge.JavaLevels;
import com.example.trainer.judge.JudgeService;
import com.example.trainer.questions.QuestionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The local web server (JDK HttpServer). SECURITY: this executes code you type, so it
 * binds to 127.0.0.1 only, rejects any Host header that is not localhost / 127.0.0.1 (DNS-rebinding guard),
 * requires the X-Requested-With header on /api/run (so other web pages cannot POST to it) and caps the request body.
 * Public mode (env TRAINER_PUBLIC=1, set by Dockerfile.vercel) binds to all interfaces and accepts any Host: anyone who
 * can reach the server can then run code in its container.
 */
public final class TrainerServer {
    private final HttpServer server;
    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final Api api;
    private final int port;
    private final boolean publicMode;

    /** @param port TCP port; 0 picks a free one (used by tests) */
    public TrainerServer(int port, ObjectMapper mapper, QuestionRepository questions, JudgeService judge,
                         ExampleService examples, JavaLevels levels, boolean publicMode) throws IOException {
        this.publicMode = publicMode;
        byte[] address = publicMode ? new byte[]{0, 0, 0, 0} : new byte[]{127, 0, 0, 1};
        this.server = HttpServer.create(new InetSocketAddress(InetAddress.getByAddress(address), port), 0);
        this.port = server.getAddress().getPort();
        this.api = new Api(mapper, questions, judge, examples, levels);
        server.createContext("/", this::handle);
        server.setExecutor(executor);
    }

    public int port() { return port; }

    public void start() { server.start(); }

    public void stop() {
        server.stop(0);
        executor.shutdownNow();
    }

    private void handle(HttpExchange ex) throws IOException {
        try {
            String host = ex.getRequestHeaders().getFirst("Host");
            if (!publicMode && (host == null || !(host.equals("localhost:" + port) || host.equals("127.0.0.1:" + port)))) {
                send(ex, 403, "text/plain", "Forbidden host");
                return;
            }
            String path = ex.getRequestURI().getPath();
            if (path.equals("/api/run")) { api.run(ex); return; }
            if (!ex.getRequestMethod().equals("GET")) { send(ex, 405, "text/plain", "Method not allowed"); return; }
            if (path.startsWith("/api/") && api.get(ex, path)) return;
            staticFile(ex, path);
        } catch (Throwable t) {
            t.printStackTrace();
            send(ex, 500, "text/plain", "Server error: " + t);
        }
    }

    private static void staticFile(HttpExchange ex, String path) throws IOException {
        if (path.equals("/")) path = "/index.html";
        // classpath resources have no real directory sandbox, so refuse anything that could climb out of /static
        if (path.contains("..") || path.contains("\\") || path.contains("\0") || path.contains("//") || path.startsWith("/api/")) {
            send(ex, 404, "text/plain", "Not found");
            return;
        }
        String res = "static" + path;
        if (path.endsWith("/") || !Resources.exists(res)) { send(ex, 404, "text/plain", "Not found"); return; }
        send(ex, 200, contentType(path), Resources.bytes(res));
    }

    static void send(HttpExchange ex, int code, String type, String s) throws IOException {
        send(ex, code, type, s.getBytes(StandardCharsets.UTF_8));
    }

    static void send(HttpExchange ex, int code, String type, byte[] b) throws IOException {
        boolean text = type.startsWith("text") || type.endsWith("json") || type.endsWith("javascript");
        ex.getResponseHeaders().set("Content-Type", type + (text ? "; charset=utf-8" : ""));
        ex.getResponseHeaders().set("Cache-Control", "no-store");
        ex.sendResponseHeaders(code, b.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(b); }
    }

    private static String contentType(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }
}
