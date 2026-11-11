import java.math.BigDecimal;
import java.util.*;

/**
 * Canonical, deterministic rendering used both to display and to COMPARE values.
 * Written in Java 8 source: it is compiled together with the learner's code under --release 8 as well as 17.
 */
final class Fmt {
    private Fmt() {}

    /** When false, Map/Set contents are sorted so iteration order is ignored. */
    static volatile boolean ordered = false;

    static String show(Object o) {
        if (o == null) return "null";
        if (o instanceof Optional) {
            Optional<?> op = (Optional<?>) o;
            return op.isPresent() ? "Optional[" + show(op.get()) + "]" : "Optional.empty";
        }
        if (o instanceof Double) return num((Double) o);
        if (o instanceof Float) return num(((Float) o).doubleValue());
        if (o instanceof String) return "\"" + o + "\"";
        if (o instanceof Character) return "'" + o + "'";
        if (o instanceof Map) {
            List<String> parts = new ArrayList<>();
            for (Map.Entry<?, ?> e : ((Map<?, ?>) o).entrySet()) parts.add(show(e.getKey()) + " = " + show(e.getValue()));
            if (!ordered) Collections.sort(parts);
            return wrap("{", parts, "}");
        }
        if (o instanceof List) {
            List<String> parts = new ArrayList<>();
            for (Object x : (List<?>) o) parts.add(show(x));
            return wrap("[", parts, "]");
        }
        if (o instanceof Collection) {
            List<String> parts = new ArrayList<>();
            for (Object x : (Collection<?>) o) parts.add(show(x));
            if (!ordered) Collections.sort(parts);
            return wrap("[", parts, "]");
        }
        if (o instanceof int[]) return Arrays.toString((int[]) o);
        if (o instanceof long[]) return Arrays.toString((long[]) o);
        if (o instanceof double[]) {
            List<String> parts = new ArrayList<>();
            for (double x : (double[]) o) parts.add(num(x));
            return "[" + String.join(", ", parts) + "]";
        }
        if (o instanceof Object[]) return show(Arrays.asList((Object[]) o));
        return String.valueOf(o);
    }

    static String num(double d) {
        if (!Double.isFinite(d)) return String.valueOf(d);
        String s = BigDecimal.valueOf(Math.round(d * 1e4) / 1e4).stripTrailingZeros().toPlainString();
        return s.contains(".") ? s : s + ".0";
    }

    private static String wrap(String open, List<String> parts, String close) {
        String one = open + String.join(", ", parts) + close;
        if (one.length() <= 100 && one.indexOf('\n') < 0) return one;
        StringBuilder sb = new StringBuilder(open).append('\n');
        for (int i = 0; i < parts.size(); i++) {
            sb.append("  ").append(parts.get(i).replace("\n", "\n  "));
            if (i < parts.size() - 1) sb.append(',');
            sb.append('\n');
        }
        return sb.append(close).toString();
    }

    /** Render call arguments as "name = value" lines. */
    static String args(String names, Object... values) {
        String[] n = names.split(",\\s*");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < values.length; i++) {
            if (i > 0) sb.append('\n');
            sb.append(i < n.length ? n[i] : "arg" + i).append(" = ").append(show(values[i]));
        }
        return sb.toString();
    }
}
