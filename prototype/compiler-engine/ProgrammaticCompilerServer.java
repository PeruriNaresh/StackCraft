package com.stackcraft.compiler;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

/**
 * STACKCRAFT WARM PROGRAMMATIC JAVA COMPILER SERVICE
 *
 * Uses built-in JDK APIs only (zero external JAR dependencies):
 *   - com.sun.net.httpserver.HttpServer (bound strictly to 127.0.0.1)
 *   - javax.tools.ToolProvider.getSystemJavaCompiler() (jdk.compiler)
 *   - javax.tools.DiagnosticCollector<JavaFileObject> (structured line/col/message errors)
 *
 * Security:
 *   - Runs with `-proc:none` so untrusted trainee annotation processors NEVER execute inside this JVM.
 *   - Compiles only (.java -> .class); trainee bytecode is NEVER executed inside this daemon.
 */
public final class ProgrammaticCompilerServer {

    private static final AtomicLong COMPILATION_COUNT = new AtomicLong(0);
    private static final ConcurrentHashMap<String, CachedClasspath> CLASSPATH_CACHE = new ConcurrentHashMap<>();

    private record CachedClasspath(long lastModifiedMs, String value) {}

    public static void main(String[] args) throws Exception {
        int port = 3099;
        for (int i = 0; i < args.length; i++) {
            if ("--port".equals(args[i]) && i + 1 < args.length) {
                port = Integer.parseInt(args[++i]);
            }
        }

        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) {
            System.err.println("[COMPILER-DAEMON] FATAL: ToolProvider.getSystemJavaCompiler() returned null. A full JDK (not JRE) is required.");
            System.exit(2);
        }

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(Executors.newFixedThreadPool(4));

