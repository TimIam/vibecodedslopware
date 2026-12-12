// Produce the portable offline game with all assets and font notices inline.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../taiwan-simulator/',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');
const data=(name,type)=>'data:'+type+';base64,'+readFileSync(new URL(name,root)).toString('base64');
const css=read('style.css')
  .replace('jersey.woff2',data('jersey.woff2','font/woff2'))
  .replace('nunito.woff2',data('nunito.woff2','font/woff2'))
  .replace('scenes.png',data('scenes.png','image/png'));
const html=read('index.html')
  .replace(/ *<[^>]+(?:site-nav\.(css|js)|scenes\.png)[^>]*>(?:<\/script>)?\r?\n/g,'')
  .replace('mark.svg',data('mark.svg','image/svg+xml'))
  .replace('island.png',data('island.png','image/png'))
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
  .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,file)=>'<script>'+read(file).replace('href="/"','href="https://vibecodedslopware.com/"')+'</script>')
  .replace('</body>',()=>'<!-- Font licenses\n'+read('jersey-LICENSE.txt')+'\n'+read('nunito-LICENSE.txt')+'\n-->\n</body>');
const path=process.argv[2]||fileURLToPath(new URL('../../Taiwan Simulator.html',import.meta.url));
writeFileSync(path,html);
console.log('Wrote',path);
