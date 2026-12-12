import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {esc,icon,score,loading} from '../web/assets/ui.mjs';
const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
test('ratings are named measures on a 0–10 scale; loading has no artificial completion',()=>{
  const measured=score(8.66,'口味评分',true);
  const busy=loading('读取店铺');
  assert.match(measured,/class="score score--compact"/);
  assert.match(measured,/<meter aria-label="口味评分" min="0" max="10" value="8\.7">/);
  assert.match(busy,/读取店铺[\s\S]*<progress(?![^>]*\bvalue=)/);
  assert.doesNotMatch(busy,/<meter/);
});
test('only authored controls opt into inline symbols; visible labels remain text',()=>{
  assert.match(icon('tune'),/aria-hidden="true"[\s\S]*href="#mi-tune"/);
  assert.equal(esc('A + B ↗'), 'A + B ↗');
  assert.doesNotMatch(esc('<img src=x>'),/<img/);
});
test('HTML loads the four responsibilities in order, without inline CSS',()=>{
  const assets=[...html.matchAll(/<link rel="stylesheet" href="\/assets\/([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(assets,['tokens.css','base.css','components.css','atlas.css']);
  assert.doesNotMatch(html,/<style\b/);
});

test('primary copy, quiet copy, focus ring and control border remain readable over the raised surface',()=>{
  const css=readFileSync(new URL('../web/assets/tokens.css',import.meta.url),'utf8');
  const read=key=>css.match(new RegExp('--'+key+':\\s*(#[a-f0-9]{6,8})','i'))?.[1];
  const rgb=key=>read(key).slice(1).match(/../g).map(c=>parseInt(c,16)/255);
  const lightness=channels=>channels.slice(0,3).reduce((n,c,i)=>{
    return n+(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i];
  },0);
  const ratio=(fg,bg)=>{
    const foreground=rgb(fg), background=rgb(bg), alpha=foreground[3]??1;
    const merged=background.slice(0,3).map((c,i)=>foreground[i]*alpha+c*(1-alpha));
    const [high,low]=[lightness(merged),lightness(background)].sort((a,b)=>b-a);
    return (high+.05)/(low+.05);
  };
  for(const [fg,bg,min] of [['text','raised',4.5],['muted','raised',4.5],['on-accent','accent',4.5],
   ['focus','raised',3],['control-line','raised',3]]){
    assert.ok(ratio(fg,bg)>=min, fg+' over '+bg+' fell below '+min);
  }
});
