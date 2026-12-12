const art={
coin:['    oooooo    ','  ooyyyyyaoo  ',' oywwwwyyyaao ',' oywyyoyyyyao ','oywyyooooyyaao','oywyooyyyyyaao','oywyyoooyyyaao','oyyyyyaooyyaao','oyyyooooyyyaao',' oyyaaoyyyaao ',' oayyyyyyaabo ','  oaayaaaboo  ','    oooooo    '],
cash:['           gggg','       gggggddg','   ggggdddddggg','ggggddgggggghhg','gddgggwhhghhggg','gggghhwhhgggddg','ghhghhwwgggddgg','gggghhwwgddgggg','gdgggggddgggg  ','gddddggggg     ','ggggggg        '],
debt:['  rrrrrrr    ','  rpppppr    ','   rrprr     ','   yyyyy     ','  rrrrrrr    ',' rrppprrrr   ','rprrrwrrrrr  ','rprrwwwrrrr  ','rrrwwrrrrrr  ','rrrrwwwrrrb  ','rrrrrrwwrrb  ','rrrrwwwrrbb  ','rrbrrwrrrbb  ',' bbbbbbbbb   '],
health:['  rrr   rrr  ',' rpppr rpppr ','rpwwpprrpprrr','rpwprrrrrrrrr','rprrrrrrrrrrb','rrrrrrrrrrrbb',' brrrrrrrrbb ','  brrrrrrbb  ','   brrrrbb   ','    brrbb    ','     bbb     ','      b      '],
morale:['    lllll    ','  llvvvvvll  ',' lvlllllllvl ',' lvlllllllvl ','lvlttlllttlvl','lvlttlllttlvl','lvlllllllllvl','lvlttlllttlvl',' lllt t tlll '.replaceAll(' ','l').slice(0,13),' lllltttllll ','  ttllllltt  ','    ttttt    '],
solidarity:['     ccc     ','  cccwwwccc  ','  cwwgccwwcc ','  cccgccgccwc','  cccgccgccgc','cccgcgccgccgc','cwwgggggggggc','ccwwwwccccccg','gcgcccggccccg','gcccccggccccg',' gcccccccccg ','  gcccccccg  ','   ggggggg   ','   ccccccc   '],
calendar:['   ww    ww   ',' rrrrrrrrrrrr ','rrrwwrrrrwwrrr','rrrrrrrrrrrrrr','rrrrrrrrrrrrrr','wwwwwwwwwwwwww','wwwwwwwwwwwwww','wwwoowoowwooww','wwwwwwwwwwwwww','wwwoowoowwrrww','wwwwwwwwwwwwww',' uuuuuuuuuuuu '],
sun:['      y      ','      y      ',' y   yyy   y ','  y yyyyy y  ','   yywwyyy   ','  yywwyyyyy  ','y yyyyyyyay y','  yyyyyyaay  ','   yyyyyaa   ','  y yaaay y  ',' y   aaa   y ','      y      ','      y      '],
work:['     yyyy     ','    yy  yy    ','  aaaaaaaaaa  ',' ayyyyyyyyyya ','ayyyyyyyyyyyya','ayyyyyyyyyyyya','aaaaaaaaaaaaaa','oooooowwoooooo','ayyyyywwyyyyya','ayyyyyyyyyyyya','ayyyyyyyyyyyya',' aaaaaaaaaaaa '],
chart:['           yy ','           yy ','      yy   yy ','      yy   yy ','      yy   yy ',' yy   yy   yy ',' yy   yy   yy ',' yy   yy   yy ',' yy   yy   yy ','              ','yyyyyyyyyyyyyy'],
term:['yy            ',' yy           ','  yy          ','   yy         ','    yy        ','     yy       ','    yy        ','   yy         ','  yy          ',' yy    yyyyyyy','yy     yyyyyyy'],
news:['          oo ','        oooo ','      oooooo ','  oooooooooo ','oooooooooooo ','oooooooooooo ','oooooooooooo ','  oooooooooo ','   oo oooooo ','   oo   oooo ','   oo     oo '],
}
const paths={
 mute:'M1 8H5L11 3V21L5 16H1Z M16 9L22 15M16 15L22 9',
 sound:'M1 8H5L11 3V21L5 16H1Z M15 8Q19 12 15 16M18 4Q26 12 18 20',
 help:'M6 2H18V4H21V7H22V17H20V20H17V22H7V20H4V17H2V7H4V4H6Z M9 9V7H15V11H12V14 M12 16V18',
 restart:'M4 3V10H11 M4 10L10 4H16V6H19V9H21V16H19V19H16V21H9V19H6V16H4',
 expand:'M3 10V3H10 M14 3H21V10 M21 14V21H14 M10 21H3V14',
 close:'M5 5L19 19 M19 5L5 19',
}
function icon(name){
 if(paths[name])return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="'+paths[name]+'"/></svg>'
 const rows=art[name], colors={o:'#211a2a',w:'#fffae9',u:'#a7aec7',y:'#ffd044',a:'#ed8d21',g:'#299d79',d:'#1b5b51',h:'#74f5a8',p:'#ff98a2',r:'#ff516c',b:'#ac294e',l:'#b086ff',v:'#dfc1ff',t:'#6642ae',c:'#52dbef'}
 let s='<svg aria-hidden="true" shape-rendering="crispEdges" viewBox="0 0 '+Math.max(...rows.map(a=>a.length))+' '+rows.length+'">'
 rows.forEach((row,y)=>[...row].forEach((p,x)=>{if(colors[p])s+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+colors[p]+'"/>'}))
 return s+'</svg>'
}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
