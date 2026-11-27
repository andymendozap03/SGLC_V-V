import { ESLint } from 'eslint';
import { writeFileSync } from 'node:fs';
const linter=new ESLint({overrideConfig:{rules:{complexity:['warn',{max:0}]}}});
const out={};
for(const version of ['original','corregido']) {
 const files=await linter.lintFiles(`codigo/${version}/public/assets/app.js`);
 out[version]=files.flatMap(f=>f.messages.filter(m=>m.ruleId==='complexity'&&(/loadPatients|renderPatientRow|renderEmptyPatients/.test(m.message))).map(m=>({linea:m.line,message:m.message})));
}
writeFileSync('reportes/metrica-complejidad.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
