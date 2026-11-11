import java.util.*;

/** An employee. Note: equals()/hashCode() are NOT overridden. */
class Employee {
    private final int id;
    private final String name;
    private final String dept;
    private final double salary;
    private final int age;
    private final List<String> skills;

    Employee(int id, String name, String dept, double salary, int age, String... skills) {
        this.id = id;
        this.name = name;
        this.dept = dept;
        this.salary = salary;
        this.age = age;
        this.skills = new ArrayList<>(Arrays.asList(skills));
    }

    public int getId()              { return id; }
    public String getName()         { return name; }
    public String getDept()         { return dept; }
    public double getSalary()       { return salary; }
    public int getAge()             { return age; }
    public List<String> getSkills() { return skills; }

    @Override
    public String toString() {
        String sal = salary == Math.rint(salary) ? String.valueOf((long) salary) : String.valueOf(salary);
        return "#" + id + " " + name + " (" + dept + ", " + sal + ", age " + age + ")";
    }
}

/** A student with an exam score (0-100). */
class Student {
    private final String name;
    private final int score;

    Student(String name, int score) {
        this.name = name;
        this.score = score;
    }

    public String getName() { return name; }
    public int getScore()   { return score; }

    @Override
    public String toString() { return name + "(" + score + ")"; }
}

/** An order placed by a customer. */
class Order {
    private final int orderId;
    private final int customerId;
    private final double amount;

    Order(int orderId, int customerId, double amount) {
        this.orderId = orderId;
        this.customerId = customerId;
        this.amount = amount;
    }

    public int getOrderId()    { return orderId; }
    public int getCustomerId() { return customerId; }
    public double getAmount()  { return amount; }

    @Override
    public String toString() { return "Order#" + orderId + "(customer " + customerId + ", " + amount + ")"; }
}
