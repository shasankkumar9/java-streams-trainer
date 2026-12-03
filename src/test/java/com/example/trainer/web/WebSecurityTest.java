package com.example.trainer.web;

import com.example.trainer.judge.ExampleService;
import com.example.trainer.judge.JavaLevels;
import com.example.trainer.judge.JudgeService;
import com.example.trainer.questions.QuestionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** Raw-socket tests: the HTTP client library would not let us forge the Host header. */
class WebSecurityTest {
    static TrainerServer server;
    static int port;

    @BeforeAll
    static void start() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        JavaLevels levels = new JavaLevels(mapper, Runtime.version().feature());
        JudgeService judge = new JudgeService(mapper);
        server = new TrainerServer(0, mapper, new QuestionRepository(mapper), judge, new ExampleService(judge, levels.lowest()), levels, false);
        server.start();
        port = server.port();
    }

    @AfterAll
    static void stop() { server.stop(); }

    private static String http(String method, String path, String host, String extraHeaders, byte[] body) throws Exception {
        try (Socket s = new Socket("127.0.0.1", port)) {
            s.setSoTimeout(15_000);
            OutputStream out = s.getOutputStream();
            out.write((method + " " + path + " HTTP/1.1\r\nHost: " + host + "\r\n" + extraHeaders
                    + "Content-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            out.write(body);
            out.flush();
            InputStream in = s.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            in.transferTo(buf);
            return buf.toString(StandardCharsets.UTF_8);
        }
    }

    private static String status(String response) { return response.substring(0, response.indexOf("\r\n")); }

    @Test
    void servesTheUiOnLocalhostAndLoopbackHosts() throws Exception {
        assertTrue(status(http("GET", "/", "localhost:" + port, "", new byte[0])).contains("200"));
        String api = http("GET", "/api/config", "127.0.0.1:" + port, "", new byte[0]);
        assertTrue(status(api).contains("200"));
        assertTrue(api.contains("\"defaultLevel\":17"), api);
    }

    @Test
    void rejectsForeignHostHeader() throws Exception {
        assertTrue(status(http("GET", "/", "evil.example.com", "", new byte[0])).contains("403"));
        assertTrue(status(http("GET", "/api/config", "evil.example.com:" + port, "", new byte[0])).contains("403"));
    }

    @Test
    void publicModeAcceptsAnyHost() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        JavaLevels levels = new JavaLevels(mapper, Runtime.version().feature());
        JudgeService judge = new JudgeService(mapper);
        TrainerServer open = new TrainerServer(0, mapper, new QuestionRepository(mapper), judge, new ExampleService(judge, levels.lowest()), levels, true);
        open.start();
        try (Socket s = new Socket("127.0.0.1", open.port())) {
            s.setSoTimeout(15_000);
            s.getOutputStream().write("GET /api/config HTTP/1.1\r\nHost: x.vercel.app\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            String r = new String(s.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            assertTrue(status(r).contains("200"), r);
        } finally {
            open.stop();
        }
    }

    @Test
    void runRequiresTheCustomHeader() throws Exception {
        String r = http("POST", "/api/run", "localhost:" + port, "X-Question: 1\r\n", "return null;".getBytes(StandardCharsets.UTF_8));
        assertTrue(status(r).contains("400"), r);
    }

    @Test
    void capsTheRequestBody() throws Exception {
        byte[] big = new byte[Api.MAX_BODY_BYTES + 1];
        java.util.Arrays.fill(big, (byte) 'x');
        String r = http("POST", "/api/run", "localhost:" + port, "X-Requested-With: jst\r\nX-Question: 1\r\n", big);
        assertTrue(status(r).contains("413"), r);
    }

    @Test
    void rejectsUnknownJavaLevel() throws Exception {
        String r = http("POST", "/api/run", "localhost:" + port, "X-Requested-With: jst\r\nX-Question: 1\r\nX-Java-Level: 5\r\n", "x".getBytes());
        assertTrue(status(r).contains("400"), r);
    }

    @Test
    void refusesPathTraversal() throws Exception {
        assertTrue(status(http("GET", "/..%2Fquestions/q01.json", "localhost:" + port, "", new byte[0])).contains("404"));
        assertTrue(status(http("GET", "/questions/q01.json", "localhost:" + port, "", new byte[0])).contains("404"));
    }
}
