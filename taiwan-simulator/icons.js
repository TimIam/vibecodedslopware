// Small, hand-drawn sprites. Render once at their native pixel resolution.
const sprites = (() => {
  const out = {};
  const ink='#182d47', cream='#fff9dc',white='#fff',gold='#ffc136',yellow='#ffeb69',
    orange='#e07c29',red='#ed4e48',wine='#b82941',blue='#4597ed',sky='#90deff',
    navy='#34528b',green='#46c586',mint='#99ef99',teal='#188382',steel='#889fb2';
  let c;
  function r(x,y,w,h,color=ink){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function box(x,y,w,h,color){r(x,y,w,h);r(x+1,y+1,w-2,h-2,color)}
  function sprite(name,draw,w=16,h=16){
    const el=document.createElement('canvas');el.width=w;el.height=h;c=el.getContext('2d');
    draw();out[name]=el.toDataURL();
  }
  function dots(s,colors={}) {
    const palette={x:ink,w:white,c:cream,y:yellow,g:gold,o:orange,r:red,d:wine,
      b:blue,l:sky,n:navy,m:mint,a:green,t:teal,s:steel,...colors};
    s.split('/').forEach((row,y)=>[...row].forEach((a,x)=>{if(palette[a])r(x,y,1,1,palette[a])}));
  }
  sprite('flag',()=>{
    r(1,2,12,15);r(3,1,9,1);r(12,3,8,15);r(19,2,4,15);r(22,1,3,15);r(24,0,3,15);
    r(2,3,10,13,red);r(12,4,8,13,wine);r(20,3,2,13,red);r(22,2,2,13,red);r(24,1,2,13,red);
    r(2,3,12,7,'#2659af');r(12,4,2,6,navy);r(2,10,10,1,'#ff7e62');
    r(6,5,3,3,white);r(7,4,1,5,white);r(5,6,5,1,white);r(5,4,1,1,white);r(9,4,1,1,white);r(5,8,1,1,white);r(9,8,1,1,white);
    r(14,4,5,1,red);r(14,5,1,10,red);r(19,4,1,12,red);r(22,2,2,1,'#ff8972');
  },28,19);
  sprite('cash',()=>{
    function coin(x,y){
      r(x+1,y,8,5); r(x,y+1,10,3); r(x+1,y+1,8,3,orange);
      r(x+2,y+1,6,2,gold);r(x+2,y+1,4,1,yellow);r(x+2,y+3,2,1,gold);r(x+1,y+1,1,2,cream);
    }
    for(let i=0;i<4;i++)coin(1,10-3*i);
    dots('/////////........xxxxxx/.......xyyyyggx/......xyggggogx/......xygyogoox/......xyggggogx/.......xggggoox/........xoooox/.........xxxx');
  });
  sprite('income',()=>{
    for(let i=0;i<3;i++){box(1+5*i,10-2*i,4,5+2*i,[teal,green,mint][i]);}
    dots('..........xxxxx/..........xxxxx/...........xxxx/...xxx....xxxxx/..xxxxx..xxx..x/.xxx.xxxxxx/xxx...xxxx/xx.....xx');
  });
  sprite('heart',()=>dots('//..xxxx....xxxx/.xrrrrx..xrrrrx/xrrwwrrxxrrrrrrx/xrwwrrrrrrrrrrrx/xrwrrrrrrrrrrrdx/xrrrrrrrrrrrrrdx/xrrrrrrrrrrrrddx/.xrrrrrrrrrrddx/..xrrrrrrrrddx/...xrrrrrrddx/....xrrrrddx/.....xrrddx/......xddx/.......xx'));
  sprite('power',()=>dots('........xxxxx/.......xyyygx/......xyyygx/.....xyyygx/....xyyyggx/...xycyggx/..xycyggxxxxxxx/.xyyyygggggggx/.xggggggggggx/.xxxxxggyggx/.....xygggx/....xygggx/....xyggx/...xyggx/...xggx/...xxx'));
  sprite('water',()=>dots('.......xx/......xllx/.....xllblx/.....xllbbx/....xlllbbbx/...xllllbbbbx/..xllwllbbbbbx/..xlwwbbbbbbbx/.xllwbbbbbbbbnx/.xlwwbbbbbbbbnx/.xllbbbbbbbbnnx/.xlbbbbbbbbnnnx/..xlbbbbbbnnnx/..xxllbbnnnnxx/....xxnnnnxx/......xxxx'));
  sprite('guard',()=>dots('.......xx/.....xxmmxx/...xxmmmmmmxx/.xxmmmaaaammxx/.xmaaaawwaaamx/.xmaaawwwwaamx/.xmaaawwwwaatx/.xmawwwwwwwwtx/.xtaawwwwwwatx/.xtaaaawwaaatx/..xtaaawwaatx/..xtaaaaaaatx/...xttaaaattx/....xttttttx/......xttx/.......xx'));
  sprite('econ',()=>{
    box(1,6,7,9,blue);r(2,7,4,7,sky);box(7,2,7,13,navy);r(8,3,4,11,blue);r(10,0,1,3);
    for(let i=0;i<3;i++){r(3,8+i*2,2,1,navy);r(9,4+i*3,2,2,cream)}
    box(11,8,5,7,orange);r(12,9,2,5,gold);r(0,14,16,1);
  });
  sprite('goal',()=>{
    box(0,2,16,5,gold);r(1,4,14,2,cream);r(2,7,12,1);r(5,8,6,2);
    box(3,1,10,8,orange);r(4,2,7,6,gold);r(5,2,1,5,yellow);r(6,8,4,1,gold);
    box(6,9,4,4,gold);box(3,12,10,4,orange);r(5,13,6,1,yellow);r(4,1,8,1);
  });
  sprite('build',()=>dots('.....xxxx/....xclllxx/....xxlllllx/......xllssx.xx/......xxsssxxlx/.....xogxxssllx/....xogx..xxlx/...xogx.....xx/..xogx/.xogx/xogx/xox/xx'));
  sprite('budget',()=>{
    box(1,2,14,12,teal);r(2,3,12,9,mint);box(3,4,10,7,green);box(6,5,4,5,yellow);r(7,6,2,3,gold);
    r(2,12,12,1,cream);r(3,14,10,1);
  });
  sprite('log',()=>{
    box(3,1,12,14,cream);r(4,2,1,12,'#ffd68e');r(13,3,1,11,'#ffd68e');box(6,0,6,4,steel);
    for(let i=0;i<3;i++){r(6,5+3*i,6,1,navy);r(1,5+3*i,4,1)}
  });
  sprite('event',()=>{
    box(0,5,6,9,steel);box(3,2,13,12,cream);r(2,13,2,1,cream);r(4,3,11,2,red);
    box(5,6,5,4,sky);r(11,6,3,1);r(11,8,3,1);r(5,11,9,1);
  });
  sprite('calendar',()=>{
    box(1,2,14,13,cream);r(2,3,12,3,red);r(2,5,12,1,wine);r(4,0,2,4);r(10,0,2,4);
    for(let i=0;i<3;i++)for(let j=0;j<2;j++)r(4+i*3,8+j*3,2,2,i===1&&!j?red:navy);
  });
  sprite('star',()=>dots('.......xx/......xyyx/......xygx/.....xyyggx/xxxxxyyygggxxxxx/xyyyyyyygggggggx/.xyyyyyyggggggx/..xyyyygggggox/...xyygggggox/...xyggggggox/..xygggggggoox/..xygggxxggoox/..xggxx..xxoox/.xxxx......xxxx'));
  sprite('island',()=>dots('.........xxxx/.......xxmmmax/......xmmmmtax/.....xmmmaattx/....xmmmaaattx/...xmmaattatx/...xmaataattx/..xmmaataatx/.xmmaataattx/.xmaatattxx/.xmaaaattx/.xmaaatxx/..xaatx/...xatx/....xtx/.....x'));
  sprite('chip',()=>{
    for(let i=0;i<4;i++){r(i*3+3,0,1,16);r(0,i*3+3,16,1)}
    box(2,2,12,12,steel);box(4,4,8,8,teal);r(5,5,3,1,mint);
  });
  sprite('house',()=>{box(2,7,12,8,cream);box(6,9,4,6,orange);
    dots('.......xx/......xrrx/.....xrrrrx/....xrrrrrrx/...xrrrrrrrrx/..xrrrrrrrrrrx/.xddddddddddddx/xxxxxxxxxxxxxxxx')});
  sprite('rail',()=>{
    box(2,1,12,12,cream);box(4,3,8,5,sky);r(3,8,10,2,orange);r(4,10,2,1);r(10,10,2,1);r(4,13,2,2);r(10,13,2,2);
  });
  sprite('ship',()=>{box(5,2,6,6,white);box(3,5,10,4,blue);box(1,8,14,4,red);r(3,12,10,1);r(0,14,16,1,sky)});
  sprite('leaf',()=>dots('/..........xxxx/......xxxxmmmxx/....xxmmmmmmmax/...xmmmmmmmamax/..xmmmmmmmxaaax/.xmmmmmmmxaattx/.xmmmmmmxaaatx/.xmmmmmxaaattx/.xmmmmxaaattx/.xmmmxaaattx/..xmxaaattx/...xxtttxx/..xx.xxx/.xx/xx'));
  return out;
})();
const pic=(key,size=24)=>'<img alt="" draggable="false" class="pix" width="'+size+'" src="'+sprites[key]+'">';