        server.createContext("/health", exchange -> {
            if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
                return;
            }
            String json = "{"
                    + "\"status\":\"UP\","
                    + "\"engine\":\"PROGRAMMATIC_API\","
                    + "\"jdk\":" + jsonStr(System.getProperty("java.version", "unknown")) + ","
                    + "\"pid\":" + ProcessHandle.current().pid() + ","
                    + "\"compilations\":" + COMPILATION_COUNT.get()
                    + "}";
            sendJson(exchange, 200, json);
        });

        server.createContext("/compile", exchange -> {
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
                return;
            }
            long startNs = System.nanoTime();
            try {
                String body;
                try (InputStream is = exchange.getRequestBody()) {
                    body = new String(is.readAllBytes(), StandardCharsets.UTF_8);
                }

                Map<String, Object> req = parseSimpleJsonObject(body);
                String outputDirStr = asString(req.get("outputDir"));
                String classpathFileStr = asString(req.get("classpathFile"));
                String workspaceRootStr = asString(req.get("workspaceRoot"));
                List<String> sourceFilePaths = asStringList(req.get("sourceFiles"));

                if (outputDirStr == null || outputDirStr.isBlank() || sourceFilePaths.isEmpty()) {
                    sendJson(exchange, 400, "{\"success\":false,\"error\":\"outputDir and non-empty sourceFiles are required\"}");
                    return;
                }

                Path outputDir = Path.of(outputDirStr);
                Files.createDirectories(outputDir);

                List<File> files = new ArrayList<>(sourceFilePaths.size());
                for (String p : sourceFilePaths) {
                    File f = new File(p);
                    if (f.isFile()) {
                        files.add(f);
                    }
                }
                if (files.isEmpty()) {
                    sendJson(exchange, 400, "{\"success\":false,\"error\":\"No existing Java source files found\"}");
                    return;
                }

                List<String> options = new ArrayList<>();
                options.add("-encoding");
                options.add("UTF-8");
                options.add("-parameters");
                options.add("-proc:none");
                options.add("-d");
                options.add(outputDir.toAbsolutePath().toString());

                String cp = loadClasspathCached(classpathFileStr);
                if (cp != null && !cp.isEmpty()) {
                    options.add("-cp");
                    options.add(cp);
                }

                DiagnosticCollector<JavaFileObject> collector = new DiagnosticCollector<>();
                boolean ok;
                try (StandardJavaFileManager fileManager =
                             compiler.getStandardFileManager(collector, Locale.ENGLISH, StandardCharsets.UTF_8)) {
                    Iterable<? extends JavaFileObject> units = fileManager.getJavaFileObjectsFromFiles(files);
                    JavaCompiler.CompilationTask task = compiler.getTask(
                            null,
                            fileManager,
                            collector,
                            options,
                            null,
                            units
                    );
                    ok = Boolean.TRUE.equals(task.call());
                }

                long durationMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                long count = COMPILATION_COUNT.incrementAndGet();

                String responseJson = buildCompileResponseJson(
                        ok,
                        durationMs,
                        files.size(),
                        count,
                        workspaceRootStr,
                        collector.getDiagnostics()
                );
                sendJson(exchange, 200, responseJson);
            } catch (Throwable t) {
                long durationMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                String errJson = "{"
                        + "\"success\":false,"
                        + "\"engine\":\"PROGRAMMATIC_API\","
                        + "\"durationMs\":" + durationMs + ","
                        + "\"error\":" + jsonStr(t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage())) + ","
                        + "\"diagnostics\":[]"
                        + "}";
                sendJson(exchange, 500, errJson);
            }
        });

        server.start();
        System.out.println("[COMPILER-DAEMON] Warm Programmatic JavaCompiler API listening on http://127.0.0.1:" + port
                + " (JDK " + System.getProperty("java.version") + ")");
        System.out.flush();
    }

    private static String loadClasspathCached(String cpFileStr) {
        if (cpFileStr == null || cpFileStr.isBlank()) return "";
        try {
            Path p = Path.of(cpFileStr);
            if (!Files.exists(p)) return "";
            long mtime = Files.getLastModifiedTime(p).toMillis();
            String key = p.toAbsolutePath().toString();
            CachedClasspath cached = CLASSPATH_CACHE.get(key);
            if (cached != null && cached.lastModifiedMs() == mtime) {
                return cached.value();
            }
            String content = Files.readString(p, StandardCharsets.UTF_8).trim();
            CLASSPATH_CACHE.put(key, new CachedClasspath(mtime, content));
            return content;
        } catch (IOException e) {
            return "";
        }
    }

    private static String buildCompileResponseJson(
            boolean success,
            long durationMs,
            int filesCompiled,
            long totalCompilations,
            String workspaceRootStr,
            List<Diagnostic<? extends JavaFileObject>> diagnostics
    ) {
        StringBuilder sb = new StringBuilder(1024);
        sb.append('{');
        sb.append("\"success\":").append(success).append(',');
        sb.append("\"engine\":\"PROGRAMMATIC_API\",");
        sb.append("\"durationMs\":").append(durationMs).append(',');
        sb.append("\"filesCompiled\":").append(filesCompiled).append(',');
        sb.append("\"totalCompilations\":").append(totalCompilations).append(',');
        sb.append("\"diagnostics\":[");

        Map<Path, List<String>> fileLineCache = new LinkedHashMap<>();
        Path wsRoot = (workspaceRootStr != null && !workspaceRootStr.isBlank())
                ? Path.of(workspaceRootStr).toAbsolutePath().normalize()
                : null;

        boolean first = true;
        for (Diagnostic<? extends JavaFileObject> d : diagnostics) {
            if (!first) sb.append(',');
            first = false;

            String fullPath = "";
            String displayFile = "";
            String shortFile = "";
            String sourceLine = "";

            JavaFileObject src = d.getSource();
            if (src != null) {
                try {
                    Path srcPath = Path.of(src.toUri()).toAbsolutePath().normalize();
                    fullPath = srcPath.toString();
                    shortFile = srcPath.getFileName().toString();
                    if (wsRoot != null && srcPath.startsWith(wsRoot)) {
                        displayFile = "backend/" + wsRoot.relativize(srcPath).toString().replace('\\', '/');
                    } else {
                        displayFile = shortFile;
                    }
                    long lineNo = d.getLineNumber();
                    if (lineNo > 0) {
                        List<String> lines = fileLineCache.computeIfAbsent(srcPath, p -> {
                            try {
                                return Files.readAllLines(p, StandardCharsets.UTF_8);
                            } catch (IOException e) {
                                return List.of();
                            }
                        });
                        if (lineNo <= lines.size()) {
                            sourceLine = lines.get((int) lineNo - 1);
                        }
                    }
                } catch (Exception ignored) {
                    displayFile = src.getName();
                    shortFile = displayFile;
                }
            }

            long line = Math.max(0, d.getLineNumber());
            long col = Math.max(0, d.getColumnNumber());
            String kind = d.getKind() != null ? d.getKind().name() : "ERROR";
            String code = d.getCode() != null ? d.getCode() : "";
            String message = d.getMessage(Locale.ENGLISH);

            sb.append('{');
            sb.append("\"kind\":").append(jsonStr(kind)).append(',');
            sb.append("\"file\":").append(jsonStr(displayFile)).append(',');
            sb.append("\"shortFile\":").append(jsonStr(shortFile)).append(',');
            sb.append("\"fullPath\":").append(jsonStr(fullPath)).append(',');
            sb.append("\"line\":").append(line).append(',');
            sb.append("\"column\":").append(col).append(',');
            sb.append("\"code\":").append(jsonStr(code)).append(',');
            sb.append("\"message\":").append(jsonStr(message)).append(',');
            sb.append("\"sourceLine\":").append(jsonStr(sourceLine));
            sb.append('}');
        }

        sb.append("]}");
        return sb.toString();
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String jsonStr(String s) {
        if (s == null) return "null";
        StringBuilder out = new StringBuilder(s.length() + 8);
        out.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"'  -> out.append("\\\"");
                case '\\' -> out.append("\\\\");
                case '\b' -> out.append("\\b");
                case '\f' -> out.append("\\f");
                case '\n' -> out.append("\\n");
                case '\r' -> out.append("\\r");
                case '\t' -> out.append("\\t");
                default -> {
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
                }
            }
        }
        out.append('"');
        return out.toString();
    }

    private static String asString(Object o) {
        return o instanceof String s ? s : null;
    }

    @SuppressWarnings("unchecked")
    private static List<String> asStringList(Object o) {
        List<String> out = new ArrayList<>();
        if (o instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof String s) out.add(s);
            }
        }
        return out;
    }

    // =========================================================================
    // Minimal Zero-Dependency JSON Parser (objects, strings, arrays of strings)
    // =========================================================================
    private static Map<String, Object> parseSimpleJsonObject(String json) {
        JsonCursor cur = new JsonCursor(json);
        cur.skipWs();
        Object val = cur.readValue();
        if (val instanceof Map<?, ?> m) {
            @SuppressWarnings("unchecked")
            Map<String, Object> map = (Map<String, Object>) m;
            return map;
        }
        return Map.of();
    }

    private static final class JsonCursor {
        private final String s;
        private int i;

        JsonCursor(String s) {
            this.s = s != null ? s : "";
            this.i = 0;
        }

        void skipWs() {
            while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        }

        Object readValue() {
            skipWs();
            if (i >= s.length()) return null;
            char c = s.charAt(i);
            if (c == '{') return readObject();
            if (c == '[') return readArray();
            if (c == '"') return readString();
            int start = i;
            while (i < s.length() && ",}] \t\r\n".indexOf(s.charAt(i)) == -1) i++;
            String tok = s.substring(start, i);
            if ("null".equals(tok)) return null;
            if ("true".equals(tok)) return Boolean.TRUE;
            if ("false".equals(tok)) return Boolean.FALSE;
            return tok;
        }

        Map<String, Object> readObject() {
            Map<String, Object> map = new LinkedHashMap<>();
            i++; // '{'
            skipWs();
            while (i < s.length() && s.charAt(i) != '}') {
                skipWs();
                String key = readString();
                skipWs();
                if (i < s.length() && s.charAt(i) == ':') i++;
                Object val = readValue();
                map.put(key, val);
                skipWs();
                if (i < s.length() && s.charAt(i) == ',') i++;
                skipWs();
            }
            if (i < s.length() && s.charAt(i) == '}') i++;
            return map;
        }

        List<Object> readArray() {
            List<Object> list = new ArrayList<>();
            i++; // '['
            skipWs();
            while (i < s.length() && s.charAt(i) != ']') {
                list.add(readValue());
                skipWs();
                if (i < s.length() && s.charAt(i) == ',') i++;
                skipWs();
            }
            if (i < s.length() && s.charAt(i) == ']') i++;
            return list;
        }

        String readString() {
            if (i >= s.length() || s.charAt(i) != '"') return "";
            i++; // '"'
            StringBuilder sb = new StringBuilder();
            while (i < s.length()) {
                char c = s.charAt(i++);
                if (c == '"') break;
                if (c == '\\' && i < s.length()) {
                    char esc = s.charAt(i++);
                    switch (esc) {
                        case '"'  -> sb.append('"');
                        case '\\' -> sb.append('\\');
                        case '/'  -> sb.append('/');
                        case 'b'  -> sb.append('\b');
                        case 'f'  -> sb.append('\f');
                        case 'n'  -> sb.append('\n');
                        case 'r'  -> sb.append('\r');
                        case 't'  -> sb.append('\t');
                        case 'u'  -> {
                            if (i + 4 <= s.length()) {
                                String hex = s.substring(i, i + 4);
                                sb.append((char) Integer.parseInt(hex, 16));
                                i += 4;
                            }
                        }
                        default -> sb.append(esc);
                    }
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }
    }
}
