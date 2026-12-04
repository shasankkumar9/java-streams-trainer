// Optional headless test of the editor suggestion logic (static/completion.js). Run: node src/test/js/completion.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '../../main/resources') + '/';
const C = require(root + 'static/completion.js');
C.setDictionary(JSON.parse(fs.readFileSync(root + 'completion/completions.json', 'utf8')));

const IMPORTS = 'import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\n';
const hdr = (sig) => '// Java 17\n' + IMPORTS + '\npublic class Solution {\n\n    // Q\n    public static ' + sig + ' {\n';
const H = {
  emp: hdr('Map<String, List<Employee>> groupByDept(List<Employee> employees)'),
  str: hdr('Character firstRepeatingChar(String s)'),
  arr: hdr('double[] sumAndAverage(int[] arr)'),
  map: hdr('List<Employee> flattenBySalary(Map<String, List<Employee>> byDept)'),
};
let fails = 0;
function names(h, body, level = 17, explicit = false) {
  const r = C.suggestAt(h + body, level, explicit);
  return r.items.map(i => i.label);
}
function t(desc, h, body, { has = [], not = [], level = 17, explicit = false, exact = null, first = null } = {}) {
  const n = names(h, body, level, explicit);
  const bad = [];
  for (const x of has) if (!n.includes(x)) bad.push('missing ' + x);
  for (const x of not) if (n.includes(x)) bad.push('unexpected ' + x);
  if (exact && JSON.stringify(n) !== JSON.stringify(exact)) bad.push('exact mismatch: ' + JSON.stringify(n.slice(0, 12)));
  if (first && !n[0]?.startsWith(first)) bad.push('first is ' + n[0]);
  if (bad.length) { fails++; console.log('FAIL', desc, bad.join('; '), '\n   got:', n.slice(0, 15).join(', ')); } else console.log('ok  ', desc, `(${n.length})`);
}

t('List param', H.emp, '        return employees.', { has: ['stream', 'size', 'get', 'forEach'], not: ['filter', 'getName'] });
t('stream()', H.emp, '        return employees.stream().', { has: ['filter', 'map', 'collect', 'toList', 'takeWhile'], not: ['size'] });
t('stream() on Java 8 hides newer', H.emp, '        return employees.stream().', { level: 8, has: ['filter', 'collect', 'sorted'], not: ['toList', 'takeWhile', 'dropWhile', 'mapMulti'] });
t('prefix filter', H.emp, '        return employees.stream().fi', { exact: ['filter', 'findFirst', 'findAny'] });
t('lambda param -> model getters', H.emp, '        return employees.stream().filter(e -> e.', { has: ['getName', 'getSalary', 'getSkills'], not: ['stream'] });
t('multi-line chain', H.emp, '        return employees.stream()\n            .filter(e -> e.getAge() > 30)\n            .', { has: ['map', 'collect'] });
t('after map() type is Stream', H.emp, '        return employees.stream().map(Employee::getName).', { has: ['sorted', 'distinct'] });
t('groupingBy lambda sees element', H.emp, '        return employees.stream().collect(Collectors.groupingBy(e -> e.', { has: ['getDept', 'getAge'], not: ['filter'] });
t('nested downstream mapping lambda', H.emp, '        return employees.stream().collect(Collectors.groupingBy(Employee::getDept, Collectors.mapping(e -> e.', { has: ['getName'] });
t('sorted comparing lambda', H.emp, '        return employees.stream().sorted(Comparator.comparing(e -> e.', { has: ['getName'], not: ['filter', 'stream'] });
t('sorted (a,b) lambda', H.emp, '        return employees.stream().sorted((a, b) -> a.', { has: ['getSalary'], not: ['filter', 'stream'] });
t('getSkills() chain via map lambda', H.emp, '        return employees.stream().map(e -> e.getSkills().', { has: ['stream', 'size', 'contains'], not: ['filter', 'getName'] });
t('getName() is a String', H.emp, '        return employees.stream().map(e -> e.getName().', { has: ['length', 'toUpperCase', 'chars'], not: ['filter', 'getName'] });
t('Collectors statics', H.emp, '        return employees.stream().collect(Collectors.', { has: ['groupingBy', 'toMap', 'joining', 'counting'], not: ['teeing'].concat(['filter']), level: 8 });
t('Collectors teeing (12) at 17', H.emp, '        return employees.stream().collect(Collectors.te', { exact: ['teeing'] });
t('Collectors teeing hidden at 8', H.emp, '        return employees.stream().collect(Collectors.te', { level: 8, exact: [] });
t('Comparator static then instance', H.emp, '        return Comparator.comparing(Employee::getName).', { has: ['reversed', 'thenComparing'], not: ['comparing'] });
t('Map.Entry statics', H.emp, '        Map.Entry.', { has: ['comparingByKey', 'comparingByValue'] });
t('Map. statics at 17', H.emp, '        Map.', { has: ['of', 'entry', 'Entry'] });
t('Map. statics at 8 hides of', H.emp, '        Map.', { level: 8, not: ['of', 'entry', 'ofEntries'], has: ['Entry'] });
t('List.of hidden at 8', H.emp, '        List.', { level: 8, not: ['of', 'copyOf'] });
t('IntStream from mapToInt', H.emp, '        return employees.stream().mapToInt(Employee::getAge).', { has: ['sum', 'average', 'max', 'boxed'] });
t('average() -> OptionalDouble', H.emp, '        return employees.stream().mapToInt(Employee::getAge).average().', { has: ['orElse', 'getAsDouble', 'isPresent'] });
t('Optional.isEmpty hidden at 8', H.emp, '        return employees.stream().findFirst().isE', { level: 8, exact: [] });
t('Optional.isEmpty at 17', H.emp, '        return employees.stream().findFirst().isE', { exact: ['isEmpty'] });
t('String param chars()', H.str, '        return s.chars().', { has: ['mapToObj', 'filter', 'boxed'] });
t('String isBlank hidden at 8', H.str, '        return s.is', { level: 8, exact: ['isEmpty'] });
t('Arrays.stream(int[]) -> IntStream', H.arr, '        return Arrays.stream(arr).', { has: ['sum', 'average'], not: ['collect'] });
t('Arrays.stream(String[] split)', H.str, '        return Arrays.stream(s.split(" ")).', { has: ['collect', 'filter'], not: ['sum'] });
t('Map param values()', H.map, '        return byDept.values().', { has: ['stream', 'size'] });
t('values().stream().flatMap lambda', H.map, '        return byDept.values().stream().flatMap(l -> l.', { has: ['stream', 'size'], not: ['filter', 'getName'] });
t('entrySet stream sorted lambda -> Entry', H.map, '        return byDept.entrySet().stream().sorted((a, b) -> a.', { has: ['getKey', 'getValue'], not: ['stream', 'filter', 'getName'] });
t('entry.getValue() -> List', H.map, '        return byDept.entrySet().stream().sorted((a, b) -> a.getValue().', { has: ['size', 'stream'], not: ['filter', 'getName'] });
t('var local', H.emp, '        var st = employees.stream();\n        st.', { has: ['filter', 'map'] });
t('declared local', H.emp, '        Stream<Employee> st = employees.stream();\n        st.', { has: ['filter', 'map'] });
t('Employee::', H.emp, '        return employees.stream().map(Employee::', { has: ['getName', 'getDept'] });
t('Ctrl-Space identifiers', H.emp, '        List<String> names = null;\n        return emp', { explicit: true, has: ['employees'] });
t('Ctrl-Space shows locals, lambda params, classes', H.emp, '        List<String> names = null;\n        return employees.stream().map(x -> ', { explicit: true, has: ['names', 'employees', 'x', 'Collectors', 'Comparator', 'return'] });
t('no suggestions after number literal', H.emp, '        double d = 1.', { exact: [] });
t('no suggestions inside string', H.emp, '        String s2 = "abc.', { exact: [] });
t('unknown receiver falls back, getters first', H.emp, '        return something().', { first: 'get', has: ['getName', 'filter', 'stream'] });
t('comment ignored', H.emp, '        // employees.stream().\n        return emp', { explicit: true, has: ['employees'] });

