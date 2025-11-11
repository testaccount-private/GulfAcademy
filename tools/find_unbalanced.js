const fs = require('fs');
const p = 'c:/Users/khuza/Academy-Goal/debug_index_script.js';
const s = fs.readFileSync(p, 'utf8');
const stack = [];
const pairs = { '{': '}', '(': ')', '[': ']' };
const opens = new Set(Object.keys(pairs));
const closes = new Set(Object.values(pairs));
let line = 1, col = 0;
for(let i=0;i<s.length;i++){
  const ch = s[i];
  if(ch === '\n'){ line++; col=0; continue; }
  col++;
  if(opens.has(ch)){
    stack.push({ch, i, line, col});
  } else if(closes.has(ch)){
    const last = stack[stack.length-1];
    if(last && pairs[last.ch] === ch){ stack.pop(); }
    else { console.log('MISMATCH at', { i, ch, line, col }); break; }
  }
}
if(stack.length === 0) console.log('All balanced'); else {
  console.log('Unclosed tokens remaining:', stack.length);
  const last = stack[stack.length-1];
  console.log('Last unclosed at index', last.i, 'char', last.ch, 'line', last.line, 'col', last.col);
  const start = Math.max(0, last.i - 200);
  const context = s.slice(start, last.i + 200);
  console.log('--- context around unclosed ---\n', context);
}
