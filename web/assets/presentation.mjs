
const filterButton=document.querySelector('#filter-toggle'),filterPanel=document.querySelector('#filter-panel');
filterButton.addEventListener('click',()=>{const open=filterButton.getAttribute('aria-expanded')!=='true';filterButton.setAttribute('aria-expanded',String(open));filterPanel.hidden=!open});
// Inline SVG symbols avoid a remote icon-font request and font-loading flashes.
const glyphs={'↗':'north_east','×':'close','✦':'shuffle','◌':'restaurant','⌖':'my_location','+':'add','−':'remove'};
function materialize(root){
 if(!(root instanceof Element)||root.closest('svg,script,style'))return;
 const targets=[...(root.matches('button,a,.map-title h1 span')?[root]:[]),...root.querySelectorAll('button,a,.map-title h1 span')];
 for(const target of targets){const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('svg')&&/[↗×✦◌⌖+−]/.test(walker.currentNode.data))nodes.push(walker.currentNode);
 for(const node of nodes){const parts=node.data.split(/([↗×✦◌⌖+−])/);const fragment=document.createDocumentFragment();for(const part of parts){if(glyphs[part]){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','material-icon');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#mi-'+glyphs[part]);svg.append(use);fragment.append(svg)}else fragment.append(document.createTextNode(part))}node.replaceWith(fragment)}}
}
materialize(document.body);
new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node instanceof HTMLElement)materialize(node)}).observe(document.body,{childList:true,subtree:true});
const layers=[...document.querySelectorAll('.scene-layer')],motion=matchMedia('(prefers-reduced-motion: reduce)');let queued=false;
function paintLayers(){queued=false;if(motion.matches||document.hidden)return;const y=window.scrollY,h=Math.max(1,innerHeight),p=y/(y+h);layers.forEach((layer,i)=>{const depth=i+1;layer.style.transform=`translate3d(${p*depth*-32}px,${p*depth*-160}px,0) rotate(${[-12,24,-25][i]+p*depth*12}deg)`})}
function scheduleLayers(){if(!queued&&!motion.matches){queued=true;requestAnimationFrame(paintLayers)}}
addEventListener('scroll',scheduleLayers,{passive:true});addEventListener('resize',scheduleLayers,{passive:true});document.addEventListener('visibilitychange',scheduleLayers);motion.addEventListener('change',scheduleLayers);scheduleLayers();