t('BinaryOperator.', H.emp, '        BinaryOperator.', { has: ['minBy', 'maxBy'] });
t('Collections.', H.emp, '        Collections.', { has: ['sort', 'reverse', 'max'] });
t('class names by prefix', H.emp, '        Bin', { has: ['BinaryOperator'] });
const U = ['        record Point(int x, int y) {}',
  '        class Box { private String label; static Box of() { return null; } int size() { int k = 1; return k; } }',
  '        Box b = null;', '        Point p = null;', ''].join('\n');
t('user class methods + fields', H.emp, U + '        b.', { has: ['label', 'size'], not: ['of'] });
t('user class static method', H.emp, U + '        Box.', { has: ['of'] });
t('user record accessors', H.emp, U + '        p.', { has: ['x', 'y'] });
t('user class by prefix', H.emp, U + '        Bo', { has: ['Box'] });
t('user class locals not leaked as members', H.emp, U + '        b.', { not: ['k'] });

const G = '        return employees.stream().collect(Collectors.groupingBy(';
t('classifier position', H.emp, G, { explicit: true, has: ['e -> ', 'Employee::', 'Function.identity'], not: ['employees', 'Stream', 'IntStream', 'return'] });
t('downstream or map factory', H.emp, G + 'Employee::getDept, ', { explicit: true, has: ['Collectors.counting', 'LinkedHashMap::new'], not: ['Stream', 'employees', 'ArrayList::new'] });
t('collector by short name', H.emp, G + 'Employee::getDept, avera', { has: ['Collectors.averagingDouble'] });
t('ToDoubleFunction position', H.emp, G + 'Employee::getDept, Collectors.averagingDouble(', { explicit: true, has: ['Employee::', 'e -> '], not: ['Function.identity', 'employees'] });
t('toCollection supplier', H.emp, '        return employees.stream().collect(Collectors.toCollection(', { explicit: true, has: ['TreeSet::new'], not: ['HashMap::new'] });
t('argument position offers kinds without Ctrl+Space', H.emp, G, { has: ['Employee::'] });
t('nothing unasked in a plain call', H.emp, '        employees.get(', { exact: [] });
t('comparator position', H.emp, '        return employees.stream().sorted(', { explicit: true, has: ['Comparator.comparing'], not: ['employees'] });
t('variable typed in argument position still found', H.emp, G + 'emp', { has: ['employees'] });

const dict = require(root + 'completion/completions.json');
for (const ty of Object.values(dict.types)) for (const m of ty.members)
  if (/\$\{\d+:[^}]*(::(?!method)|Collectors\.)/.test(m.snippet || '')) { fails++; console.log('FAIL placeholder gives the answer:', m.snippet); }

console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
