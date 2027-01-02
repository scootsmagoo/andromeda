// probe:<file>  Runs a file of page code at the glasshouse or wherever it says; for finding things out.
import fs from 'node:fs';
export default async ({ go, look, to, args }) => { const [plot, file, shot] = args; await to(plot); await go('probe', new Function(`return (async()=>{${fs.readFileSync(file, 'utf8')}})()`)); if (shot) await look(shot); };
