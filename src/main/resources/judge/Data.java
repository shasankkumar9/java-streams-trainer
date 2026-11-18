import java.util.*;
import java.util.stream.*;

/** Test fixtures. Every call returns FRESH, mutable objects. */
final class Data {
    private Data() {}

    @SafeVarargs
    static <T> List<T> L(T... xs) { return new ArrayList<>(Arrays.asList(xs)); }

    /** nested("3 1 2", "2 5", "") -> [[3,1,2],[2,5],[]] */
    static List<List<Integer>> nested(String... rows) {
        List<List<Integer>> out = new ArrayList<>();
        for (String r : rows) {
            List<Integer> inner = new ArrayList<>();
            for (String t : r.trim().split("\\s+")) if (!t.isEmpty()) inner.add(Integer.parseInt(t));
            out.add(inner);
        }
        return out;
    }

    static Map<String, List<Employee>> byDept(List<Employee> es) {
        return es.stream().collect(Collectors.groupingBy(Employee::getDept));
    }

    static List<Employee> noEmps() { return new ArrayList<>(); }

    static List<Employee> emps1() {
        return L(
            new Employee(1, "Alice", "Engineering", 95000, 30, "Java", "Spring"),
            new Employee(2, "Bob", "Engineering", 85000, 45, "Java", "Kafka"),
            new Employee(3, "Carol", "HR", 55000, 28, "Recruiting"),
            new Employee(4, "Dave", "HR", 62000, 39, "Payroll", "Recruiting"),
            new Employee(5, "Eve", "Sales", 70000, 34, "Negotiation"),
            new Employee(6, "Frank", "Sales", 48000, 52, "Negotiation", "CRM"),
            new Employee(7, "Grace", "Engineering", 120000, 41, "Java", "AWS", "Spring"),
            new Employee(8, "Heidi", "Finance", 101000, 36, "Excel", "Audit"));
    }

    static List<Employee> emps2() {
        return L(
            new Employee(1, "Ivan", "Ops", 90000, 70, "Ops"),
            new Employee(2, "Judy", "Ops", 89960, 20, "Ops", "Excel"),
            new Employee(3, "Ken", "Legal", 60000, 33, "Contracts"),
            new Employee(4, "Liam", "Legal", 60001, 44, "Contracts", "Law"),
            new Employee(5, "Mia", "Ops", 30000, 22, "Ops"));
    }

    /** Two people share the 2nd-highest salary; QA has the most people. */
    static List<Employee> emps3() {
        return L(
            new Employee(1, "Nina", "QA", 80000, 29, "Selenium"),
            new Employee(2, "Omar", "QA", 80000, 31, "Selenium", "Java"),
            new Employee(3, "Pam", "QA", 75000, 45, "Manual"),
            new Employee(4, "Quin", "Dev", 90000, 38, "Java"));
    }

    /** Two people share the TOP salary. */
    static List<Employee> emps4() {
        return L(
            new Employee(1, "Zed", "Dev", 100000, 40, "Java"),
            new Employee(2, "Yan", "Dev", 100000, 35, "Go"),
            new Employee(3, "Xia", "Dev", 80000, 29, "Rust"));
    }

    static List<Employee> oneEmp() {
        return L(new Employee(1, "Solo", "Ops", 50000, 30, "Ops"));
    }

    static List<Employee> sameSalary() {
        return L(new Employee(1, "A", "X", 50000, 30), new Employee(2, "B", "X", 50000, 31), new Employee(3, "C", "Y", 50000, 32));
    }

    /** ids 1 and 2 appear twice. */
    static List<Employee> empsDupIds() {
        return L(
            new Employee(1, "Alice", "Engineering", 95000, 30),
            new Employee(2, "Bob", "Engineering", 85000, 45),
            new Employee(1, "Alicia", "HR", 70000, 31),
            new Employee(3, "Carol", "HR", 55000, 28),
            new Employee(2, "Robert", "Sales", 66000, 46));
    }

    /** The middle employee has a null department (groupingBy rejects a null key, toMap(merge) accepts it). */
    static List<Employee> empsNullDept() {
        return L(
            new Employee(1, "Ann", "Eng", 100, 30),
            new Employee(2, "Ben", null, 50, 40),
            new Employee(3, "Cat", "Eng", 200, 25));
    }

    /** The second employee has a null name (toMap rejects a null value). */
    static List<Employee> empsNullName() {
        return L(new Employee(1, "Ann", "A", 10, 20), new Employee(2, null, "A", 20, 21));
    }

    /** Ages sit exactly on decade boundaries: 9, 10, 19, 20, 99, 100. */
    static List<Employee> empsAgeBoundary() {
        return L(
            new Employee(1, "A", "X", 1, 9), new Employee(2, "B", "X", 1, 10), new Employee(3, "C", "X", 1, 19),
            new Employee(4, "D", "X", 1, 20), new Employee(5, "E", "X", 1, 99), new Employee(6, "F", "X", 1, 100));
    }

    static List<Employee> empsAllSameId() {
        return L(new Employee(9, "P", "A", 1, 20), new Employee(9, "Q", "B", 2, 21), new Employee(9, "R", "C", 3, 22));
    }

    static List<Student> students1() {
        return L(new Student("Ann", 92), new Student("Ben", 75), new Student("Cid", 58), new Student("Dee", 80),
                 new Student("Eli", 60), new Student("Fay", 59), new Student("Gus", 100));
    }

    static List<Student> students2() { return L(new Student("Zed", 10)); }

    static List<Student> noStudents() { return new ArrayList<>(); }

    static List<Order> ordersA() {
        return L(new Order(101, 1, 50.0), new Order(102, 2, 20.0), new Order(103, 1, 75.5),
                 new Order(104, 3, 10.0), new Order(105, 2, 99.0));
    }

    static List<Order> ordersB() { return L(new Order(201, 7, 5.0), new Order(202, 7, 6.0)); }

    static List<Order> noOrders() { return new ArrayList<>(); }
}
